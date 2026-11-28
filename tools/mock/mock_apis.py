"""Servidor falso de Google Books e Hardcover, só para testes locais."""
import json, re, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs

def vol(id, title, authors, publisher, date, isbn13, lang, pages, cats, sub=""):
    return {"id": id, "volumeInfo": {"title": title, "subtitle": sub, "authors": authors, "publisher": publisher,
        "publishedDate": date, "pageCount": pages, "language": lang, "categories": cats,
        "industryIdentifiers": [{"type": "ISBN_13", "identifier": isbn13}],
        "description": "<p>Descrição de <b>%s</b>.</p>" % title,
        "imageLinks": {"thumbnail": "http://127.0.0.1:8765/cover/%s.png?zoom=1&edge=curl" % id}},
        "saleInfo": {"isEbook": False}}

VOLS = [
    vol("gb1", "Duna", ["Frank Herbert"], "Aleph", "2017-07-01", "9788576573135", "pt", 680, ["Fiction / Science Fiction"]),
    vol("gb2", "Duna", ["Frank Herbert"], "Aleph", "2024-01-10", "9788576576808", "pt", 712, ["Fiction / Science Fiction"], "Edição especial"),
    vol("gb3", "Dune", ["Frank Herbert"], "Ace", "2019-10-01", "9780593099322", "en", 688, ["Fiction / Science Fiction"]),
    vol("gb4", "O Messias de Duna", ["Frank Herbert"], "Aleph", "2017-09-01", "9788576573753", "pt", 272, ["Fiction"]),
    vol("gb5", "Duna (Edição portuguesa)", ["Frank Herbert"], "Saída de Emergência", "2015-01-01", "9789896376754", "pt", 600, ["Fiction"]),
]

PNG = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000" "1f15c4890000000d49444154789c6360f8cf00000301010018dd8db40000000049454e44ae426082") * 1

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, obj, ctype="application/json"):
        b = obj if isinstance(obj, bytes) else json.dumps(obj).encode()
        self.send_response(code); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        u = urlparse(self.path); q = parse_qs(u.query)
        if u.path.startswith("/cover/"):
            # imagem de ~5KB para passar do filtro de "sem capa"
            return self.send(200, PNG + b"\0" * 5000, "image/png")
        m = re.match(r"/books/v1/volumes/(\w+)", u.path)
        if m:
            v = next((v for v in VOLS if v["id"] == m.group(1)), None)
            return self.send(200 if v else 404, v or {"error": "nf"})
        if u.path == "/books/v1/volumes":
            term = q.get("q", [""])[0].lower()
            items = VOLS
            if term.startswith("isbn:"):
                items = [v for v in VOLS if v["volumeInfo"]["industryIdentifiers"][0]["identifier"] == term[5:]]
            else:
                items = [v for v in VOLS if any(t in (v["volumeInfo"]["title"] + " " + " ".join(v["volumeInfo"]["authors"])).lower() for t in term.split())]
            if q.get("langRestrict") == ["pt"]:
                items = [v for v in items if v["volumeInfo"]["language"] == "pt"]
            if q.get("orderBy") == ["newest"]:
                items = sorted(items, key=lambda v: v["volumeInfo"]["publishedDate"], reverse=True)
            return self.send(200, {"totalItems": len(items), "items": items})
        self.send(404, {})
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0)); body = json.loads(self.rfile.read(n) or b"{}")
        isbn = body.get("variables", {}).get("isbn")
        if not self.headers.get("authorization", "").startswith("Bearer "):
            return self.send(401, {"error": "no token"})
        if isbn in ("9788576573135", "9788576576808"):
            return self.send(200, {"data": {"editions": [{"book": {"id": 312460, "title": "Dune", "book_series": [{"position": 1, "series": {"id": 1001, "name": "Duna", "books_count": 6}}]}}]}})
        return self.send(200, {"data": {"editions": []}})

HTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8765), H).serve_forever()
