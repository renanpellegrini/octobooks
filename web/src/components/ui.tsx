import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Star, X } from 'lucide-react'
import { Link } from 'react-router'

// ---------------------------------------------------------------- avisos (toast)

interface ToastMsg { id: number; text: string; to?: string; action?: string }
const ToastCtx = createContext<(t: Omit<ToastMsg, 'id'>) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastMsg[]>([])
  const push = useCallback((t: Omit<ToastMsg, 'id'>) => {
    const id = Date.now() + Math.random()
    setItems((s) => [...s.slice(-2), { ...t, id }])
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 4200)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 md:bottom-8">
        {items.map((t) => (
          <div key={t.id} className="toast-in pointer-events-auto flex items-center gap-4 rounded-full bg-ink py-2.5 pr-2.5 pl-5 text-sm text-bg shadow-lg">
            <span>{t.text}</span>
            {t.to && (
              <Link to={t.to} className="rounded-full bg-accent-fill px-3 py-1 font-medium text-white">
                {t.action || 'Abrir'}
              </Link>
            )}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

// ---------------------------------------------------------------- folha (dialog)

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose() }}
      className="m-0 mt-auto w-full max-w-none bg-transparent p-0 backdrop:bg-ink/40 md:m-auto md:max-w-lg"
    >
      {open && (
        <div className="sheet-in max-h-[88vh] overflow-y-auto rounded-t-2xl bg-surface p-5 pb-8 text-ink md:rounded-2xl">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="font-serif text-xl font-semibold">{title}</h2>
            <button onClick={onClose} aria-label="Fechar" className="rounded-full p-2 text-muted hover:bg-surface-2"><X size={20} /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}

// ---------------------------------------------------------------- estrelas (nota pessoal)

export function Stars({ value, onChange, size = 22 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <div className="flex gap-0.5" role={onChange ? 'radiogroup' : undefined} aria-label="Sua nota">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          role={onChange ? 'radio' : undefined}
          aria-checked={value === n}
          aria-label={`${n} de 5`}
          onClick={() => onChange?.(value === n ? 0 : n)}
          className="p-0.5 text-spine disabled:cursor-default"
        >
          <Star size={size} strokeWidth={1.6} fill={n <= value ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- miúdos

export function PageTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <h1 className="font-serif text-3xl leading-tight font-semibold tracking-[-0.01em] md:text-4xl">{children}</h1>
      {aside}
    </div>
  )
}

export function Section({ title, aside, children, className = '' }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`mb-10 ${className}`}>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-8 text-center text-muted">
      <p className="mx-auto max-w-sm">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Button({ variant = 'primary', className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'quiet' | 'outline' }) {
  const v = {
    primary: 'bg-accent-fill text-white hover:brightness-110',
    quiet: 'text-accent hover:bg-accent-soft',
    outline: 'border border-line text-ink hover:bg-surface-2',
  }[variant]
  return <button {...p} className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${v} ${className}`} />
}

export function Spinner() {
  return <div className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent" aria-label="Carregando" />
}

export function fmtDate(iso?: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return ''
  const d = new Date(iso.replace(' ', 'T'))
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', opts)
}
