#!/usr/bin/env python3
"""
Octobooks — importa o catálogo da Open Library (dumps mensais, domínio público
CC0) para o banco do PocketBase, filtrando o que interessa a leitores no Brasil.

Fica: edições em português (idioma /languages/por) OU com ISBN brasileiro
(978-85 / 978-65; ISBN-10 começando com 85 ou 65). Para cada edição mantida,
traz a obra e os autores correspondentes.

Uso (com o PocketBase PARADO, porque o script escreve direto no SQLite):

    docker compose stop octobooks
    python3 import_openlibrary.py \
        --editions ol_dump_editions_latest.txt.gz \
        --works    ol_dump_works_latest.txt.gz \
        --authors  ol_dump_authors_latest.txt.gz \
        --db       ./server/pb_data/data.db
    docker compose start octobooks

Pode rodar de novo no mês seguinte: o que já existe (mesma chave da Open
Library ou mesmo ISBN) é pulado. Os dumps: https://openlibrary.org/developers/dumps
"""
from __future__ import annotations

import argparse
import gzip
import json
import os
import random
import re
import sqlite3
import string
import sys
import time
import unicodedata
from datetime import datetime, timezone

ALPHABET = string.ascii_lowercase + string.digits
BR_ISBN13 = re.compile(r"^978(85|65)")
BR_ISBN10 = re.compile(r"^(85|65)")

GENRE_MAP = [
    (r"science fiction|ficcao cientifica", "Ficção científica"),
    (r"fantas", "Fantasia"),
    (r"horror|terror", "Terror"),
    (r"mystery|thriller|suspense|crime|detective|policial", "Suspense e mistério"),
    (r"romance|love stor", "Romance"),
    (r"comic|graphic novel|manga|quadrinho", "Quadrinhos"),
    (r"poetry|poesia", "Poesia"),
    (r"biograph|autobiograph|memoir|biografia", "Biografia e memórias"),
    (r"histor", "História"),
    (r"philosoph|filosofia", "Filosofia"),
    (r"political|politic|politica", "Política"),
    (r"econom|business|financ|economia", "Economia e negócios"),
    (r"psycholog|psicologia", "Psicologia"),
    (r"self help|autoajuda|self-help", "Desenvolvimento pessoal"),
    (r"religio|spiritual|christian|religiao", "Religião e espiritualidade"),
    (r"science|ciencia", "Ciência"),
    (r"juvenile|young adult|infantojuvenil|juvenil", "Juvenil"),
    (r"children|infantil", "Infantil"),
    (r"\blaw\b|direito", "Direito"),
    (r"cook|culinaria", "Culinária"),
    (r"travel|viagem", "Viagem"),
    (r"fiction|ficcao|literatura|novel", "Ficção"),
]
GENRE_RE = [(re.compile(p), label) for p, label in GENRE_MAP]
FICTION_RE = re.compile(r"fiction|ficcao|novel|romance|fantas|contos|poesia|poetry|comic")


# --------------------------------------------------------------------------- texto

def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "").lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def slugify(s: str) -> str:
    return (norm(s).replace(" ", "-")[:120]) or "sem-titulo"


def genres_from(subjects) -> list[str]:
    out: list[str] = []
    for subj in subjects or []:
        n = norm(subj)
        for rx, label in GENRE_RE:
            if rx.search(n) and label not in out:
                out.append(label)
                break
        if len(out) >= 4:
            break
    return out


def kind_from(subjects) -> str:
    allsub = norm(" ".join(subjects or []))
    if not allsub:
        return ""
    if "nonfiction" in allsub or "non fiction" in allsub:
        return "nonfiction"
    return "fiction" if FICTION_RE.search(allsub) else "nonfiction"


def text_value(v) -> str:
    if isinstance(v, dict):
        return str(v.get("value", ""))
    return str(v or "")


def year_of(s) -> int | None:
    m = re.search(r"(1[5-9]\d\d|20\d\d)", str(s or ""))
    return int(m.group(1)) if m else None


def clean_isbn(s) -> str:
    return re.sub(r"[^0-9Xx]", "", str(s or "")).upper()


def isbn10_to_13(i10: str) -> str:
    core = "978" + i10[:9]
    total = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(core))
    return core + str((10 - total % 10) % 10)


# --------------------------------------------------------------------------- dumps

def read_dump(path: str):
    """Itera (key, dict) sobre um dump TSV (gz ou texto)."""
    opener = gzip.open if path.endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8", errors="replace") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t", 4)
            if len(parts) < 5:
                continue
            try:
                yield parts[1], json.loads(parts[4])
            except json.JSONDecodeError:
                continue


def progress(label: str, n: int, kept: int, t0: float):
    sys.stderr.write(f"\r{label}: {n:,} lidos, {kept:,} mantidos ({time.time() - t0:,.0f}s)   ")
    sys.stderr.flush()


# --------------------------------------------------------------------------- PocketBase

def new_id() -> str:
    return "".join(random.choice(ALPHABET) for _ in range(15))


def now_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.") + f"{datetime.now().microsecond // 1000:03d}Z"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--editions", required=True)
    ap.add_argument("--works", required=True)
    ap.add_argument("--authors", required=True)
    ap.add_argument("--db", required=True, help="caminho do pb_data/data.db")
    ap.add_argument("--langs", default="por", help="idiomas a manter, códigos MARC separados por vírgula (padrão: por)")
    ap.add_argument("--limit", type=int, default=0, help="para testes: no máximo N edições")
    args = ap.parse_args()

    langs = {"/languages/" + x.strip() for x in args.langs.split(",") if x.strip()}
    if not os.path.exists(args.db):
        sys.exit("Banco não encontrado. Suba o PocketBase uma vez antes (para criar as tabelas).")

    db = sqlite3.connect(args.db)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA synchronous=NORMAL")
    for t in ("works", "editions", "authors"):
        if not db.execute("SELECT 1 FROM sqlite_master WHERE name=?", (t,)).fetchone():
            sys.exit(f"Tabela {t} não existe: rode o PocketBase uma vez com as migrações do Octobooks.")

    # ---------------------------------------------------- 1. edições
    t0 = time.time()
    editions: dict[str, dict] = {}      # olKey da edição -> dados
    work_keys: set[str] = set()
    existing_isbn = {r[0] for r in db.execute("SELECT isbn13 FROM editions WHERE isbn13 != ''")}
    existing_ed_ol = {r[0] for r in db.execute("SELECT olKey FROM editions WHERE olKey != ''")}
    n = 0
    for key, rec in read_dump(args.editions):
        n += 1
        if n % 200000 == 0:
            progress("Edições", n, len(editions), t0)
        if key in existing_ed_ol:
            continue
        i13 = next((clean_isbn(x) for x in rec.get("isbn_13", []) if len(clean_isbn(x)) == 13), "")
        i10 = next((clean_isbn(x) for x in rec.get("isbn_10", []) if len(clean_isbn(x)) == 10), "")
        if not i13 and i10:
            i13 = isbn10_to_13(i10)
        rec_langs = {l.get("key") for l in rec.get("languages", []) if isinstance(l, dict)}
        brazilian = bool(BR_ISBN13.match(i13)) or bool(i10 and BR_ISBN10.match(i10))
        if not (rec_langs & langs) and not brazilian:
            continue
        if i13 and i13 in existing_isbn:
            continue
        works = rec.get("works") or []
        if not works or not isinstance(works[0], dict) or not rec.get("title"):
            continue
        wk = works[0]["key"]
        lang = "pt-BR" if brazilian and ("/languages/por" in rec_langs or not rec_langs) else \
            ("pt" if "/languages/por" in rec_langs else (sorted(rec_langs)[0].split("/")[-1] if rec_langs else ""))
        fmt = norm(rec.get("physical_format", ""))
        covers = [c for c in rec.get("covers", []) if isinstance(c, int) and c > 0]
        editions[key] = {
            "work": wk,
            "title": rec.get("title", "")[:500],
            "subtitle": rec.get("subtitle", "")[:500],
            "isbn13": i13,
            "isbn10": i10,
            "publisher": (rec.get("publishers") or [""])[0][:300],
            "year": year_of(rec.get("publish_date")),
            "pages": rec.get("number_of_pages") if isinstance(rec.get("number_of_pages"), int) else None,
            "lang": lang,
            "format": "ebook" if "ebook" in fmt or "electronic" in fmt else ("audiobook" if "audio" in fmt else "physical"),
            "coverUrl": f"https://covers.openlibrary.org/b/id/{covers[0]}-M.jpg" if covers else "",
            "brazilian": brazilian,
        }
        if i13:
            existing_isbn.add(i13)
        work_keys.add(wk)
        if args.limit and len(editions) >= args.limit:
            break
    progress("Edições", n, len(editions), t0)
    sys.stderr.write("\n")

    # ---------------------------------------------------- 2. obras
    t0 = time.time()
    works: dict[str, dict] = {}
    author_keys: set[str] = set()
    n = 0
    for key, rec in read_dump(args.works):
        n += 1
        if n % 200000 == 0:
            progress("Obras", n, len(works), t0)
        if key not in work_keys:
            continue
        aks = []
        for a in rec.get("authors", []) or []:
            ak = (a.get("author") or {}).get("key") if isinstance(a, dict) else None
            if ak:
                aks.append(ak)
                author_keys.add(ak)
        subjects = [s for s in rec.get("subjects", []) if isinstance(s, str)]
        works[key] = {
            "title": rec.get("title", "")[:500],
            "subtitle": rec.get("subtitle", "")[:500],
            "authors": aks[:20],
            "description": text_value(rec.get("description"))[:20000],
            "firstYear": year_of(rec.get("first_publish_date")),
            "genres": genres_from(subjects),
            "kind": kind_from(subjects),
        }
    progress("Obras", n, len(works), t0)
    sys.stderr.write("\n")

    # ---------------------------------------------------- 3. autores
    t0 = time.time()
    authors: dict[str, str] = {}
    n = 0
    for key, rec in read_dump(args.authors):
        n += 1
        if n % 200000 == 0:
            progress("Autores", n, len(authors), t0)
        if key in author_keys and rec.get("name"):
            authors[key] = rec["name"][:300]
    progress("Autores", n, len(authors), t0)
    sys.stderr.write("\n")

    # ---------------------------------------------------- 4. gravação
    ts = now_str()
    author_slugs = {r[0]: r[1] for r in db.execute("SELECT slug, id FROM authors")}
    author_by_ol = {r[0]: r[1] for r in db.execute("SELECT olKey, id FROM authors WHERE olKey != ''")}
    work_slugs = {r[0] for r in db.execute("SELECT slug FROM works")}
    work_by_ol = {r[0]: r[1] for r in db.execute("SELECT olKey, id FROM works WHERE olKey != ''")}

    def author_id(ol_key: str) -> str | None:
        if ol_key in author_by_ol:
            return author_by_ol[ol_key]
        name = authors.get(ol_key)
        if not name:
            return None
        slug = slugify(name)
        if slug in author_slugs:           # mesmo nome já existe: reaproveita
            author_by_ol[ol_key] = author_slugs[slug]
            return author_slugs[slug]
        aid = new_id()
        db.execute("INSERT INTO authors (id, name, slug, olKey, hcId, bio, created, updated) VALUES (?,?,?,?,?,?,?,?)",
                   (aid, name, slug, ol_key, "", "", ts, ts))
        author_slugs[slug] = aid
        author_by_ol[ol_key] = aid
        return aid

    def unique_slug(base: str) -> str:
        slug, k = base, 2
        while slug in work_slugs:
            slug = f"{base}-{k}"
            k += 1
        work_slugs.add(slug)
        return slug

    # Título em português de cada obra: edição brasileira mais recente primeiro.
    pt_titles: dict[str, str] = {}
    ranked = sorted(editions.values(), key=lambda e: (e["brazilian"], e["lang"].startswith("pt"), e["year"] or 0), reverse=True)
    for e in ranked:
        if e["lang"].startswith("pt") and e["work"] not in pt_titles:
            pt_titles[e["work"]] = e["title"][:1].upper() + e["title"][1:]

    t0 = time.time()
    done_w = done_e = 0
    for i, (ekey, ed) in enumerate(editions.items(), 1):
        wkey = ed["work"]
        wid = work_by_ol.get(wkey)
        if not wid:
            w = works.get(wkey) or {"title": ed["title"], "subtitle": ed["subtitle"], "authors": [], "description": "",
                                    "firstYear": None, "genres": [], "kind": ""}
            aids = [a for a in (author_id(k) for k in w["authors"]) if a]
            names = [authors.get(k, "") for k in w["authors"]]
            wid = new_id()
            original = w["title"] or ed["title"]
            # Exibe o título em português (da edição brasileira/portuguesa mantida);
            # o original fica guardado e também entra na busca.
            pt_title = pt_titles.get(wkey, "")
            title = pt_title if pt_title and norm(pt_title) != norm(original) else original
            original_title = original if title != original else ""
            subtitle = w["subtitle"] if title == original else ""
            db.execute(
                "INSERT INTO works (id, title, subtitle, originalTitle, slug, authors, series, seriesPosition, kind, genres,"
                " description, firstYear, olKey, hcId, searchText, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (wid, title, subtitle, original_title, unique_slug(slugify(title + (" " + names[0] if names else ""))),
                 json.dumps(aids), "", 0, w["kind"], json.dumps(w["genres"], ensure_ascii=False), w["description"],
                 w["firstYear"] or 0, wkey, "", norm(" ".join([title, original_title, subtitle, " ".join(names)])), ts, ts))
            work_by_ol[wkey] = wid
            done_w += 1
        db.execute(
            "INSERT INTO editions (id, work, title, isbn13, isbn10, publisher, year, pages, lang, format, cover, coverUrl,"
            " source, gbId, olKey, brazilian, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (new_id(), wid, ed["title"], ed["isbn13"], ed["isbn10"], ed["publisher"], ed["year"] or 0, ed["pages"] or 0,
             ed["lang"], ed["format"], "", ed["coverUrl"], "openlibrary", "", ekey, 1 if ed["brazilian"] else 0, ts, ts))
        done_e += 1
        if i % 5000 == 0:
            db.commit()
            progress("Gravando", i, done_e, t0)
    db.commit()
    progress("Gravando", len(editions), done_e, t0)
    sys.stderr.write("\n")
    db.execute("PRAGMA optimize")
    db.close()
    print(f"Pronto: {done_w:,} obras e {done_e:,} edições novas; {len(authors):,} autores lidos.")


if __name__ == "__main__":
    main()
