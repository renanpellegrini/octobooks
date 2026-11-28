import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Share2, Trash2, Globe, Lock, NotebookPen, Quote as QuoteIcon, X } from 'lucide-react'
import Cover from '../components/Cover'
import StatusMenu from '../components/StatusMenu'
import { Button, Empty, Spinner, Stars, fmtDate, useToast } from '../components/ui'
import { NoteSheet } from './Home'
import { STATUS, STATUS_ORDER } from '../lib/status'
import { type ShelfEntry, type Status, type WorkInfo } from '../lib/pb'
import {
  statusPatch, useAddToShelf, useDeleteJournal, useDeleteQuote, useJournal, useQuotes,
  useRemoveEntry, useSaveQuote, useShelfEntryByWork, useUpdateEntry, useWork,
} from '../lib/data'
import { shareStory } from '../lib/story'

export default function BookPage() {
  const { slug } = useParams()
  const nav = useNavigate()
  const work = useWork(slug)
  const { data: entry } = useShelfEntryByWork(work.data?.id)
  const add = useAddToShelf()
  const update = useUpdateEntry()
  const toast = useToast()

  if (work.isLoading) return <div className="grid place-items-center py-24"><Spinner /></div>
  if (!work.data) return <Empty action={<Link to="/buscar"><Button>Buscar</Button></Link>}>Não encontramos esse livro no catálogo.</Empty>
  const w = work.data
  const myEdition = entry?.expand?.edition
  const shownEdition = (myEdition && w.editions?.find((e) => e.id === myEdition.id)) || w.edition

  async function pick(s: Status) {
    if (entry) update.mutate({ id: entry.id, patch: statusPatch(entry, s) })
    else await add.mutateAsync({ workId: w.id, editionId: w.edition?.id, status: s })
    toast({ text: `Agora em ${STATUS[s].label}.` })
  }

  return (
    <article>
      <button onClick={() => (history.length > 1 ? nav(-1) : nav('/estante'))} className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} /> Voltar
      </button>

      <div className="grid gap-8 md:grid-cols-[220px_1fr] md:gap-12">
        <div className="mx-auto w-44 md:mx-0 md:w-full">
          <Cover src={shownEdition?.cover} title={w.title} author={w.authors.join(', ')} />
          <div className="mt-5 flex flex-col items-center gap-3 md:items-stretch">
            {/* Fora da estante: botão de adicionar. Na estante, o estado muda em "Minha leitura". */}
            {!entry && <StatusMenu value={null} onPick={pick} busy={add.isPending} />}
            {entry?.status === 'read' && (
              <Button variant="outline" className="whitespace-nowrap" onClick={() => shareStory(w, shownEdition).catch(() => toast({ text: 'Não foi possível gerar a imagem.' }))}>
                <Share2 size={16} /> Compartilhar leitura
              </Button>
            )}
          </div>
        </div>

        <div className="min-w-0">
          <h1 className="font-serif text-3xl leading-[1.15] font-semibold tracking-[-0.015em] text-balance md:text-5xl">{w.title}</h1>
          {w.subtitle && <p className="mt-2 font-serif text-xl text-muted">{w.subtitle}</p>}
          <p className="mt-3 text-lg">
            {(w.authorSlugs || []).map((a, i) => (
              <span key={a.slug}>{i > 0 && ', '}<Link to={`/autor/${a.slug}`} className="text-accent hover:underline">{a.name}</Link></span>
            ))}
          </p>
          {w.series && (
            <p className="mt-1 text-muted">
              {w.series.position ? `Livro ${w.series.position}${w.series.total ? ` de ${w.series.total}` : ''} de ` : 'Série '}
              <a href="#serie" className="text-ink underline decoration-line underline-offset-4 hover:decoration-accent">{w.series.name}</a>
            </p>
          )}
          {w.originalTitle && <p className="mt-1 text-sm text-muted italic">Título original: {w.originalTitle}</p>}

          {shownEdition && (
            <p className="mt-4 text-sm text-muted">
              {[shownEdition.publisher, shownEdition.year, shownEdition.pages ? `${shownEdition.pages} páginas` : '', shownEdition.isbn13 ? `ISBN ${shownEdition.isbn13}` : ''].filter(Boolean).join(', ')}
            </p>
          )}
          {w.genres?.length > 0 && <p className="mt-1 text-sm text-muted">{w.genres.join(', ')}</p>}

          {w.description && <Description text={w.description} />}

          {entry && <MyReading entry={entry} work={w} />}
        </div>
      </div>

      {w.series?.works && w.series.works.length > 1 && (
        <section id="serie" className="mt-14 scroll-mt-20">
          <h2 className="mb-4 text-lg font-semibold">{w.series.name}</h2>
          <div className="-mx-5 flex gap-4 overflow-x-auto px-5 pb-2 scrollbar-none md:mx-0 md:px-0">
            {w.series.works.map((s) => (
              <Link key={s.id} to={`/livro/${s.slug}`} aria-current={s.id === w.id ? 'page' : undefined}
                className={`w-24 shrink-0 ${s.id === w.id ? 'opacity-100' : 'opacity-80 hover:opacity-100'}`}>
                <Cover src={s.cover} title={s.title} className={s.id === w.id ? 'ring-2 ring-accent ring-offset-2 ring-offset-bg' : ''} />
                <p className="mt-2 text-xs text-muted">{s.position ? `Livro ${s.position}` : ''}</p>
                <p className="text-sm leading-snug line-clamp-2">{s.title}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {w.editions && w.editions.length > 1 && <Editions work={w} entry={entry} />}
    </article>
  )
}

function Description({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const long = text.length > 420
  return (
    <div className="mt-6 max-w-prose">
      <p className={`font-serif text-[17px] leading-[1.7] whitespace-pre-line ${!open && long ? 'line-clamp-5' : ''}`}>{text}</p>
      {long && <button onClick={() => setOpen((o) => !o)} className="mt-2 text-sm font-medium text-accent">{open ? 'Mostrar menos' : 'Continuar lendo a sinopse'}</button>}
    </div>
  )
}

// ---------------------------------------------------------------- Minha leitura

function MyReading({ entry, work }: { entry: ShelfEntry; work: WorkInfo }) {
  const update = useUpdateEntry()
  const remove = useRemoveEntry()
  const nav = useNavigate()
  const toast = useToast()
  const pages = entry.expand?.edition?.pages || 0
  const [tab, setTab] = useState<'diario' | 'citacoes'>('diario')
  const save = (patch: Partial<ShelfEntry>) => update.mutate({ id: entry.id, patch })
  const year = new Date().getFullYear()

  const [page, setPage] = useState(String(entry.currentPage || ''))
  const [notes, setNotes] = useState(entry.notes || '')
  useEffect(() => { setPage(String(entry.currentPage || '')); setNotes(entry.notes || '') }, [entry.id]) // eslint-disable-line

  const field = 'rounded-lg border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent'
  return (
    <section className="mt-10 rounded-2xl bg-surface p-5 md:p-6" aria-labelledby="minha-leitura">
      <h2 id="minha-leitura" className="mb-4 text-lg font-semibold">Minha leitura</h2>

      <div className="-mx-1 mb-5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Estado">
        {STATUS_ORDER.map((s) => {
          const I = STATUS[s].icon
          const on = entry.status === s
          return (
            <button key={s} role="radio" aria-checked={on} onClick={() => !on && save(statusPatch(entry, s))}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition ${on ? 'bg-ink text-bg' : 'bg-surface-2 text-ink hover:bg-accent-soft'}`}>
              <I size={15} /> {STATUS[s].label}
            </button>
          )
        })}
      </div>

      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {entry.status === 'reading' && (
          <div className="sm:col-span-2">
            <label className="flex items-center gap-2 text-sm text-muted">Estou na página
              <input inputMode="numeric" value={page} onChange={(e) => setPage(e.target.value.replace(/\D/g, ''))}
                onBlur={() => Number(page) !== entry.currentPage && save({ currentPage: Number(page) || 0 })}
                className={`${field} w-20 text-center tabular-nums`} />
              {pages ? `de ${pages}` : ''}
            </label>
            {pages > 0 && (
              <div className="mt-2 h-1.5 max-w-md overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-accent-fill" style={{ width: `${Math.min(100, (Number(page) / pages) * 100)}%` }} />
              </div>
            )}
          </div>
        )}

        {(entry.status === 'reading' || entry.status === 'read' || entry.status === 'dnf') && (
          <label className="flex flex-col gap-1 text-sm text-muted">Comecei em
            <input type="date" className={field} value={(entry.startedAt || '').slice(0, 10)}
              onChange={(e) => save({ startedAt: e.target.value ? new Date(e.target.value + 'T12:00:00').toISOString() : '' })} />
          </label>
        )}
        {(entry.status === 'read' || entry.status === 'dnf') && (
          <label className="flex flex-col gap-1 text-sm text-muted">{entry.status === 'read' ? 'Terminei em' : 'Parei em'}
            <input type="date" className={field} value={(entry.finishedAt || '').slice(0, 10)}
              onChange={(e) => {
                const v = e.target.value
                save({ finishedAt: v ? new Date(v + 'T12:00:00').toISOString() : '', finishedYear: v ? Number(v.slice(0, 4)) : entry.finishedYear })
              }} />
          </label>
        )}

        {(entry.status === 'want' || entry.status === 'reading') && (
          <label className="flex flex-col gap-1 text-sm text-muted">Quero ler em
            <select className={field} value={entry.targetYear || ''} onChange={(e) => save({ targetYear: Number(e.target.value) || 0 })}>
              <option value="">Sem data</option>
              <option value={year}>{year}</option>
              <option value={year + 1}>{year + 1}</option>
            </select>
          </label>
        )}

        {(entry.status === 'read' || entry.status === 'dnf') && (
          <div className="flex flex-col gap-1 text-sm text-muted">
            <span>Sua nota (só você vê)</span>
            <Stars value={entry.rating || 0} onChange={(v) => save({ rating: v })} />
          </div>
        )}

        <div className="flex flex-col gap-2 text-sm sm:col-span-2">
          {entry.status !== 'wishlist' && (
            <Toggle checked={entry.owned} onChange={(v) => save({ owned: v })} label="Tenho este livro" />
          )}
          {entry.status === 'read' && (
            <Toggle checked={entry.recommended} onChange={(v) => save({ recommended: v })} label="Recomendar no meu perfil público" />
          )}
        </div>

        <Tags value={entry.tags || []} onChange={(tags) => save({ tags })} />

        <label className="flex flex-col gap-1 text-sm text-muted sm:col-span-2">Notas pessoais
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== entry.notes && save({ notes })}
            placeholder="Onde comprou, de quem ganhou, para quem emprestou…" className={`${field} resize-y text-[15px] text-ink`} />
        </label>
      </div>

      {/* Diário e citações */}
      <div className="mt-8 border-t border-line pt-6">
        <div className="mb-5 flex gap-6" role="tablist">
          {([['diario', 'Diário', NotebookPen], ['citacoes', 'Citações', QuoteIcon]] as const).map(([id, label, I]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 border-b-2 pb-2 text-sm font-medium ${tab === id ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
              <I size={16} /> {label}
            </button>
          ))}
        </div>
        {tab === 'diario' ? <Journal entry={entry} /> : <Quotes entry={entry} />}
      </div>

      <div className="mt-8 flex justify-end border-t border-line pt-4">
        <button
          onClick={async () => {
            if (!confirm(`Tirar “${work.title}” da sua estante? O diário e as citações deste livro também serão apagados.`)) return
            await remove.mutateAsync(entry.id)
            toast({ text: 'Livro removido da estante.' })
            nav('/estante')
          }}
          className="inline-flex items-center gap-1.5 text-sm text-danger hover:underline"
        ><Trash2 size={15} /> Tirar da estante</button>
      </div>
    </section>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-3">
      <span className="relative inline-flex">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-10 rounded-full bg-line transition peer-checked:bg-accent-fill peer-focus-visible:outline-2 peer-focus-visible:outline-accent" />
        <span className="absolute top-1 left-1 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
      </span>
      <span className="text-ink">{label}</span>
    </label>
  )
}

function Tags({ value, onChange }: { value: string[]; onChange: (t: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const addTag = () => {
    const t = draft.trim().toLowerCase()
    if (t && !value.includes(t)) onChange([...value, t])
    setDraft('')
  }
  return (
    <div className="flex flex-col gap-1 text-sm text-muted sm:col-span-2">
      <span id="tags-label">Marcadores</span>
      <div className="flex flex-wrap items-center gap-1.5" aria-labelledby="tags-label">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-1 pr-1.5 pl-3 text-accent">
            {t}<button onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remover ${t}`} className="rounded-full p-0.5 hover:bg-accent/15"><X size={13} /></button>
          </span>
        ))}
        <input value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={addTag}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag() } }}
          placeholder={value.length ? 'Mais um…' : 'emprestado, presente, favorito…'}
          className="min-w-[140px] flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-ink outline-none focus:border-line" />
      </div>
    </div>
  )
}

function Journal({ entry }: { entry: ShelfEntry }) {
  const j = useJournal(entry.id)
  const del = useDeleteJournal()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} className="mb-5"><NotebookPen size={16} /> Escrever no diário</Button>
      {j.data?.length ? (
        <ol className="flex flex-col gap-6">
          {j.data.map((x) => (
            <li key={x.id} className="group border-l-2 border-sepia/40 pl-4">
              <p className="mb-1 flex items-center gap-2 text-sm text-muted">
                {fmtDate(x.date, { day: 'numeric', month: 'long', year: 'numeric' })}{x.page ? `, página ${x.page}` : ''}
                <button onClick={() => confirm('Apagar esta anotação?') && del.mutate(x.id)} aria-label="Apagar anotação"
                  className="opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100"><Trash2 size={14} /></button>
              </p>
              <p className="ink max-w-prose text-[17px] leading-relaxed whitespace-pre-line">{x.text}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted">Anote impressões, trechos que te pegaram, onde você estava lendo.</p>
      )}
      <NoteSheet entry={open ? entry : null} onClose={() => setOpen(false)} />
    </>
  )
}

function Quotes({ entry }: { entry: ShelfEntry }) {
  const q = useQuotes(entry.id)
  const saveQ = useSaveQuote()
  const del = useDeleteQuote()
  const [text, setText] = useState('')
  const [page, setPage] = useState('')
  const sorted = useMemo(() => q.data || [], [q.data])
  return (
    <>
      <form
        onSubmit={async (e) => { e.preventDefault(); if (!text.trim()) return; await saveQ.mutateAsync({ shelf: entry.id, text: text.trim(), page }); setText(''); setPage('') }}
        className="mb-6 flex flex-col gap-2"
      >
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Copie aqui um trecho do livro"
          className="ink w-full resize-y rounded-xl border border-line bg-bg p-3 text-[16px] leading-relaxed outline-none focus:border-accent" />
        <div className="flex items-center justify-between gap-3">
          <input value={page} onChange={(e) => setPage(e.target.value)} placeholder="Página" aria-label="Página"
            className="w-24 rounded-lg border border-line bg-bg px-3 py-1.5 text-sm outline-none focus:border-accent" />
          <Button type="submit" disabled={!text.trim() || saveQ.isPending}>Guardar citação</Button>
        </div>
      </form>
      <ul className="flex flex-col gap-6">
        {sorted.map((x) => (
          <li key={x.id}>
            <blockquote className="ink max-w-prose border-l-2 border-sepia/40 pl-4 text-[17px] leading-relaxed italic">“{x.text}”</blockquote>
            <div className="mt-2 flex items-center gap-4 pl-4 text-sm text-muted">
              {x.page && <span>página {x.page}</span>}
              <button onClick={() => saveQ.mutate({ id: x.id, isPublic: !x.isPublic })} className="inline-flex items-center gap-1 hover:text-ink">
                {x.isPublic ? <><Globe size={14} /> No perfil público</> : <><Lock size={14} /> Só para mim</>}
              </button>
              <button onClick={() => confirm('Apagar esta citação?') && del.mutate(x.id)} className="inline-flex items-center gap-1 hover:text-danger"><Trash2 size={14} /> Apagar</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

// ---------------------------------------------------------------- edições

function Editions({ work, entry }: { work: WorkInfo; entry?: ShelfEntry }) {
  const update = useUpdateEntry()
  const [all, setAll] = useState(false)
  const list = all ? work.editions! : work.editions!.slice(0, 6)
  return (
    <section className="mt-14">
      <h2 className="mb-4 text-lg font-semibold">Edições</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((e) => {
          const mine = entry?.edition === e.id
          return (
            <li key={e.id} className={`flex gap-3 rounded-xl p-3 ${mine ? 'bg-accent-soft' : 'bg-surface'}`}>
              <div className="w-12 shrink-0"><Cover src={e.cover} title={e.title || work.title} /></div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium">{e.title || work.title}</p>
                <p className="text-muted">{[e.publisher, e.year].filter(Boolean).join(', ') || 'Sem editora'}</p>
                <p className="text-muted">{[e.pages ? `${e.pages} p.` : '', e.brazilian ? 'brasileira' : e.lang].filter(Boolean).join(', ')}</p>
                {entry && (mine
                  ? <p className="mt-1 font-medium text-accent">A sua edição</p>
                  : <button onClick={() => update.mutate({ id: entry.id, patch: { edition: e.id } })} className="mt-1 text-accent hover:underline">É esta que eu tenho</button>)}
              </div>
            </li>
          )
        })}
      </ul>
      {work.editions!.length > 6 && !all && <button onClick={() => setAll(true)} className="mt-3 text-sm text-accent">Ver as {work.editions!.length} edições</button>}
    </section>
  )
}
