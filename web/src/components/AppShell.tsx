import { NavLink, Outlet, Link } from 'react-router'
import { Home, Library, Search, CalendarHeart } from 'lucide-react'
import octopus from '../octobooks.png'
import { me, pb } from '../lib/pb'

const TABS = [
  { to: '/', label: 'Início', icon: Home, end: true },
  { to: '/estante', label: 'Estante', icon: Library },
  { to: '/buscar', label: 'Buscar', icon: Search },
  { to: '/ano', label: 'Meu ano', icon: CalendarHeart },
]

export default function AppShell() {
  const user = me()
  const avatar = user?.avatar ? pb.files.getURL(user, user.avatar, { thumb: '100x100' }) : ''
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[220px_1fr]">
      {/* Trilho lateral (computador) */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line px-4 py-6 md:flex">
        <Link to="/" className="mb-10 flex items-center gap-2.5 px-2">
          <img src={octopus} alt="" className="h-10 w-auto" />
          <span className="font-serif text-xl font-semibold tracking-tight">Octobooks</span>
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Principal">
          {TABS.map(({ to, label, icon: I, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition ${isActive ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:bg-surface-2 hover:text-ink'}`}>
              <I size={20} strokeWidth={1.8} /> {label}
            </NavLink>
          ))}
        </nav>
        <NavLink to="/perfil" className={({ isActive }) => `mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${isActive ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface-2'}`}>
          <Avatar src={avatar} name={user?.name || user?.email || '?'} />
          <span className="truncate">{user?.name || 'Seu perfil'}</span>
        </NavLink>
      </aside>

      <div className="min-w-0">
        {/* Topo (celular) */}
        <header className="sticky top-0 z-20 flex items-center justify-between bg-bg/90 px-5 pt-[max(env(safe-area-inset-top),12px)] pb-3 backdrop-blur md:hidden">
          <Link to="/" className="flex items-center gap-2">
            <img src={octopus} alt="" className="h-8 w-auto" />
            <span className="font-serif text-lg font-semibold">Octobooks</span>
          </Link>
          <Link to="/perfil" aria-label="Perfil e ajustes"><Avatar src={avatar} name={user?.name || user?.email || '?'} /></Link>
        </header>

        <main className="mx-auto w-full max-w-5xl px-5 pt-4 pb-28 md:px-10 md:pt-10 md:pb-16">
          <Outlet />
        </main>
      </div>

      {/* Abas (celular) */}
      <nav aria-label="Principal" className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-surface/95 backdrop-blur md:hidden">
        {TABS.map(({ to, label, icon: I, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => `flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] ${isActive ? 'font-semibold text-accent' : 'text-muted'}`}>
            {({ isActive }) => (<><I size={22} strokeWidth={isActive ? 2.2 : 1.7} />{label}</>)}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export function Avatar({ src, name, size = 32 }: { src?: string; name: string; size?: number }) {
  return src ? (
    <img src={src} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  )
}
