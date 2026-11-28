import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { NotebookPen, Check } from 'lucide-react'
import Cover from '../components/Cover'
import { ShelfPlanks } from '../components/Shelf'
import { Button, Empty, Section, Sheet, Spinner, fmtDate, useToast } from '../components/ui'
import { authorsOf, editionCover, me, pagesOf, type ShelfEntry } from '../lib/pb'
import { statusPatch, useAddJournal, useJournal, useShelf, useUpdateEntry } from '../lib/data'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

export default function Home() {
  const shelf = useShelf()
  const journal = useJournal()
  const user = me()
  const year = new Date().getFullYear()
  const [noteFor, setNoteFor] = useState<ShelfEntry | null>(null)

  const reading = useMemo(() => (shelf.data || []).filter((e) => e.status === 'reading'), [shelf.data])
  const planned = useMemo(() => (shelf.data || []).filter((e) => e.status === 'want' && e.targetYear === year), [shelf.data, year])
  const byId = useMemo(() => new Map((shelf.data || []).map((e) => [e.id, e])), [shelf.data])

  if (shelf.isLoading) return <div className="grid place-items-center py-24"><Spinner /></div>

  const first = (user?.name || '').split(' ')[0]
  return (
    <>
      <h1 className="mb-8 font-serif text-3xl leading-tight font-semibold tracking-[-0.01em] md:text-4xl">
        {greeting()}{first ? `, ${first}` : ''}.
        {reading.length > 0 && <span className="mt-1 block text-lg font-normal text-muted md:text-xl">Onde você parou?</span>}
      </h1>

      {!shelf.data?.length ? (
        <Empty action={<Link to="/buscar"><Button>Buscar um livro</Button></Link>}>
          Sua estante está vazia. Comece pelo livro que está lendo agora.
        </Empty>
      ) : (
        <>
          <Section title="Lendo agora">
            {reading.length ? (
              <div className="-mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-2 scrollbar-none md:mx-0 md:grid md:grid-cols-2 md:px-0">
                {reading.map((e) => <ReadingCard key={e.id} entry={e} onNote={() => setNoteFor(e)} />)}
              </div>
            ) : (
              <Empty action={<Link to="/estante?estado=want"><Button variant="outline">Escolher da pilha</Button></Link>}>
                Nenhum livro em leitura. Que tal começar um da sua pilha?
              </Empty>
            )}
          </Section>

          {planned.length > 0 && (
            <Section title={`Na sua lista de ${year}`} aside={<Link to="/ano" className="text-sm text-accent">Ver o ano</Link>}>
              <ShelfPlanks entries={planned} size="sm" />
            </Section>
          )}

          <Section title="Do seu diário">
            {journal.data?.length ? (
              <ul className="flex flex-col gap-5">
                {journal.data.slice(0, 6).map((j) => {
                  const e = byId.get(j.shelf)
                  return (
                    <li key={j.id} className="border-l-2 border-sepia/40 pl-4">
                      <p className="mb-1 text-sm text-muted">
                        <Link to={`/livro/${e?.expand?.work?.slug}`} className="font-medium text-ink hover:text-accent">{e?.expand?.work?.title}</Link>
                        {' — '}{fmtDate(j.date, { day: 'numeric', month: 'long' })}{j.page ? `, página ${j.page}` : ''}
                      </p>
                      <p className="ink max-w-prose text-[17px] leading-relaxed whitespace-pre-line">{j.text}</p>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="text-muted">O que você anotar sobre suas leituras aparece aqui.</p>
            )}
          </Section>
        </>
      )}

      <NoteSheet entry={noteFor} onClose={() => setNoteFor(null)} />
    </>
  )
}

function ReadingCard({ entry, onNote }: { entry: ShelfEntry; onNote: () => void }) {
  const w = entry.expand?.work
  const pages = pagesOf(entry)
  const update = useUpdateEntry()
  const toast = useToast()
  const [page, setPage] = useState(String(entry.currentPage || ''))
  const pct = pages ? Math.min(100, Math.round(((Number(page) || 0) / pages) * 100)) : 0

  function savePage() {
    const n = Math.max(0, Math.min(pages || 99999, Number(page) || 0))
    if (n !== entry.currentPage) update.mutate({ id: entry.id, patch: { currentPage: n } })
  }

  return (
    <article className="flex w-[90%] max-w-sm shrink-0 snap-start gap-4 rounded-2xl bg-surface p-4 md:w-auto">
      <Link to={`/livro/${w?.slug}`} className="w-20 shrink-0 sm:w-24 md:w-28">
        <Cover src={editionCover(entry.expand?.edition)} title={w?.title || ''} author={authorsOf(w)} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <Link to={`/livro/${w?.slug}`} className="font-serif text-lg leading-snug font-semibold hover:text-accent line-clamp-2">{w?.title}</Link>
        <p className="mb-3 truncate text-sm text-muted">{authorsOf(w)}</p>
        <label className="flex items-center gap-2 text-sm text-muted">
          Página
          <input
            inputMode="numeric"
            value={page}
            onChange={(e) => setPage(e.target.value.replace(/\D/g, ''))}
            onBlur={savePage}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
            className="w-16 rounded-lg border border-line bg-bg px-2 py-1 text-center text-ink tabular-nums outline-none focus:border-accent"
            aria-label="Página atual"
          />
          {pages ? <span>de {pages}</span> : null}
        </label>
        {pages > 0 && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-accent-fill transition-[width]" style={{ width: `${pct}%` }} />
          </div>
        )}
        <div className="mt-auto -ml-2 flex flex-wrap gap-0.5 pt-3 text-sm">
          <Button variant="quiet" className="px-2.5" onClick={onNote}><NotebookPen size={16} /> Anotar</Button>
          <Button variant="quiet" className="px-2.5" onClick={() => {
            update.mutate({ id: entry.id, patch: { ...statusPatch(entry, 'read'), currentPage: pages || entry.currentPage } })
            toast({ text: `“${w?.title}” foi para Lidos.`, to: `/livro/${w?.slug}`, action: 'Ver' })
          }}><Check size={16} /> Terminei</Button>
        </div>
      </div>
    </article>
  )
}

export function NoteSheet({ entry, onClose }: { entry: ShelfEntry | null; onClose: () => void }) {
  const add = useAddJournal()
  const toast = useToast()
  const [text, setText] = useState('')
  const [page, setPage] = useState('')
  const w = entry?.expand?.work

  async function save() {
    if (!entry || !text.trim()) return
    await add.mutateAsync({ shelf: entry.id, text: text.trim(), page: Number(page) || entry.currentPage || undefined })
    setText(''); setPage('')
    onClose()
    toast({ text: 'Anotação guardada no diário.' })
  }

  return (
    <Sheet open={!!entry} onClose={onClose} title={w ? `Diário — ${w.title}` : 'Diário'}>
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder="O que ficou desta leitura hoje?"
        className="ink w-full resize-y rounded-xl border border-line bg-bg p-4 text-[17px] leading-relaxed outline-none focus:border-accent"
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-muted">Página
          <input inputMode="numeric" value={page} placeholder={String(entry?.currentPage || '')}
            onChange={(e) => setPage(e.target.value.replace(/\D/g, ''))}
            className="w-20 rounded-lg border border-line bg-bg px-2 py-1.5 text-center text-ink outline-none focus:border-accent" />
        </label>
        <Button onClick={save} disabled={!text.trim() || add.isPending}>Guardar no diário</Button>
      </div>
    </Sheet>
  )
}
