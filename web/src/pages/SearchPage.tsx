import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Search, ChevronDown, ChevronUp, X } from 'lucide-react'
import Cover from '../components/Cover'
import StatusMenu from '../components/StatusMenu'
import { Button, Empty, Section, Sheet, Spinner, useToast } from '../components/ui'
import { pb, type RemoteGroup, type Status, type WorkInfo } from '../lib/pb'
import { statusPatch, useAddToShelf, useSearch, useShelf, useUpdateEntry } from '../lib/data'
import { STATUS } from '../lib/status'
import { useQueryClient } from '@tanstack/react-query'

function useDebounced<T>(v: T, ms: number) {
  const [d, setD] = useState(v)
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t) }, [v, ms])
  return d
}

function editionLine(e: { publisher?: string; year?: number | null; pages?: number | null }) {
  return [e.publisher, e.year, e.pages ? `${e.pages} páginas` : ''].filter(Boolean).join(', ')
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || '')
  const dq = useDebounced(q.trim(), 400)
  const [forceRemote, setForceRemote] = useState(false)
  const [manual, setManual] = useState(false)
  useEffect(() => { setForceRemote(false); setParams(dq ? { q: dq } : {}, { replace: true }) }, [dq, setParams])

  const res = useSearch(dq, forceRemote ? '1' : 'auto')
  const shelf = useShelf()
  const byWork = useMemo(() => new Map((shelf.data || []).map((e) => [e.work, e])), [shelf.data])
  const data = res.data

  return (
    <>
      <h1 className="sr-only">Buscar</h1>
      <label className="relative mb-8 block">
        <Search size={22} className="absolute top-1/2 left-5 -translate-y-1/2 text-muted" />
        <input
          autoFocus
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Título, autor ou ISBN"
          aria-label="Buscar livros"
          className="w-full rounded-2xl border border-line bg-surface py-4 pr-14 pl-14 font-serif [&::-webkit-search-cancel-button]:appearance-none text-xl outline-none placeholder:font-sans placeholder:text-base placeholder:text-muted focus:border-accent md:text-2xl"
        />
        {q && (
          <button type="button" onClick={() => setQ('')} aria-label="Limpar busca" className="absolute top-1/2 right-4 -translate-y-1/2 rounded-full p-1.5 text-muted hover:bg-surface-2 hover:text-ink">
            <X size={20} />
          </button>
        )}
      </label>

      {dq.length < 2 ? (
        <p className="max-w-prose text-muted">
          Procure primeiro no catálogo do Octobooks. Se o livro não estiver lá, a busca continua no Google Books,
          mostrando primeiro as edições brasileiras e as mais recentes.
        </p>
      ) : res.isLoading ? (
        <div className="grid place-items-center py-16"><Spinner /></div>
      ) : data ? (
        <div className={res.isFetching ? 'opacity-60 transition-opacity' : ''}>
          {data.local.length > 0 && (
            <Section title="No catálogo">
              <ul className="divide-y divide-line">
                {data.local.map((w) => <LocalRow key={w.id} work={w} entryStatus={byWork.get(w.id)?.status} entryId={byWork.get(w.id)?.id} />)}
              </ul>
            </Section>
          )}

          {data.remote.length > 0 && (
            <Section title="Encontrados no Google Books">
              <ul className="divide-y divide-line">
                {data.remote.map((g, i) => <RemoteRow key={g.title + i} group={g} />)}
              </ul>
            </Section>
          )}

          {data.remoteError && <p role="alert" className="mb-6 text-sm text-danger">{data.remoteError}</p>}

          {!data.local.length && !data.remote.length && !data.remoteError && (
            <Empty>Nada encontrado para “{dq}”. Confira a grafia, tente só o sobrenome do autor ou o ISBN.</Empty>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6 text-sm text-muted">
            {!data.searchedRemote && (
              <Button variant="outline" onClick={() => setForceRemote(true)}>Procurar também no Google Books</Button>
            )}
            <span>Não achou?</span>
            <button onClick={() => setManual(true)} className="font-medium text-accent hover:underline">Cadastrar à mão</button>
          </div>
        </div>
      ) : null}

      <ManualSheet open={manual} onClose={() => setManual(false)} initialTitle={dq} />
    </>
  )
}

function LocalRow({ work, entryStatus, entryId }: { work: WorkInfo; entryStatus?: Status; entryId?: string }) {
  const add = useAddToShelf()
  const update = useUpdateEntry()
  const shelf = useShelf()
  const toast = useToast()
  const ed = work.edition
  async function pick(s: Status) {
    if (entryId) {
      const cur = shelf.data?.find((e) => e.id === entryId)
      if (cur) update.mutate({ id: entryId, patch: statusPatch(cur, s) })
    } else {
      await add.mutateAsync({ workId: work.id, editionId: ed?.id, status: s })
    }
    toast({ text: `Em ${STATUS[s].label}: ${work.title}`, to: `/livro/${work.slug}`, action: 'Abrir' })
  }
  return (
    <li className="flex items-start gap-4 py-4">
      <Link to={`/livro/${work.slug}`} className="w-16 shrink-0 md:w-20"><Cover src={ed?.cover} title={work.title} author={work.authors.join(', ')} /></Link>
      <div className="min-w-0 flex-1">
        <Link to={`/livro/${work.slug}`} className="font-serif text-lg leading-snug font-semibold hover:text-accent">{work.title}</Link>
        <p className="text-sm text-muted">{work.authors.join(', ')}</p>
        {work.series && <p className="text-sm text-muted">{work.series.name}{work.series.position ? `, livro ${work.series.position}` : ''}</p>}
        {ed && (
          <p className="mt-1 text-sm text-muted">
            {editionLine(ed)}
            {ed.brazilian && <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">edição brasileira</span>}
          </p>
        )}
        {work.originalTitle && <p className="mt-0.5 text-xs text-muted italic">Título original: {work.originalTitle}</p>}
      </div>
      <div className="shrink-0"><StatusMenu value={entryStatus} onPick={pick} busy={add.isPending} compact /></div>
    </li>
  )
}

function RemoteRow({ group }: { group: RemoteGroup }) {
  const [idx, setIdx] = useState(0)
  const [more, setMore] = useState(false)
  const add = useAddToShelf()
  const toast = useToast()
  const ed = group.editions[idx]

  async function pick(s: Status) {
    try {
      const r = await add.mutateAsync({ gbId: ed.gbId, status: s })
      toast({ text: `Em ${STATUS[s].label}: ${group.title}`, to: `/livro/${r.slug}`, action: 'Abrir' })
    } catch (e) {
      toast({ text: (e as Error).message || 'Não foi possível adicionar.' })
    }
  }

  return (
    <li className="py-4">
      <div className="flex items-start gap-4">
        <div className="w-16 shrink-0 md:w-20"><Cover src={ed.cover} title={ed.title} author={ed.authors.join(', ')} /></div>
        <div className="min-w-0 flex-1">
          <p className="font-serif text-lg leading-snug font-semibold">{ed.title}{ed.subtitle ? <span className="font-normal text-muted">: {ed.subtitle}</span> : null}</p>
          <p className="text-sm text-muted">{group.authors.join(', ')}</p>
          <p className="mt-1 text-sm text-muted">
            {editionLine(ed)}
            {ed.brazilian && <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">edição brasileira</span>}
          </p>
          {group.editions.length > 1 && (
            <button onClick={() => setMore((m) => !m)} aria-expanded={more} className="mt-2 inline-flex items-center gap-1 text-sm text-accent">
              {more ? <ChevronUp size={15} /> : <ChevronDown size={15} />} {group.editions.length === 2 ? '1 outra edição' : `${group.editions.length - 1} outras edições`}
            </button>
          )}
        </div>
        <div className="shrink-0"><StatusMenu onPick={pick} busy={add.isPending} compact /></div>
      </div>
      {more && (
        <fieldset className="mt-3 ml-20 flex flex-col gap-1 md:ml-24">
          <legend className="sr-only">Escolha a edição</legend>
          {group.editions.map((e, i) => (
            <label key={e.gbId} className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm ${i === idx ? 'bg-accent-soft' : 'hover:bg-surface-2'}`}>
              <input type="radio" name={`ed-${group.title}`} checked={i === idx} onChange={() => setIdx(i)} className="accent-[var(--accent-fill)]" />
              <span className="flex-1">{editionLine(e) || 'Sem dados da edição'}{e.lang && !e.brazilian ? ` (${e.lang})` : ''}</span>
              {e.brazilian && <span className="text-xs text-accent">BR</span>}
            </label>
          ))}
        </fieldset>
      )}
    </li>
  )
}

function ManualSheet({ open, onClose, initialTitle }: { open: boolean; onClose: () => void; initialTitle: string }) {
  const nav = useNavigate()
  const qc = useQueryClient()
  const [f, setF] = useState({ title: '', authors: '', publisher: '', year: '', pages: '', isbn: '', series: '', seriesPosition: '', kind: 'fiction', coverUrl: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) setF((x) => ({ ...x, title: x.title || initialTitle })) }, [open, initialTitle])
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const input = 'w-full rounded-xl border border-line bg-bg px-3 py-2.5 outline-none focus:border-accent'

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErr('')
    try {
      const r = await pb.send<{ slug: string; workId: string; editionId: string }>('/api/octo/works/manual', { method: 'POST', body: f })
      await pb.send('/api/octo/shelf/add', { method: 'POST', body: { editionId: r.editionId, status: 'want' } })
      qc.invalidateQueries({ queryKey: ['shelf'] })
      onClose()
      nav(`/livro/${r.slug}`)
    } catch (x) {
      setErr((x as Error).message)
    } finally { setBusy(false) }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Cadastrar livro">
      <form onSubmit={save} className="grid grid-cols-2 gap-3 text-sm">
        <label className="col-span-2 flex flex-col gap-1">Título<input className={input} value={f.title} onChange={set('title')} required /></label>
        <label className="col-span-2 flex flex-col gap-1">Autor ou autores (separe com vírgula)<input className={input} value={f.authors} onChange={set('authors')} required /></label>
        <label className="flex flex-col gap-1">Editora<input className={input} value={f.publisher} onChange={set('publisher')} /></label>
        <label className="flex flex-col gap-1">Ano<input className={input} inputMode="numeric" value={f.year} onChange={set('year')} /></label>
        <label className="flex flex-col gap-1">Páginas<input className={input} inputMode="numeric" value={f.pages} onChange={set('pages')} /></label>
        <label className="flex flex-col gap-1">ISBN<input className={input} value={f.isbn} onChange={set('isbn')} /></label>
        <label className="flex flex-col gap-1">Série<input className={input} value={f.series} onChange={set('series')} /></label>
        <label className="flex flex-col gap-1">Número na série<input className={input} inputMode="decimal" value={f.seriesPosition} onChange={set('seriesPosition')} /></label>
        <label className="flex flex-col gap-1">Tipo
          <select className={input} value={f.kind} onChange={set('kind')}><option value="fiction">Ficção</option><option value="nonfiction">Não ficção</option></select>
        </label>
        <label className="flex flex-col gap-1">Link da capa<input className={input} type="url" value={f.coverUrl} onChange={set('coverUrl')} placeholder="https://…" /></label>
        {err && <p role="alert" className="col-span-2 text-danger">{err}</p>}
        <div className="col-span-2 mt-2 flex justify-end"><Button type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Cadastrar e pôr em Quero ler'}</Button></div>
      </form>
    </Sheet>
  )
}
