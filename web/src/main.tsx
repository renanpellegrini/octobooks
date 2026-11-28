import { StrictMode, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import { pb } from './lib/pb'
import { ToastProvider } from './components/ui'
import AppShell from './components/AppShell'
import Login from './pages/Login'
import Home from './pages/Home'
import ShelfPage from './pages/ShelfPage'
import SearchPage from './pages/SearchPage'
import BookPage from './pages/BookPage'
import AuthorPage from './pages/AuthorPage'
import YearPage from './pages/YearPage'
import ProfilePage from './pages/ProfilePage'
import PublicProfile from './pages/PublicProfile'

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } })

function useAuthed() {
  return useSyncExternalStore(
    (cb) => pb.authStore.onChange(cb),
    () => pb.authStore.isValid,
  )
}

function RequireAuth() {
  const ok = useAuthed()
  return ok ? <Outlet /> : <Navigate to="/entrar" replace />
}

const router = createBrowserRouter([
  { path: '/entrar', element: <Login /> },
  { path: '/u/:handle', element: <PublicProfile /> },
  {
    element: <RequireAuth />,
    children: [{
      element: <AppShell />,
      children: [
        { index: true, element: <Home /> },
        { path: 'estante', element: <ShelfPage /> },
        { path: 'buscar', element: <SearchPage /> },
        { path: 'livro/:slug', element: <BookPage /> },
        { path: 'autor/:slug', element: <AuthorPage /> },
        { path: 'ano', element: <YearPage /> },
        { path: 'perfil', element: <ProfilePage /> },
        { path: '*', element: <Navigate to="/" replace /> },
      ],
    }],
  },
])

// Renova a sessão em segundo plano (sem bloquear a abertura).
if (pb.authStore.isValid) pb.collection('users').authRefresh().catch(() => pb.authStore.clear())

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
)
