import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, Share2 } from 'lucide-react'
import { ShelfPlanks } from '../components/Shelf'
import { Button, Empty, Section, Spinner, useToast } from '../components/ui'
import { useGoal, useJournal, useSaveGoal, useShelf } from '../lib/data'
import { authorsOf, editionCover, type ShelfEntry } from '../lib/pb'
import { shareYear } from '../lib/story'

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export default function YearPage() {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const shelf = useShelf()
  const toast = useToast()

  const read = useMemo(() => (shelf.data || [])
    .filter((e) => e.status === 'read' && (e.finishedYear === year || (e.finishedAt || '').startsWith(String(year))))
    .sort((a, b) => (a.finishedAt || '').localeCompare(b.finishedAt || '')), [shelf.data, year])
  const planned = useMemo(() => (shelf.data || []).filter((e) => (e.status === 'want' || e.status === 'reading') && e.targetYear === year), [shelf.data, year])

  if (shelf.isLoading) return <div className="grid place-items-center py-24"><Spinner /></div>

  return (
    <>
      <div className="mb-8 flex items-center gap-3">
        <h1 className="font-serif text-3xl font-semibold tracking-[-0.01em] md:text-4xl">Meu ano</h1>
        <div className="ml-auto flex items-center gap-1 rounded-full bg-surface p-1">
          <button onClick={() => setYear((y) => y - 1)} aria-label="Ano anterior" className="rounded-full p-2 text-muted hover:bg-surface-2"><ChevronLeft size={18} /></button>
          <span className="w-14 text-center font-semibold tabular-nums">{year}</span>
          <button onClick={() => setYear((y) => y + 1)} disabled={year >= now.getFullYear() + 1} aria-label="Próximo ano" className="rounded-full p-2 text-muted hover:bg-surface-2 disabled:opacity-30"><ChevronRight size={18} /></button>
        </div>
      </div>

      <GoalBlock year={year} readCount={read.length} plannedCount={planned.length} />

      <Section title={`Lidos em ${year}`} aside={read.length > 0 && (
        <Button variant="quiet" onClick={() => shareYear(year, read.map((e) => ({ title: e.expand?.work?.title || '', cover: editionCover(e.expand?.edition, '320x480f') }))).catch(() => toast({ text: 'Não foi possível gerar a imagem.' }))}>
          <Share2 size={16} /> Estante do ano
        </Button>
      )}>
        {read.length ? <ShelfPlanks entries={read} /> : <Empty>Nenhum livro terminado em {year} ainda.</Empty>}
      </Section>

      {planned.length > 0 && (
        <Section title={`Na lista de ${year}`}>
          <ShelfPlanks entries={planned} size="sm" />
        </Section>
      )}

      <Calendar year={year} entries={shelf.data || []} />
    </>
  )
}

function GoalBlock({ year, readCount, plannedCount }: { year: number; readCount: number; plannedCount: number }) {
  const goal = useGoal(year)
  const save = useSaveGoal()
  const [v, setV] = useState('')
  useEffect(() => { setV(goal.data?.target ? String(goal.data.target) : '') }, [goal.data])
  const target = Number(v) || 0

  function commit() {
    if (target === (goal.data?.target || 0)) return
    save.mutate({ year, target, id: goal.data?.id })
  }

  return (
    <section className="mb-12 rounded-2xl bg-surface p-5 md:p-7">
      <p className="font-serif text-xl leading-relaxed md:text-2xl">
        Em {year}, quero ler{' '}
        <input
          inputMode="numeric"
          value={v}
          onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 3))}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
          placeholder={String(Math.max(plannedCount + readCount, 12))}
          aria-label="Meta de livros no ano"
          className="w-16 border-b-2 border-accent bg-transparent text-center font-semibold text-accent outline-none placeholder:text-accent/40"
        />{' '}livros.
      </p>
      {target > 0 && (
        <>
          {/* Uma lombada por livro da meta: as lidas ficam preenchidas. */}
          {target <= 60 && (
            <div className="mt-5 flex flex-wrap items-end gap-1" aria-hidden>
              {Array.from({ length: target }).map((_, i) => (
                <span key={i} className={`w-3 rounded-[2px] ${i < readCount ? 'bg-accent-fill' : 'bg-line'}`} style={{ height: 30 + ((i * 7) % 4) * 4 }} />
              ))}
            </div>
          )}
          <p className="mt-3 text-muted">
            {readCount >= target ? `Meta cumprida: ${readCount} livros lidos.` : `${readCount} lido${readCount === 1 ? '' : 's'} até aqui.`}
          </p>
        </>
      )}
    </section>
  )
}

function Calendar({ year, entries }: { year: number; entries: ShelfEntry[] }) {
  const now = new Date()
  const [month, setMonth] = useState(year === now.getFullYear() ? now.getMonth() : 11)
  const [day, setDay] = useState<number | null>(null)
  useEffect(() => { setMonth(year === now.getFullYear() ? now.getMonth() : 11); setDay(null) }, [year]) // eslint-disable-line
  const journal = useJournal()
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries])

  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
  const marks = useMemo(() => {
    const m = new Map<string, { finished: ShelfEntry[]; notes: { text: string; entry?: ShelfEntry }[] }>()
    const get = (k: string) => { if (!m.has(k)) m.set(k, { finished: [], notes: [] }); return m.get(k)! }
    for (const e of entries) if (e.status === 'read' && e.finishedAt) get(key(new Date(e.finishedAt.replace(' ', 'T')))).finished.push(e)
    for (const j of journal.data || []) get(key(new Date(j.date.replace(' ', 'T')))).notes.push({ text: j.text, entry: byId.get(j.shelf) })
    return m
  }, [entries, journal.data, byId])

  const first = new Date(year, month, 1)
  const days = new Date(year, month + 1, 0).getDate()
  const offset = first.getDay()
  const sel = day ? marks.get(`${year}-${month}-${day}`) : null

  return (
    <Section title="Calendário de leitura" aside={
      <div className="flex items-center gap-1">
        <button onClick={() => { setMonth((m) => Math.max(0, m - 1)); setDay(null) }} disabled={month === 0} aria-label="Mês anterior" className="rounded-full p-1.5 text-muted hover:bg-surface disabled:opacity-30"><ChevronLeft size={18} /></button>
        <span className="w-24 text-center text-sm capitalize">{MONTHS[month]}</span>
        <button onClick={() => { setMonth((m) => Math.min(11, m + 1)); setDay(null) }} disabled={month === 11} aria-label="Próximo mês" className="rounded-full p-1.5 text-muted hover:bg-surface disabled:opacity-30"><ChevronRight size={18} /></button>
      </div>
    }>
      <div className="grid max-w-md grid-cols-7 gap-1.5 text-center text-xs text-muted">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => <span key={i} className="pb-1">{d}</span>)}
        {Array.from({ length: offset }).map((_, i) => <span key={'o' + i} />)}
        {Array.from({ length: days }).map((_, i) => {
          const d = i + 1
          const mk = marks.get(`${year}-${month}-${d}`)
          const isToday = year === now.getFullYear() && month === now.getMonth() && d === now.getDate()
          const cover = mk?.finished[0] ? editionCover(mk.finished[0].expand?.edition, '160x240f') : ''
          return (
            <button key={d} onClick={() => setDay(day === d ? null : d)} disabled={!mk} aria-pressed={day === d}
              aria-label={`${d} de ${MONTHS[month]}${mk ? `: ${mk.finished.length ? 'livro terminado' : ''}${mk.notes.length ? ' anotações no diário' : ''}` : ''}`}
              className={`relative aspect-square overflow-hidden rounded-lg text-sm transition ${mk ? 'bg-surface text-ink hover:ring-2 hover:ring-accent' : 'text-muted/70'} ${day === d ? 'ring-2 ring-accent' : ''} ${isToday ? 'font-bold text-accent' : ''}`}>
              {cover && <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover opacity-90" />}
              <span className={`relative ${cover ? 'rounded bg-ink/70 px-1 text-bg' : ''}`}>{d}</span>
              {mk && mk.notes.length > 0 && <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-sepia" />}
            </button>
          )
        })}
      </div>
      <p className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sepia" /> anotação no diário</span>
        <span>Capa no dia: livro terminado</span>
      </p>

      {sel && (
        <div className="mt-5 max-w-md rounded-2xl bg-surface p-5">
          <p className="mb-3 text-sm font-semibold">{day} de {MONTHS[month]}</p>
          {sel.finished.map((e) => (
            <p key={e.id} className="mb-2">Terminou <Link to={`/livro/${e.expand?.work?.slug}`} className="font-serif font-semibold text-accent">{e.expand?.work?.title}</Link>, de {authorsOf(e.expand?.work)}.</p>
          ))}
          {sel.notes.map((n, i) => (
            <div key={i} className="mt-3 border-l-2 border-sepia/40 pl-4">
              <p className="text-sm text-muted">{n.entry?.expand?.work?.title}</p>
              <p className="ink whitespace-pre-line">{n.text}</p>
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}
