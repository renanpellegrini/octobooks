// Octobooks — lógica do catálogo usada pelas rotas (pb_hooks).
//
// Fontes, em ordem de preferência:
//   1. catálogo local (importado do dump da Open Library + o que já foi adicionado);
//   2. Google Books, sob demanda, priorizando edições em português do Brasil e
//      as mais recentes (cada consulta fica em cache para poupar a cota);
//   3. Hardcover (opcional, com token): série e posição na série.
//
// Observação sobre o PocketBase JSVM: cada handler roda isolado, então este
// arquivo é carregado com require() dentro de cada rota.

// As variáveis OCTO_GB_BASE / OCTO_HC_URL só existem para testes locais.
const GB_BASE = $os.getenv("OCTO_GB_BASE") || "https://www.googleapis.com/books/v1/volumes"
const HC_URL = $os.getenv("OCTO_HC_URL") || "https://api.hardcover.app/v1/graphql"
const UA = "Octobooks/2.0 (self-hosted, uso pessoal)"
const CACHE_DAYS = 14

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------

const ACCENTS = { á:"a",à:"a",â:"a",ã:"a",ä:"a",é:"e",è:"e",ê:"e",ë:"e",í:"i",ì:"i",î:"i",ï:"i",
  ó:"o",ò:"o",ô:"o",õ:"o",ö:"o",ú:"u",ù:"u",û:"u",ü:"u",ç:"c",ñ:"n" }

function norm(s) {
  s = String(s || "").toLowerCase()
  let out = ""
  for (const ch of s) out += ACCENTS[ch] !== undefined ? ACCENTS[ch] : ch
  return out.replace(/[^a-z0-9]+/g, " ").trim()
}

function slugify(s) {
  return norm(s).replace(/ /g, "-").slice(0, 120) || "sem-titulo"
}

function titleKey(title, author) {
  // Chave de "mesma obra": título sem subtítulo + sobrenome do 1º autor.
  const t = norm(String(title || "").split(/[:(]/)[0])
  const a = norm(author || "").split(" ")
  return t + "|" + (a.length ? a[a.length - 1] : "")
}

// ---------------------------------------------------------------------------
// ISBN
// ---------------------------------------------------------------------------

function cleanIsbn(s) { return String(s || "").replace(/[^0-9Xx]/g, "").toUpperCase() }

function isbn10to13(i10) {
  const core = "978" + i10.slice(0, 9)
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Number(core[i]) * (i % 2 ? 3 : 1)
  return core + ((10 - (sum % 10)) % 10)
}

function toIsbn13(s) {
  const c = cleanIsbn(s)
  if (c.length === 13) return c
  if (c.length === 10) return isbn10to13(c)
  return ""
}

// Prefixos da agência brasileira de ISBN: 978-85 e 978-65.
function isBrazilianIsbn(i13) { return /^978(85|65)/.test(i13 || "") }

function looksLikeIsbn(q) {
  const c = cleanIsbn(q)
  return c.length === 10 || c.length === 13
}

// ---------------------------------------------------------------------------
// Gêneros
// ---------------------------------------------------------------------------

const GENRE_MAP = [
  [/science fiction|ficcao cientifica/, "Ficção científica"],
  [/fantas/, "Fantasia"],
  [/horror|terror/, "Terror"],
  [/mystery|thriller|suspense|crime|detective|policial/, "Suspense e mistério"],
  [/romance|love stor/, "Romance"],
  [/comic|graphic novel|manga|quadrinho/, "Quadrinhos"],
  [/poetry|poesia/, "Poesia"],
  [/biograph|autobiograph|memoir|biografia/, "Biografia e memórias"],
  [/histor/, "História"],
  [/philosoph|filosofia/, "Filosofia"],
  [/political|politic|politica/, "Política"],
  [/econom|business|financ|economia/, "Economia e negócios"],
  [/psycholog|psicologia/, "Psicologia"],
  [/self help|autoajuda|self-help/, "Desenvolvimento pessoal"],
  [/religio|spiritual|christian|religiao/, "Religião e espiritualidade"],
  [/science|ciencia/, "Ciência"],
  [/juvenile|young adult|infantojuvenil|juvenil/, "Juvenil"],
  [/children|infantil/, "Infantil"],
  [/law|direito/, "Direito"],
  [/art|arte/, "Artes"],
  [/cook|culinaria/, "Culinária"],
  [/travel|viagem/, "Viagem"],
  [/fiction|ficcao|literatura|novel/, "Ficção"],
]

function genresFrom(categories) {
  const out = []
  for (const c of categories || []) {
    const n = norm(c)
    for (const [re, label] of GENRE_MAP) {
      if (re.test(n) && out.indexOf(label) < 0) { out.push(label); break }
    }
  }
  return out.slice(0, 4)
}

function kindFrom(categories) {
  const all = norm((categories || []).join(" "))
  if (!all) return ""
  return /fiction|ficcao|novel|romance|fantas|conto|poesia|poetry|comic/.test(all) && !/nonfiction|non fiction/.test(all)
    ? "fiction" : "nonfiction"
}

// ---------------------------------------------------------------------------
// Acesso ao banco
// ---------------------------------------------------------------------------

function findOne(app, coll, filter, params) {
  try { return app.findFirstRecordByFilter(coll, filter, params || {}) } catch (_) { return null }
}

function uniqueSlug(app, coll, base) {
  let slug = base, n = 2
  while (findOne(app, coll, "slug = {:s}", { s: slug })) slug = base + "-" + n++
  return slug
}

function upsertAuthor(app, name) {
  name = String(name || "").trim()
  if (!name) return null
  const slug = slugify(name)
  const found = findOne(app, "authors", "slug = {:s}", { s: slug })
  if (found) return found
  const rec = new Record(app.findCollectionByNameOrId("authors"))
  rec.set("name", name)
  rec.set("slug", slug)
  app.save(rec)
  return rec
}

function upsertSeries(app, name, total) {
  name = String(name || "").trim()
  if (!name) return null
  const slug = slugify(name)
  let rec = findOne(app, "series", "slug = {:s}", { s: slug })
  if (!rec) {
    rec = new Record(app.findCollectionByNameOrId("series"))
    rec.set("name", name)
    rec.set("slug", slug)
  }
  if (total && !rec.getInt("total")) rec.set("total", total)
  app.save(rec)
  return rec
}

function authorNames(app, work) {
  const ids = work.getStringSlice("authors")
  const out = []
  for (const id of ids) {
    try { out.push(app.findRecordById("authors", id).getString("name")) } catch (_) {}
  }
  return out
}

function refreshSearchText(app, work) {
  const names = authorNames(app, work)
  let s = ""
  try { if (work.getString("series")) s = app.findRecordById("series", work.getString("series")).getString("name") } catch (_) {}
  work.set("searchText", norm([work.getString("title"), work.getString("originalTitle"), work.getString("subtitle"), names.join(" "), s].join(" ")))
}

/**
 * Encontra ou cria a obra. Casamento: mesma chave título+sobrenome do 1º autor.
 * data: { title, subtitle, authors[], kind, genres[], description, firstYear,
 *         seriesName, seriesPosition, seriesTotal, olKey }
 */
function upsertWork(app, data) {
  const title = String(data.title || "").trim()
  if (!title) throw new Error("Título obrigatório")
  const authors = (data.authors || []).map((a) => String(a).trim()).filter(Boolean)
  const key = titleKey(title, authors[0])

  // Busca candidata pela FTS e confirma pela chave.
  let work = null
  if (data.olKey) work = findOne(app, "works", "olKey = {:k}", { k: data.olKey })
  if (!work) {
    for (const id of ftsIds(app, norm(title.split(/[:(]/)[0]), 15)) {
      const w = findOne(app, "works", "id = {:id}", { id })
      if (w && titleKey(w.getString("title"), authorNames(app, w)[0]) === key) { work = w; break }
    }
  }

  const isNew = !work
  if (isNew) {
    work = new Record(app.findCollectionByNameOrId("works"))
    work.set("title", title)
    work.set("slug", uniqueSlug(app, "works", slugify(title + (authors[0] ? " " + authors[0] : ""))))
    work.set("authors", authors.map((n) => upsertAuthor(app, n)).filter(Boolean).map((r) => r.id))
  }
  // Completa campos vazios sem sobrescrever curadoria existente.
  const fill = (field, value) => {
    if (value === undefined || value === null || value === "") return
    if (Array.isArray(value) && !value.length) return
    const cur = work.get(field)
    const empty = cur === null || cur === undefined || cur === "" || cur === 0 ||
      (Array.isArray(cur) && !cur.length) || String(cur) === "[]" || String(cur) === "null"
    if (empty) work.set(field, value)
  }
  fill("subtitle", data.subtitle)
  fill("kind", data.kind)
  fill("genres", data.genres)
  fill("description", data.description)
  fill("firstYear", data.firstYear)
  fill("olKey", data.olKey)
  if (data.seriesName && !work.getString("series")) {
    const s = upsertSeries(app, data.seriesName, data.seriesTotal)
    if (s) work.set("series", s.id)
    if (data.seriesPosition) work.set("seriesPosition", Number(data.seriesPosition))
  }
  refreshSearchText(app, work)
  app.save(work)
  return work
}

/** Coloca a capa como arquivo próprio (miniaturas servidas pelo PocketBase). */
function attachCover(app, edition, url) {
  if (!url || edition.getString("cover")) return false
  try {
    let file
    if (url.indexOf("data:") === 0) {
      const m = url.match(/^data:image\/(\w+);base64,(.*)$/)
      if (!m) return false
      file = $filesystem.fileFromBytes(base64ToBytes(m[2]), "capa." + (m[1] === "jpeg" ? "jpg" : m[1]))
    } else {
      file = $filesystem.fileFromURL(url, 15)
      // O Google devolve um GIF minúsculo de "sem imagem" em alguns casos.
      if (!file || file.size < 2500) return false
      const ext = (url.match(/\.(png|webp|gif)(\?|$)/i) || [])[1] || "jpg"
      file.originalName = "capa." + ext.toLowerCase()
      file.name = "capa_" + $security.randomString(10).toLowerCase() + "." + ext.toLowerCase()
    }
    edition.set("cover", file)
    app.save(edition)
    return true
  } catch (e) {
    console.log("capa não baixada:", url, String(e))
    return false
  }
}

function base64ToBytes(b64) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, "")
  const out = []
  let buf = 0, bits = 0
  for (const c of clean) {
    buf = (buf << 6) | chars.indexOf(c)
    bits += 6
    if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 0xff) }
  }
  return out
}

/**
 * Encontra ou cria a edição (deduplica por ISBN-13, depois por id do Google).
 * data: { title, isbn13, isbn10, publisher, year, pages, lang, format, coverUrl, source, gbId, olKey }
 */
function upsertEdition(app, work, data) {
  const i13 = toIsbn13(data.isbn13 || data.isbn10 || "")
  let ed = null
  if (i13) ed = findOne(app, "editions", "isbn13 = {:i}", { i: i13 })
  if (!ed && data.gbId) ed = findOne(app, "editions", "gbId = {:g}", { g: data.gbId })
  if (ed) return ed
  ed = new Record(app.findCollectionByNameOrId("editions"))
  ed.set("work", work.id)
  ed.set("title", data.title || work.getString("title"))
  ed.set("isbn13", i13)
  ed.set("isbn10", cleanIsbn(data.isbn10 || "").length === 10 ? cleanIsbn(data.isbn10) : "")
  ed.set("publisher", data.publisher || "")
  if (data.year) ed.set("year", Number(data.year))
  if (data.pages) ed.set("pages", Number(data.pages))
  ed.set("lang", (data.lang || "").slice(0, 8))
  ed.set("format", data.format || "physical")
  ed.set("coverUrl", data.coverUrl && data.coverUrl.indexOf("data:") !== 0 ? data.coverUrl : "")
  ed.set("source", data.source || "manual")
  ed.set("gbId", data.gbId || "")
  ed.set("olKey", data.olKey || "")
  ed.set("brazilian", isBrazilianIsbn(i13) || data.lang === "pt-BR")
  app.save(ed)
  return ed
}

// ---------------------------------------------------------------------------
// Busca local (FTS5)
// ---------------------------------------------------------------------------

function ftsQuery(q) {
  const toks = norm(q).split(" ").filter((t) => t.length > 0).slice(0, 8)
  return toks.map((t) => '"' + t + '"*').join(" ")
}

function ftsIds(app, q, limit) {
  const fq = ftsQuery(q)
  if (!fq) return []
  const rows = arrayOf(new DynamicModel({ work_id: "" }))
  try {
    app.db()
      .newQuery("SELECT work_id FROM works_fts WHERE works_fts MATCH {:q} ORDER BY bm25(works_fts) LIMIT {:l}")
      .bind({ q: fq, l: limit || 40 })
      .all(rows)
  } catch (e) {
    console.log("fts falhou:", String(e))
    return []
  }
  return rows.map((r) => r.work_id)
}

function fileUrl(rec, field, thumb) {
  const name = rec.getString(field)
  if (!name) return ""
  return "/api/files/" + rec.collection().id + "/" + rec.id + "/" + encodeURIComponent(name) + (thumb ? "?thumb=" + thumb : "")
}

function editionCover(ed, thumb) {
  return fileUrl(ed, "cover", thumb || "320x480f") || ed.getString("coverUrl")
}

/** Melhor edição para mostrar: brasileira, depois com capa, depois mais recente. */
function pickEdition(editions) {
  const score = (e) =>
    (e.getBool("brazilian") ? 4000 : 0) +
    (e.getString("lang").indexOf("pt") === 0 || e.getString("lang") === "por" ? 2000 : 0) +
    (e.getString("cover") || e.getString("coverUrl") ? 1000 : 0) +
    (e.getInt("year") || 0) / 10
  let best = null
  for (const e of editions) if (!best || score(e) > score(best)) best = e
  return best
}

function editionPayload(ed) {
  return {
    id: ed.id,
    title: ed.getString("title"),
    isbn13: ed.getString("isbn13"),
    publisher: ed.getString("publisher"),
    year: ed.getInt("year") || null,
    pages: ed.getInt("pages") || null,
    lang: ed.getString("lang"),
    format: ed.getString("format"),
    brazilian: ed.getBool("brazilian"),
    cover: editionCover(ed),
    source: ed.getString("source"),
  }
}

function workPayload(app, work, opts) {
  opts = opts || {}
  let series = null
  try {
    if (work.getString("series")) {
      const s = app.findRecordById("series", work.getString("series"))
      series = { id: s.id, name: s.getString("name"), total: s.getInt("total") || null, position: work.getFloat("seriesPosition") || null }
    }
  } catch (_) {}
  const eds = app.findRecordsByFilter("editions", "work = {:w}", "-year", 60, 0, { w: work.id })
  const best = pickEdition(eds)
  const out = {
    id: work.id,
    slug: work.getString("slug"),
    title: work.getString("title"),
    subtitle: work.getString("subtitle"),
    originalTitle: work.getString("originalTitle"),
    authors: authorNames(app, work),
    kind: work.getString("kind"),
    genres: work.get("genres") || [],
    firstYear: work.getInt("firstYear") || null,
    series,
    edition: best ? editionPayload(best) : null,
    editionCount: eds.length,
  }
  if (opts.full) {
    out.description = work.getString("description")
    out.editions = eds
      .slice()
      .sort((a, b) => (b.getBool("brazilian") - a.getBool("brazilian")) || ((b.getInt("year") || 0) - (a.getInt("year") || 0)))
      .map(editionPayload)
  }
  return out
}

function searchLocal(app, q, limit) {
  limit = limit || 24
  const ids = []
  // ISBN exato primeiro.
  if (looksLikeIsbn(q)) {
    const ed = findOne(app, "editions", "isbn13 = {:i}", { i: toIsbn13(q) })
    if (ed) ids.push(ed.getString("work"))
  }
  for (const id of ftsIds(app, q, 60)) if (ids.indexOf(id) < 0) ids.push(id)
  const works = []
  for (const id of ids) {
    const w = findOne(app, "works", "id = {:id}", { id })
    if (w) works.push(workPayload(app, w))
  }
  // Mantém a relevância do FTS, mas sobe quem tem edição brasileira.
  const ranked = works.map((w, i) => ({ w, s: (works.length - i) + (w.edition && w.edition.brazilian ? works.length * 0.35 : 0) }))
  ranked.sort((a, b) => b.s - a.s)
  return ranked.slice(0, limit).map((r) => r.w)
}

// ---------------------------------------------------------------------------
// Google Books
// ---------------------------------------------------------------------------

function gbKey() {
  const k = $os.getenv("GOOGLE_BOOKS_API_KEY")
  return k ? "&key=" + encodeURIComponent(k) : ""
}

function cacheGet(app, key) {
  const rec = findOne(app, "gb_cache", "key = {:k}", { k: key })
  if (!rec) return null
  const age = (Date.now() - new Date(rec.getString("created").replace(" ", "T")).getTime()) / 86400000
  if (age > CACHE_DAYS) return null
  return rec.get("data")
}

function cachePut(app, key, data) {
  try {
    let rec = findOne(app, "gb_cache", "key = {:k}", { k: key })
    if (rec) app.delete(rec)
    rec = new Record(app.findCollectionByNameOrId("gb_cache"))
    rec.set("key", key)
    rec.set("data", data)
    app.save(rec)
  } catch (e) { console.log("cache gb:", String(e)) }
}

function gbFetch(app, url) {
  const cached = cacheGet(app, url)
  if (cached) return cached
  const res = $http.send({ url: url + gbKey(), method: "GET", timeout: 12, headers: { "User-Agent": UA } })
  if (res.statusCode === 429) throw new Error("Cota diária do Google Books esgotada. Tente amanhã ou configure GOOGLE_BOOKS_API_KEY.")
  if (res.statusCode !== 200) throw new Error("Google Books respondeu " + res.statusCode)
  const data = res.json
  cachePut(app, url, data)
  return data
}

function gbCover(info) {
  const links = info.imageLinks || {}
  let u = links.thumbnail || links.smallThumbnail || ""
  if (!u) return ""
  // Só força https nos domínios do Google (o mock de testes é http local).
  return u.replace(/^http:\/\/(books\.google|[a-z0-9.-]*googleusercontent)/, "https://$1").replace("&edge=curl", "")
}

function gbYear(info) {
  const m = String(info.publishedDate || "").match(/\d{4}/)
  return m ? Number(m[0]) : null
}

function gbParse(item) {
  const info = item.volumeInfo || {}
  let i13 = "", i10 = ""
  for (const id of info.industryIdentifiers || []) {
    if (id.type === "ISBN_13") i13 = id.identifier
    if (id.type === "ISBN_10") i10 = id.identifier
  }
  if (!i13 && i10) i13 = isbn10to13(cleanIsbn(i10))
  const lang = info.language || ""
  const br = isBrazilianIsbn(i13)
  return {
    gbId: item.id,
    title: info.title || "",
    subtitle: info.subtitle || "",
    authors: info.authors || [],
    publisher: info.publisher || "",
    year: gbYear(info),
    pages: info.pageCount || null,
    isbn13: i13,
    isbn10: i10,
    lang: br && lang.indexOf("pt") === 0 ? "pt-BR" : lang,
    brazilian: br,
    format: item.saleInfo && item.saleInfo.isEbook && !i13 ? "ebook" : "physical",
    cover: gbCover(info),
    categories: info.categories || [],
    description: info.description || "",
  }
}

/**
 * Busca no Google Books priorizando português do Brasil e edições recentes:
 *   A) relevância, restrita a português, mercado BR;
 *   B) as mais novas (orderBy=newest), mantendo só as que batem com a busca.
 * Junta por obra; em cada obra, a edição brasileira mais recente vem primeiro.
 */
function searchGoogle(app, q) {
  const isIsbn = looksLikeIsbn(q)
  const base = GB_BASE + "?printType=books&country=BR&projection=full"
  const term = isIsbn ? "isbn:" + cleanIsbn(q) : q
  const urlA = base + "&maxResults=30&langRestrict=pt&q=" + encodeURIComponent(term)
  const items = []
  const seen = {}
  const push = (it, rel) => {
    const p = gbParse(it)
    const key = p.isbn13 || p.gbId
    if (!p.title || seen[key]) return
    seen[key] = true
    p.rel = rel
    items.push(p)
  }

  ;(gbFetch(app, urlA).items || []).forEach((it, i) => push(it, 30 - i))

  if (!isIsbn) {
    const urlB = base + "&maxResults=20&langRestrict=pt&orderBy=newest&q=" + encodeURIComponent(term)
    const toks = norm(q).split(" ").filter((t) => t.length > 2)
    ;(gbFetch(app, urlB).items || []).forEach((it) => {
      const p = gbParse(it)
      const hay = norm(p.title + " " + p.subtitle + " " + p.authors.join(" "))
      if (toks.every((t) => hay.indexOf(t) >= 0)) push(it, 8)
    })
    // Pouco em português? Completa sem restrição de idioma.
    if (items.length < 6) {
      const urlC = base + "&maxResults=15&q=" + encodeURIComponent(term)
      ;(gbFetch(app, urlC).items || []).forEach((it, i) => push(it, 5 - i / 5))
    }
  } else if (!items.length) {
    ;(gbFetch(app, base + "&maxResults=5&q=" + encodeURIComponent(term)).items || []).forEach((it) => push(it, 20))
  }

  // Agrupa por obra.
  const groups = {}
  const order = []
  for (const p of items) {
    const k = titleKey(p.title, p.authors[0])
    if (!groups[k]) { groups[k] = { title: p.title, subtitle: p.subtitle, authors: p.authors, editions: [], score: 0 }; order.push(k) }
    const g = groups[k]
    g.editions.push(p)
    const s = p.rel + (p.brazilian ? 12 : 0) + (String(p.lang).indexOf("pt") === 0 ? 6 : 0) + (p.cover ? 2 : 0)
    if (s > g.score) g.score = s
  }
  const out = order.map((k) => groups[k])
  for (const g of out) {
    g.editions.sort((a, b) =>
      (b.brazilian - a.brazilian) ||
      ((String(b.lang).indexOf("pt") === 0) - (String(a.lang).indexOf("pt") === 0)) ||
      ((b.year || 0) - (a.year || 0)))
    // Marca edições que já existem no catálogo local.
    for (const e of g.editions) {
      const local = e.isbn13 ? findOne(app, "editions", "isbn13 = {:i}", { i: e.isbn13 }) : null
      e.localEditionId = local ? local.id : null
      e.localWorkId = local ? local.getString("work") : null
      delete e.rel
      delete e.description
    }
  }
  out.sort((a, b) => b.score - a.score)
  return out.slice(0, 20)
}

/** Cria (ou reaproveita) a edição local a partir de um volume do Google. */
function editionFromGoogle(app, gbId) {
  const existing = findOne(app, "editions", "gbId = {:g}", { g: gbId })
  if (existing) return existing
  const item = gbFetch(app, GB_BASE + "/" + encodeURIComponent(gbId) + "?country=BR&projection=full")
  const p = gbParse(item)
  const work = upsertWork(app, {
    title: p.title, subtitle: p.subtitle, authors: p.authors,
    kind: kindFrom(p.categories), genres: genresFrom(p.categories),
    description: stripHtml(p.description), firstYear: null,
  })
  const ed = upsertEdition(app, work, {
    title: p.title, isbn13: p.isbn13, isbn10: p.isbn10, publisher: p.publisher, year: p.year,
    pages: p.pages, lang: p.lang, format: p.format, coverUrl: p.cover, source: "google", gbId: p.gbId,
  })
  if (!ed.getString("cover") && p.cover) {
    // Tenta uma versão maior da capa; se não vier, fica a padrão.
    attachCover(app, ed, p.cover + "&fife=w480-h720") || attachCover(app, ed, p.cover)
  }
  try { enrichFromHardcover(app, work, ed.getString("isbn13")) } catch (_) {}
  return ed
}

function stripHtml(s) {
  return String(s || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, "").replace(/\n{3,}/g, "\n\n").trim()
}

// ---------------------------------------------------------------------------
// Hardcover (opcional): série e posição
// ---------------------------------------------------------------------------

function hcToken() {
  let t = $os.getenv("HARDCOVER_TOKEN") || ""
  if (!t) return ""
  return t.indexOf("Bearer ") === 0 ? t : "Bearer " + t
}

function hcQuery(query, variables) {
  const token = hcToken()
  if (!token) return null
  const res = $http.send({
    url: HC_URL, method: "POST", timeout: 10,
    headers: { "Content-Type": "application/json", authorization: token, "User-Agent": UA },
    body: JSON.stringify({ query, variables }),
  })
  if (res.statusCode !== 200) throw new Error("Hardcover " + res.statusCode)
  if (res.json && res.json.errors) throw new Error("Hardcover: " + JSON.stringify(res.json.errors).slice(0, 300))
  return res.json && res.json.data
}

function enrichFromHardcover(app, work, isbn13) {
  if (!hcToken() || !isbn13 || work.getString("series")) return false
  const q = "query Q($isbn: String!) { editions(where: {isbn_13: {_eq: $isbn}}, limit: 1) { book { id title book_series { position series { id name books_count } } } } }"
  let data
  try { data = hcQuery(q, { isbn: isbn13 }) }
  catch (_) {
    // Esquema mudou? Tenta sem a contagem de livros.
    data = hcQuery(q.replace(" books_count", ""), { isbn: isbn13 })
  }
  const book = data && data.editions && data.editions[0] && data.editions[0].book
  if (!book) return false
  if (!work.getString("hcId")) work.set("hcId", String(book.id))
  const bs = (book.book_series || []).find((x) => x && x.series)
  if (bs) {
    const s = upsertSeries(app, bs.series.name, bs.series.books_count || 0)
    if (s) {
      if (!s.getString("hcId")) { s.set("hcId", String(bs.series.id)); app.save(s) }
      work.set("series", s.id)
      if (bs.position) work.set("seriesPosition", Number(bs.position))
    }
  }
  refreshSearchText(app, work)
  app.save(work)
  return !!bs
}

module.exports = {
  norm, slugify, titleKey, cleanIsbn, toIsbn13, isBrazilianIsbn, looksLikeIsbn,
  genresFrom, kindFrom, findOne, upsertAuthor, upsertSeries, upsertWork, upsertEdition,
  attachCover, searchLocal, searchGoogle, editionFromGoogle, enrichFromHardcover,
  workPayload, editionPayload, editionCover, authorNames, fileUrl, stripHtml,
}
