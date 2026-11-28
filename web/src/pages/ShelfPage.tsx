import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { LayoutGrid, List, Search, X } from 'lucide-react'
import { ShelfList, ShelfPlanks } from '../components/Shelf'
import { Button, Empty, PageTitle, Section, Spinner } from '../components/ui'
import { useShelf } from '../lib/data'
import { STATUS, STATUS_ORDER } from '../lib/status'
import { authorsOf, type ShelfEntry, type Status } from '../lib/pb'

type Sort = 'recent' | 'title' | 'author' | 'series'
const SORTS: { id: Sort; label: string }[] = [
  { id: 'recent', label: 'Mexidos por último' },
  { id: 'title', label: 'Título' },
  { id: 'author', label: 'Autor' },
  { id: 'series', label: 'Série' },
]

function strip(s: string) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() }

function sortEntries(list: ShelfEntry[], sort: Sort) {
  const t = (e: ShelfEntry) => e.expand?.work?.title || ''
  const a = (e: ShelfEntry) => (e.expand?.work?.expand?.authors?.[0]?.name || '').split(' ').pop() || ''
  const s = (e: ShelfEntry) => e.expand?.work?.expand?.series?.name || '~'
  const out = [...list]
  if (sort === 'title') out.sort((x, y) => t(x).localeCompare(t(y), 'pt-BR'))
  if (sort === 'author') out.sort((x, y) => a(x).localeCompare(a(y), 'pt-BR') || t(x).localeCompare(t(y), 'pt-BR'))
  if (sort === 'series') out.sort((x, y) => s(x).localeCompare(s(y), 'pt-BR') || (x.expand?.work?.seriesPosition || 0) - (y.expand?.work?.seriesPosition || 0))
  return out
}

export default function ShelfPage() {
  const shelf = useShelf()
  const [params, setParams] = useSearchParams()
  const status = (params.get('estado') as Status | null) || null
  const tag = params.get('marcador')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('recent')
  const [view, setView] = useState<'shelf' | 'list'>(() => (localStorage.getItem('octo-view') as 'shelf' | 'list') || 'shelf')

  const all = shelf.data || []
  const tags = useMemo(() => [...new Set(all.flatMap((e) => e.tags || []))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [all])
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const e of all) c[e.status] = (c[e.status] || 0) + 1
    return c
  }, [all])

  const filtered = useMemo(() => {
    const nq = strip(q.trim())
    return sortEntries(all.filter((e) =>
      (!tag || (e.tags || []).includes(tag)) &&
      (!nq || strip(`${e.expand?.work?.title} ${e.expand?.work?.originalTitle} ${authorsOf(e.expand?.work)} ${e.expand?.work?.expand?.series?.name || ''}`).includes(nq)),
    ), sort)
  }, [all, q, tag, sort])

  const setParam = (k: string, v: string | null) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v); else p.delete(k)
    setParams(p, { replace: true })
  }
  const toggleView = (v: 'shelf' | 'list') => { setView(v); localStorage.setItem('octo-view', v) }
  const Books = ({ list }: { list: ShelfEntry[] }) => view === 'shelf' ? <ShelfPlanks entries={list} /> : <ShelfList entries={list} />

  if (shelf.isLoading) return <div className="grid place-items-center py-24"><Spinner /></div>

  return (
    <>
      <PageTitle aside={
        <div className="flex rounded-full bg-surface-2 p-1" role="group" aria-label="Modo de exibição">
          <button aria-pressed={view === 'shelf'} onClick={() => toggleView('shelf')} aria-label="Estante" className={`rounded-full p-2 ${view === 'shelf' ? 'bg-surface text-accent shadow-sm' : 'text-muted'}`}><LayoutGrid size={18} /></button>
          <button aria-pressed={view === 'list'} onClick={() => toggleView('list')} aria-label="Lista" className={`rounded-full p-2 ${view === 'list' ? 'bg-surface text-accent shadow-sm' : 'text-muted'}`}><List size={18} /></button>
        </div>
      }>Estante</PageTitle>

      {/* Estados */}
      <div className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 scrollbar-none md:mx-0 md:flex-wrap md:px-0" role="tablist" aria-label="Estado de leitura">
        <Chip active={!status} onClick={() => setParam('estado', null)}>Tudo</Chip>
        {STATUS_ORDER.map((s) => (
          <Chip key={s} active={status === s} onClick={() => setParam('estado', status === s ? null : s)}>
            {STATUS[s].plural}{counts[s] ? <span className="ml-1.5 opacity-60 tabular-nums">{counts[s]}</span> : null}
          </Chip>
        ))}
      </div>

      {/* Busca dentro da estante, marcador e ordem */}
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <label className="relative min-w-[200px] flex-1">
          <Search size={17} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar na sua estante"
            className="w-full rounded-full border border-line bg-surface py-2.5 pr-4 pl-10 text-sm outline-none focus:border-accent" />
        </label>
        {tags.length > 0 && (
          <select value={tag || ''} onChange={(e) => setParam('marcador', e.target.value || null)} aria-label="Marcador"
            className="rounded-full border border-line bg-surface px-4 py-2.5 text-sm outline-none focus:border-accent">
            <option value="">Todos os marcadores</option>
            {tags.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        )}
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Ordenar por"
          className="rounded-full border border-line bg-surface px-4 py-2.5 text-sm outline-none focus:border-accent">
          {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        {tag && (
          <button onClick={() => setParam('marcador', null)} className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-3 py-1.5 text-sm text-accent">
            {tag} <X size={14} aria-label="Remover marcador" />
          </button>
        )}
      </div>

      {!all.length ? (
        <Empty action={<Link to="/buscar"><Button>Buscar um livro</Button></Link>}>Nada na estante ainda.</Empty>
      ) : status ? (
        filtered.filter((e) => e.status === status).length
          ? <Books list={filtered.filter((e) => e.status === status)} />
          : <Empty>Nenhum livro em “{STATUS[status].plural}”{q || tag ? ' com esse filtro' : ''}.</Empty>
      ) : (
        STATUS_ORDER.map((s) => {
          const list = filtered.filter((e) => e.status === s)
          if (!list.length) return null
          const LIMIT = view === 'shelf' ? 18 : 30
          return (
            <Section key={s} title={STATUS[s].plural}
              aside={list.length > LIMIT ? <button onClick={() => setParam('estado', s)} className="text-sm text-accent">Ver os {list.length}</button> : null}>
              <Books list={list.slice(0, LIMIT)} />
            </Section>
          )
        })
      )}
    </>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button role="tab" aria-selected={active} onClick={onClick}
      className={`shrink-0 rounded-full px-4 py-2 text-sm whitespace-nowrap transition ${active ? 'bg-ink text-bg' : 'bg-surface text-ink hover:bg-surface-2'}`}>
      {children}
    </button>
  )
}
