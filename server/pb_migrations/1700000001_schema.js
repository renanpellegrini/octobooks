/// <reference path="../pb_data/types.d.ts" />
//
// Octobooks — esquema do banco.
//
// Catálogo compartilhado (obras, edições, autores, séries): leitura para
// qualquer pessoa logada; escrita só pelo servidor (hooks/importador) ou por
// quem tem papel "curator". Dados pessoais (estante, diário, citações, metas):
// só o dono lê e escreve. O perfil público sai por uma rota própria que expõe
// apenas campos não sensíveis (nada de nota, notas pessoais ou preço).

migrate((app) => {
  // --- users: campos extras no auth padrão ---------------------------------
  const users = app.findCollectionByNameOrId("users")
  users.fields.add(new Field({ name: "handle", type: "text", max: 32, pattern: "^[a-z0-9_]*$" }))
  users.fields.add(new Field({ name: "bio", type: "text", max: 280 }))
  users.fields.add(new Field({ name: "isPublic", type: "bool" }))
  users.fields.add(new Field({ name: "role", type: "select", values: ["reader", "curator"], maxSelect: 1 }))
  users.addIndex("idx_users_handle", true, "handle", "handle != ''")
  app.save(users)

  const AUTH = "@request.auth.id != ''"
  const CURATOR = "@request.auth.role = 'curator'"
  const OWNER = "user = @request.auth.id"
  const stamps = [
    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
  ]

  // --- authors ---------------------------------------------------------------
  const authors = new Collection({
    type: "base",
    name: "authors",
    listRule: AUTH, viewRule: AUTH, createRule: CURATOR, updateRule: CURATOR, deleteRule: null,
    fields: [
      { name: "name", type: "text", required: true, max: 300 },
      { name: "slug", type: "text", required: true, max: 320 },
      { name: "olKey", type: "text", max: 40 },
      { name: "hcId", type: "text", max: 40 },
      { name: "bio", type: "text", max: 5000 },
      ...stamps,
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_authors_slug ON authors (slug)",
      "CREATE INDEX idx_authors_ol ON authors (olKey)",
    ],
  })
  app.save(authors)

  // --- series ----------------------------------------------------------------
  const series = new Collection({
    type: "base",
    name: "series",
    listRule: AUTH, viewRule: AUTH, createRule: CURATOR, updateRule: CURATOR, deleteRule: null,
    fields: [
      { name: "name", type: "text", required: true, max: 300 },
      { name: "slug", type: "text", required: true, max: 320 },
      { name: "total", type: "number", onlyInt: true, min: 0 },
      { name: "hcId", type: "text", max: 40 },
      ...stamps,
    ],
    indexes: ["CREATE UNIQUE INDEX idx_series_slug ON series (slug)"],
  })
  app.save(series)

  // --- works (obra) ----------------------------------------------------------
  const works = new Collection({
    type: "base",
    name: "works",
    listRule: AUTH, viewRule: AUTH, createRule: CURATOR, updateRule: CURATOR, deleteRule: null,
    fields: [
      { name: "title", type: "text", required: true, max: 500 },
      { name: "subtitle", type: "text", max: 500 },
      // Título na língua original (ex.: "Cien años de soledad"), quando o
      // título exibido é o da edição em português.
      { name: "originalTitle", type: "text", max: 500 },
      { name: "slug", type: "text", required: true, max: 520 },
      { name: "authors", type: "relation", collectionId: authors.id, maxSelect: 20 },
      { name: "series", type: "relation", collectionId: series.id, maxSelect: 1 },
      { name: "seriesPosition", type: "number", min: 0 },
      { name: "kind", type: "select", values: ["fiction", "nonfiction"], maxSelect: 1 },
      { name: "genres", type: "json", maxSize: 4000 },
      { name: "description", type: "text", max: 20000 },
      { name: "firstYear", type: "number", onlyInt: true },
      { name: "olKey", type: "text", max: 40 },
      { name: "hcId", type: "text", max: 40 },
      // Texto normalizado (título + autores, sem acento) que alimenta a busca FTS.
      { name: "searchText", type: "text", max: 3000, hidden: true },
      ...stamps,
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_works_slug ON works (slug)",
      "CREATE INDEX idx_works_ol ON works (olKey)",
      "CREATE INDEX idx_works_series ON works (series)",
    ],
  })
  app.save(works)

  // --- editions --------------------------------------------------------------
  const editions = new Collection({
    type: "base",
    name: "editions",
    listRule: AUTH, viewRule: AUTH, createRule: CURATOR, updateRule: CURATOR, deleteRule: null,
    fields: [
      { name: "work", type: "relation", collectionId: works.id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: "title", type: "text", max: 500 },
      { name: "isbn13", type: "text", max: 13 },
      { name: "isbn10", type: "text", max: 10 },
      { name: "publisher", type: "text", max: 300 },
      { name: "year", type: "number", onlyInt: true },
      { name: "pages", type: "number", onlyInt: true, min: 0 },
      { name: "lang", type: "text", max: 8 },
      { name: "format", type: "select", values: ["physical", "ebook", "audiobook"], maxSelect: 1 },
      { name: "cover", type: "file", maxSelect: 1, maxSize: 5242880,
        mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"],
        thumbs: ["160x240f", "320x480f"] },
      // Capa remota (Open Library por ID de capa). Vira arquivo próprio quando
      // alguém coloca o livro na estante.
      { name: "coverUrl", type: "text", max: 600 },
      { name: "source", type: "select", values: ["openlibrary", "google", "hardcover", "manual", "legacy"], maxSelect: 1 },
      { name: "gbId", type: "text", max: 40 },
      { name: "olKey", type: "text", max: 40 },
      { name: "brazilian", type: "bool" },
      ...stamps,
    ],
    indexes: [
      "CREATE INDEX idx_editions_work ON editions (work)",
      "CREATE INDEX idx_editions_isbn13 ON editions (isbn13)",
      "CREATE INDEX idx_editions_gb ON editions (gbId)",
      "CREATE INDEX idx_editions_ol ON editions (olKey)",
    ],
  })
  app.save(editions)

  // --- shelf (estante pessoal) ----------------------------------------------
  const shelf = new Collection({
    type: "base",
    name: "shelf",
    listRule: OWNER, viewRule: OWNER,
    createRule: "@request.auth.id != '' && @request.body.user = @request.auth.id",
    updateRule: OWNER + " && (@request.body.user:isset = false || @request.body.user = @request.auth.id)",
    deleteRule: OWNER,
    fields: [
      { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: "work", type: "relation", collectionId: works.id, maxSelect: 1, required: true },
      { name: "edition", type: "relation", collectionId: editions.id, maxSelect: 1 },
      { name: "status", type: "select", values: ["want", "reading", "read", "dnf", "wishlist"], maxSelect: 1, required: true },
      { name: "owned", type: "bool" },
      { name: "startedAt", type: "date" },
      { name: "finishedAt", type: "date" },
      { name: "finishedYear", type: "number", onlyInt: true },
      { name: "currentPage", type: "number", onlyInt: true, min: 0 },
      { name: "rating", type: "number", min: 0, max: 5 },
      { name: "notes", type: "text", max: 20000 },
      { name: "tags", type: "json", maxSize: 2000 },
      { name: "targetYear", type: "number", onlyInt: true },
      { name: "recommended", type: "bool" },
      { name: "price", type: "number", min: 0 },
      { name: "rereads", type: "number", onlyInt: true, min: 0 },
      ...stamps,
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_shelf_user_work ON shelf (user, work)",
      "CREATE INDEX idx_shelf_user_status ON shelf (user, status)",
    ],
  })
  app.save(shelf)

  const personal = (name, fields, extraIdx) => new Collection({
    type: "base",
    name,
    listRule: OWNER, viewRule: OWNER,
    createRule: "@request.auth.id != '' && @request.body.user = @request.auth.id",
    updateRule: OWNER + " && (@request.body.user:isset = false || @request.body.user = @request.auth.id)",
    deleteRule: OWNER,
    fields: [
      { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
      ...fields,
      ...stamps,
    ],
    indexes: extraIdx,
  })

  app.save(personal("journal", [
    { name: "shelf", type: "relation", collectionId: shelf.id, maxSelect: 1, required: true, cascadeDelete: true },
    { name: "date", type: "date", required: true },
    { name: "page", type: "number", onlyInt: true, min: 0 },
    { name: "text", type: "text", max: 20000 },
  ], ["CREATE INDEX idx_journal_user_date ON journal (user, date)"]))

  app.save(personal("quotes", [
    { name: "shelf", type: "relation", collectionId: shelf.id, maxSelect: 1, required: true, cascadeDelete: true },
    { name: "text", type: "text", required: true, max: 5000 },
    { name: "page", type: "text", max: 20 },
    { name: "isPublic", type: "bool" },
  ], ["CREATE INDEX idx_quotes_user ON quotes (user)"]))

  app.save(personal("goals", [
    { name: "year", type: "number", onlyInt: true, required: true },
    { name: "target", type: "number", onlyInt: true, min: 0 },
  ], ["CREATE UNIQUE INDEX idx_goals_user_year ON goals (user, year)"]))

  // --- cache de consultas ao Google Books (economiza a cota diária) ---------
  app.save(new Collection({
    type: "base",
    name: "gb_cache",
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: "key", type: "text", required: true, max: 600 },
      { name: "data", type: "json", maxSize: 2000000 },
      ...stamps,
    ],
    indexes: ["CREATE UNIQUE INDEX idx_gb_cache_key ON gb_cache (key)"],
  }))

  // --- busca de texto completo (FTS5) sobre obras ---------------------------
  // Mantida por gatilhos SQL, então funciona também para o importador que
  // escreve direto no banco.
  app.db().newQuery(`
    CREATE VIRTUAL TABLE IF NOT EXISTS works_fts USING fts5(
      work_id UNINDEXED, body, tokenize = 'unicode61 remove_diacritics 2'
    )`).execute()
  app.db().newQuery(`
    CREATE TRIGGER IF NOT EXISTS works_fts_ai AFTER INSERT ON works BEGIN
      INSERT INTO works_fts (work_id, body) VALUES (new.id, new.searchText);
    END`).execute()
  app.db().newQuery(`
    CREATE TRIGGER IF NOT EXISTS works_fts_au AFTER UPDATE OF searchText ON works BEGIN
      DELETE FROM works_fts WHERE work_id = old.id;
      INSERT INTO works_fts (work_id, body) VALUES (new.id, new.searchText);
    END`).execute()
  app.db().newQuery(`
    CREATE TRIGGER IF NOT EXISTS works_fts_ad AFTER DELETE ON works BEGIN
      DELETE FROM works_fts WHERE work_id = old.id;
    END`).execute()

  // --- configurações gerais -------------------------------------------------
  const settings = app.settings()
  settings.meta.appName = "Octobooks"
  settings.batch.enabled = true
  settings.batch.maxRequests = 200
  app.save(settings)
}, (app) => {
  for (const name of ["gb_cache", "goals", "quotes", "journal", "shelf", "editions", "works", "series", "authors"]) {
    try { app.delete(app.findCollectionByNameOrId(name)) } catch (_) {}
  }
  app.db().newQuery("DROP TABLE IF EXISTS works_fts").execute()
})
