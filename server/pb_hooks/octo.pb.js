/// <reference path="../pb_data/types.d.ts" />
//
// Octobooks — rotas próprias. Todas em /api/octo/*.
// A lógica vive em lib/catalog.js (carregado dentro de cada handler, como
// exige o JSVM do PocketBase).

// ---------------------------------------------------------------------------
// Busca: catálogo local primeiro; Google Books quando faltar ou se pedido.
//   GET /api/octo/search?q=duna&remote=auto|1|0
// ---------------------------------------------------------------------------
routerAdd("GET", "/api/octo/search", (e) => {
  const lib = require(`${__hooks}/lib/catalog.js`)
  const q = String(e.request.url.query().get("q") || "").trim()
  const remote = String(e.request.url.query().get("remote") || "auto")
  if (q.length < 2) return e.json(200, { local: [], remote: [] })

  const local = lib.searchLocal(e.app, q, 24)
  let remoteGroups = []
  let remoteError = ""
  const wantRemote = remote === "1" || (remote === "auto" && (local.length < 6 || lib.looksLikeIsbn(q)))
  if (wantRemote) {
    try { remoteGroups = lib.searchGoogle(e.app, q) }
    catch (err) { remoteError = String(err.message || err) }
  }
  // Remove do remoto o que já aparece no local.
  const localIds = {}
  local.forEach((w) => { localIds[w.id] = true })
  remoteGroups = remoteGroups.filter((g) => !g.editions.some((ed) => ed.localWorkId && localIds[ed.localWorkId]))
  return e.json(200, { local, remote: remoteGroups, remoteError, searchedRemote: wantRemote })
}, $apis.requireAuth())

// ---------------------------------------------------------------------------
// Página do livro (obra completa, com edições).  GET /api/octo/works/:slug
// ---------------------------------------------------------------------------
routerAdd("GET", "/api/octo/works/{slug}", (e) => {
  const lib = require(`${__hooks}/lib/catalog.js`)
  const slug = e.request.pathValue("slug")
  const work = lib.findOne(e.app, "works", "slug = {:s} || id = {:s}", { s: slug })
  if (!work) return e.json(404, { message: "Livro não encontrado" })
  const out = lib.workPayload(e.app, work, { full: true })
  // Outros livros da mesma série, em ordem.
  if (out.series) {
    const sibs = e.app.findRecordsByFilter("works", "series = {:s}", "seriesPosition", 80, 0, { s: out.series.id })
    out.series.works = sibs.map((w) => {
      const p = lib.workPayload(e.app, w)
      return { id: p.id, slug: p.slug, title: p.title, position: w.getFloat("seriesPosition") || null, cover: p.edition ? p.edition.cover : "" }
    })
  }
  out.authorSlugs = work.getStringSlice("authors").map((id) => {
    try { const a = e.app.findRecordById("authors", id); return { name: a.getString("name"), slug: a.getString("slug") } } catch (_) { return null }
  }).filter(Boolean)
  return e.json(200, out)
}, $apis.requireAuth())

// ---------------------------------------------------------------------------
// Autor.  GET /api/octo/authors/:slug
// ---------------------------------------------------------------------------
routerAdd("GET", "/api/octo/authors/{slug}", (e) => {
  const lib = require(`${__hooks}/lib/catalog.js`)
  const a = lib.findOne(e.app, "authors", "slug = {:s}", { s: e.request.pathValue("slug") })
  if (!a) return e.json(404, { message: "Autor não encontrado" })
  const works = e.app.findRecordsByFilter("works", "authors ~ {:id}", "-firstYear", 200, 0, { id: a.id })
  return e.json(200, {
    id: a.id, name: a.getString("name"), slug: a.getString("slug"), bio: a.getString("bio"),
    works: works.map((w) => lib.workPayload(e.app, w)),
  })
}, $apis.requireAuth())

// ---------------------------------------------------------------------------
// Adicionar à estante a partir de qualquer origem.
//   POST /api/octo/shelf/add  { gbId? | editionId? | workId?, status? }
// ---------------------------------------------------------------------------
routerAdd("POST", "/api/octo/shelf/add", (e) => {
  const lib = require(`${__hooks}/lib/catalog.js`)
  const body = e.requestInfo().body || {}
  const uid = e.auth.id
  const status = ["want", "reading", "read", "dnf", "wishlist"].indexOf(body.status) >= 0 ? body.status : "want"

  let edition = null, work = null
  try {
    if (body.gbId) edition = lib.editionFromGoogle(e.app, String(body.gbId))
    else if (body.editionId) edition = e.app.findRecordById("editions", String(body.editionId))
    if (edition) work = e.app.findRecordById("works", edition.getString("work"))
    else if (body.workId) work = e.app.findRecordById("works", String(body.workId))
  } catch (err) {
    return e.json(400, { message: String(err.message || err) })
  }
  if (!work) return e.json(400, { message: "Informe o livro." })
  if (!edition) {
    const eds = e.app.findRecordsByFilter("editions", "work = {:w}", "-brazilian,-year", 1, 0, { w: work.id })
    edition = eds[0] || null
  }

  let entry = lib.findOne(e.app, "shelf", "user = {:u} && work = {:w}", { u: uid, w: work.id })
  const isNew = !entry
  if (isNew) {
    entry = new Record(e.app.findCollectionByNameOrId("shelf"))
    entry.set("user", uid)
    entry.set("work", work.id)
    entry.set("status", status)
    entry.set("owned", status !== "wishlist")
    if (status === "reading") entry.set("startedAt", new Date().toISOString())
    if (status === "read") { entry.set("finishedAt", new Date().toISOString()); entry.set("finishedYear", new Date().getFullYear()) }
  }
  if (edition) entry.set("edition", edition.id)
  e.app.save(entry)

  // Capa própria para quem está na estante de alguém.
  if (edition && !edition.getString("cover") && edition.getString("coverUrl")) {
    lib.attachCover(e.app, edition, edition.getString("coverUrl"))
  }
  return e.json(200, { shelfId: entry.id, workId: work.id, slug: work.getString("slug"), created: isNew })
}, $apis.requireAuth())

// ---------------------------------------------------------------------------
// Cadastro manual (último recurso).  POST /api/octo/works/manual
// ---------------------------------------------------------------------------
routerAdd("POST", "/api/octo/works/manual", (e) => {
  const lib = require(`${__hooks}/lib/catalog.js`)
  const b = e.requestInfo().body || {}
  const title = String(b.title || "").trim()
  const authors = String(b.authors || "").split(/[,;]/).map((s) => s.trim()).filter(Boolean)
  if (!title || !authors.length) return e.json(400, { message: "Título e autor são obrigatórios." })
  try {
    const work = lib.upsertWork(e.app, {
      title, subtitle: b.subtitle, authors, kind: b.kind, genres: b.genre ? [b.genre] : [],
      seriesName: b.series, seriesPosition: b.seriesPosition, seriesTotal: b.seriesTotal,
      description: b.description,
    })
    const ed = lib.upsertEdition(e.app, work, {
      isbn13: b.isbn, publisher: b.publisher, year: b.year, pages: b.pages,
      lang: b.lang || "pt-BR", format: b.format, coverUrl: b.coverUrl, source: "manual",
    })
    if (b.coverUrl) lib.attachCover(e.app, ed, b.coverUrl)
    return e.json(200, { workId: work.id, editionId: ed.id, slug: work.getString("slug") })
  } catch (err) {
    return e.json(400, { message: String(err.message || err) })
  }
}, $apis.requireAuth())

// ---------------------------------------------------------------------------
// Enriquecer obra pela Hardcover (série/posição).  POST /api/octo/works/:id/enrich
// ---------------------------------------------------------------------------
routerAdd("POST", "/api/octo/works/{id}/enrich", (e) => {
  const lib = require(`${__hooks}/lib/catalog.js`)
  try {
    const work = e.app.findRecordById("works", e.request.pathValue("id"))
    const eds = e.app.findRecordsByFilter("editions", "work = {:w} && isbn13 != ''", "-brazilian,-year", 5, 0, { w: work.id })
    let ok = false
    for (const ed of eds) { if (lib.enrichFromHardcover(e.app, work, ed.getString("isbn13"))) { ok = true; break } }
    return e.json(200, { updated: ok, work: lib.workPayload(e.app, work) })
  } catch (err) {
    return e.json(400, { message: String(err.message || err) })
  }
}, $apis.requireAuth())

// ---------------------------------------------------------------------------
// Perfil público (só campos não sensíveis).  GET /api/octo/u/:handle
// ---------------------------------------------------------------------------
routerAdd("GET", "/api/octo/u/{handle}", (e) => {
  const lib = require(`${__hooks}/lib/catalog.js`)
  const u = lib.findOne(e.app, "users", "handle = {:h}", { h: String(e.request.pathValue("handle")).toLowerCase() })
  if (!u || !u.getBool("isPublic")) return e.json(404, { message: "Perfil não encontrado ou privado." })
  const entries = e.app.findRecordsByFilter("shelf", "user = {:u} && status != 'wishlist'", "-updated", 2000, 0, { u: u.id })
  const books = entries.map((s) => {
    let w = null
    try { w = e.app.findRecordById("works", s.getString("work")) } catch (_) { return null }
    let cover = ""
    try { if (s.getString("edition")) cover = lib.editionCover(e.app.findRecordById("editions", s.getString("edition"))) } catch (_) {}
    if (!cover) { const p = lib.workPayload(e.app, w); cover = p.edition ? p.edition.cover : "" }
    return {
      slug: w.getString("slug"), title: w.getString("title"), authors: lib.authorNames(e.app, w),
      cover, status: s.getString("status"), finishedYear: s.getInt("finishedYear") || null,
      recommended: s.getBool("recommended"),
    }
  }).filter(Boolean)
  const quotes = e.app.findRecordsByFilter("quotes", "user = {:u} && isPublic = true", "-created", 100, 0, { u: u.id }).map((q) => {
    let title = ""
    try { const s = e.app.findRecordById("shelf", q.getString("shelf")); title = e.app.findRecordById("works", s.getString("work")).getString("title") } catch (_) {}
    return { text: q.getString("text"), page: q.getString("page"), title }
  })
  return e.json(200, {
    name: u.getString("name"), handle: u.getString("handle"), bio: u.getString("bio"),
    avatar: lib.fileUrl(u, "avatar", "200x200"), books, quotes,
  })
})

// ---------------------------------------------------------------------------
// Importar backup do Octobooks antigo (JSON).  POST /api/octo/import-legacy
//   { books: [...] }  — o cliente envia em lotes de ~25 livros.
// ---------------------------------------------------------------------------
routerAdd("POST", "/api/octo/import-legacy", (e) => {
  const lib = require(`${__hooks}/lib/catalog.js`)
  const books = (e.requestInfo().body || {}).books || []
  const uid = e.auth.id
  const res = { created: 0, skipped: 0, errors: [] }
  const toDate = (v) => {
    if (!v) return ""
    const d = new Date(String(v).length === 10 ? v + "T12:00:00Z" : v)
    return isNaN(d.getTime()) ? "" : d.toISOString()
  }
  for (const b of books) {
    try {
      const authors = String(b.author || "").split(/[,;&]/).map((s) => s.trim()).filter(Boolean)
      const work = lib.upsertWork(e.app, {
        title: b.title, authors: authors.length ? authors : ["Autor desconhecido"],
        kind: b.bookType === "nonfiction" ? "nonfiction" : (b.bookType === "fiction" ? "fiction" : ""),
        genres: b.genre ? [b.genre] : [], description: b.description,
        seriesName: b.series || b.universe || "", seriesPosition: Number(b.volume) || 0, seriesTotal: Number(b.seriesTotal) || 0,
      })
      const ed = lib.upsertEdition(e.app, work, {
        isbn13: b.isbn, publisher: b.publisher, year: Number(b.year) || null, pages: Number(b.pages) || null,
        lang: b.lang, format: b.format, coverUrl: b.cover, source: "legacy",
      })
      if (b.cover) lib.attachCover(e.app, ed, String(b.cover))

      if (lib.findOne(e.app, "shelf", "user = {:u} && work = {:w}", { u: uid, w: work.id })) { res.skipped++; continue }
      const s = new Record(e.app.findCollectionByNameOrId("shelf"))
      s.set("user", uid)
      s.set("work", work.id)
      s.set("edition", ed.id)
      s.set("status", ["want", "reading", "read", "dnf", "wishlist"].indexOf(b.status) >= 0 ? b.status : "want")
      s.set("owned", b.status === "wishlist" ? false : b.possession !== false)
      if (b.readAt) s.set("finishedAt", toDate(b.readAt))
      if (Number(b.readYear)) s.set("finishedYear", Number(b.readYear))
      if (Number(b.targetYear)) s.set("targetYear", Number(b.targetYear))
      if (Number(b.currentPage)) s.set("currentPage", Number(b.currentPage))
      if (Number(b.rating)) s.set("rating", Number(b.rating))
      const notes = [b.notes, b.finalReflection].filter(Boolean).join("\n\n")
      if (notes) s.set("notes", notes)
      if (b.tags && b.tags.length) s.set("tags", b.tags)
      if (b.isRecommended) s.set("recommended", true)
      if (b.price) s.set("price", Number(b.price))
      if (b.rereads) s.set("rereads", Number(b.rereads))
      if (b.addedAt) s.set("startedAt", b.status === "reading" ? toDate(b.addedAt) : "")
      e.app.save(s)

      for (const j of b.journal || []) {
        const r = new Record(e.app.findCollectionByNameOrId("journal"))
        r.set("user", uid); r.set("shelf", s.id); r.set("date", toDate(j.date || j.createdAt) || new Date().toISOString()); r.set("text", j.text || "")
        e.app.save(r)
      }
      for (const q of b.quotes || []) {
        if (!q.text) continue
        const r = new Record(e.app.findCollectionByNameOrId("quotes"))
        r.set("user", uid); r.set("shelf", s.id); r.set("text", q.text); r.set("page", q.page ? String(q.page) : ""); r.set("isPublic", !!q.isPublic)
        e.app.save(r)
      }
      res.created++
    } catch (err) {
      res.errors.push((b && b.title ? b.title + ": " : "") + String(err.message || err))
    }
  }
  return e.json(200, res)
}, $apis.requireAuth())

// ---------------------------------------------------------------------------
// Cadastro de contas: só com o código de convite (se OCTO_INVITE_CODE existir).
// ---------------------------------------------------------------------------
onRecordCreateRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next()
  const code = $os.getenv("OCTO_INVITE_CODE")
  const sent = String((e.requestInfo().body || {}).invite || "")
  if (code && sent !== code) throw new BadRequestError("Código de convite inválido.")
  e.record.set("role", "reader")
  e.record.set("isPublic", false)
  return e.next()
}, "users")

// Ninguém promove a si mesmo a curador pela API.
onRecordUpdateRequest((e) => {
  if (e.hasSuperuserAuth()) return e.next()
  const original = e.record.original()
  e.record.set("role", original.getString("role"))
  return e.next()
}, "users")

// Página do livro com capa própria: baixa a capa quando a obra entra numa estante.
onRecordAfterCreateSuccess((e) => {
  const lib = require(`${__hooks}/lib/catalog.js`)
  try {
    const edId = e.record.getString("edition")
    if (edId) {
      const ed = e.app.findRecordById("editions", edId)
      if (!ed.getString("cover") && ed.getString("coverUrl")) lib.attachCover(e.app, ed, ed.getString("coverUrl"))
    }
  } catch (_) {}
  return e.next()
}, "shelf")
