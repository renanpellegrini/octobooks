import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import Cover from './Cover'
import { authorsOf, editionCover, pagesOf, type ShelfEntry } from '../lib/pb'

/**
 * A estante: capas em pé, alinhadas pela base, sobre tábuas. As capas mantêm a
 * proporção real da imagem, então os livros têm alturas diferentes — como numa
 * estante de verdade.
 */
export function ShelfPlanks({ entries, size = 'md' }: { entries: ShelfEntry[]; size?: 'sm' | 'md' }) {
  const ref = useRef<HTMLDivElement>(null)
  const [perRow, setPerRow] = useState(4)
  const [narrow, setNarrow] = useState(false)
  const slot = size === 'sm' ? (narrow ? 72 : 84) : (narrow ? 96 : 112)
  const gap = narrow ? 14 : size === 'sm' ? 14 : 22

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const calc = () => {
      setNarrow(el.clientWidth < 520)
      setPerRow(Math.max(2, Math.floor((el.clientWidth + gap) / (slot + gap))))
    }
    calc()
    const ro = new ResizeObserver(calc)
    ro.observe(el)
    return () => ro.disconnect()
  }, [slot, gap])

  const rows: ShelfEntry[][] = []
  for (let i = 0; i < entries.length; i += perRow) rows.push(entries.slice(i, i + perRow))

  return (
    <div ref={ref} className="flex flex-col gap-7 px-3">
      {rows.map((row, i) => (
        <div key={i} className="plank flex items-end" style={{ gap }}>
          {row.map((e) => <ShelfBook key={e.id} entry={e} width={slot} />)}
        </div>
      ))}
    </div>
  )
}

function ShelfBook({ entry, width }: { entry: ShelfEntry; width: number }) {
  const w = entry.expand?.work
  const pages = pagesOf(entry)
  const progress = entry.status === 'reading' && pages ? Math.min(100, Math.round((entry.currentPage / pages) * 100)) : null
  return (
    <Link
      to={`/livro/${w?.slug}`}
      className="group relative block shrink-0 transition-transform duration-200 hover:-translate-y-1.5 focus-visible:-translate-y-1.5"
      style={{ width }}
      title={w?.title}
    >
      <div className="flex max-h-[180px] items-end overflow-hidden">
        <Cover src={editionCover(entry.expand?.edition)} title={w?.title || ''} author={authorsOf(w)} natural />
      </div>
      {progress !== null && (
        <div className="absolute inset-x-1 bottom-1 h-1 overflow-hidden rounded-full bg-black/30" aria-label={`${progress}% lido`}>
          <div className="h-full rounded-full bg-white" style={{ width: `${progress}%` }} />
        </div>
      )}
      {!entry.owned && entry.status !== 'wishlist' && (
        <span className="absolute top-1 right-1 rounded-full bg-ink/75 px-1.5 py-0.5 text-[10px] text-bg">não tenho</span>
      )}
    </Link>
  )
}

/** Lista compacta (alternativa à estante). */
export function ShelfList({ entries }: { entries: ShelfEntry[] }) {
  return (
    <ul className="divide-y divide-line">
      {entries.map((e) => {
        const w = e.expand?.work
        const ed = e.expand?.edition
        return (
          <li key={e.id}>
            <Link to={`/livro/${w?.slug}`} className="flex items-center gap-4 py-3 hover:bg-surface-2/60">
              <div className="w-11 shrink-0"><Cover src={editionCover(ed, '160x240f')} title={w?.title || ''} /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-serif font-semibold">{w?.title}</p>
                <p className="truncate text-sm text-muted">{authorsOf(w)}</p>
              </div>
              {e.status === 'reading' && ed?.pages ? (
                <span className="shrink-0 text-sm text-muted tabular-nums">p. {e.currentPage || 0} de {ed.pages}</span>
              ) : e.status === 'read' && e.finishedYear ? (
                <span className="shrink-0 text-sm text-muted tabular-nums">{e.finishedYear}</span>
              ) : null}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
