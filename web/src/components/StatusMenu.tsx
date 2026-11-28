import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Plus } from 'lucide-react'
import { STATUS, STATUS_ORDER } from '../lib/status'
import type { Status } from '../lib/pb'

/**
 * Botão de estante (como o "Quero ler" do Goodreads/Skoob): mostra o estado
 * atual ou "Adicionar" e abre a lista de estados.
 */
export default function StatusMenu({
  value, onPick, busy = false, compact = false,
}: { value?: Status | null; onPick: (s: Status) => void; busy?: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  const Icon = value ? STATUS[value].icon : Plus
  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        disabled={busy}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1.5 rounded-full text-sm font-medium transition disabled:opacity-60 ${
          value ? 'border border-accent/40 bg-accent-soft text-accent' : 'bg-accent-fill text-white hover:brightness-110'
        } ${compact ? 'px-3 py-1.5' : 'px-4 py-2'}`}
      >
        <Icon size={16} />
        {busy ? 'Adicionando…' : value ? STATUS[value].label : 'Adicionar'}
        <ChevronDown size={14} className="opacity-70" />
      </button>
      {open && (
        <div role="menu" className="sheet-in absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-xl">
          {STATUS_ORDER.map((s) => {
            const I = STATUS[s].icon
            return (
              <button
                key={s}
                role="menuitemradio"
                aria-checked={value === s}
                onClick={() => { setOpen(false); if (s !== value) onPick(s) }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-surface-2"
              >
                <I size={17} className="text-accent" />
                <span className="flex-1">{STATUS[s].label}</span>
                {value === s && <Check size={16} className="text-accent" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
