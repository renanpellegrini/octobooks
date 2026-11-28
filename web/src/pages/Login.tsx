import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { ClientResponseError } from 'pocketbase'
import octopus from '../octobooks.png'
import { pb } from '../lib/pb'
import { Button } from '../components/ui'

export default function Login() {
  const nav = useNavigate()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [form, setForm] = useState({ name: '', email: '', password: '', invite: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  if (pb.authStore.isValid) return <Navigate to="/" replace />

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      if (mode === 'up') {
        await pb.collection('users').create({
          name: form.name, email: form.email, password: form.password, passwordConfirm: form.password, invite: form.invite,
        })
      }
      await pb.collection('users').authWithPassword(form.email, form.password)
      nav('/', { replace: true })
    } catch (x) {
      const r = x as ClientResponseError
      const fieldErr = r.response?.data && Object.values(r.response.data as Record<string, { message: string }>)[0]?.message
      setErr(
        r.status === 400 && mode === 'in' ? 'E-mail ou senha não conferem.' :
        fieldErr || r.response?.message || 'Não foi possível entrar. Verifique a conexão com o servidor.',
      )
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full rounded-xl border border-line bg-surface px-4 py-3 text-[15px] outline-none focus:border-accent'
  return (
    <div className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-sm">
        <img src={octopus} alt="" className="mx-auto mb-4 h-36 w-auto" />
        <h1 className="text-center font-serif text-4xl font-semibold tracking-tight">Octobooks</h1>
        <p className="mt-2 mb-8 text-center text-muted">Sua estante, seu diário de leitura.</p>

        <div className="mb-6 grid grid-cols-2 rounded-full bg-surface-2 p-1 text-sm" role="tablist">
          {(['in', 'up'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setErr('') }}
              className={`rounded-full py-2 font-medium ${mode === m ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>
              {m === 'in' ? 'Entrar' : 'Criar conta'}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="flex flex-col gap-3">
          {mode === 'up' && (
            <label className="flex flex-col gap-1.5 text-sm">Nome
              <input className={input} value={form.name} onChange={set('name')} autoComplete="name" required />
            </label>
          )}
          <label className="flex flex-col gap-1.5 text-sm">E-mail
            <input className={input} type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">Senha
            <input className={input} type="password" minLength={8} value={form.password} onChange={set('password')}
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required />
          </label>
          {mode === 'up' && (
            <label className="flex flex-col gap-1.5 text-sm">Código de convite
              <input className={input} value={form.invite} onChange={set('invite')} autoComplete="off" />
              <span className="text-xs text-muted">Peça o código a quem administra este Octobooks.</span>
            </label>
          )}
          {err && <p role="alert" className="text-sm text-danger">{err}</p>}
          <Button type="submit" disabled={busy} className="mt-2 py-3 text-[15px]">
            {busy ? 'Aguarde…' : mode === 'in' ? 'Entrar' : 'Criar conta e entrar'}
          </Button>
        </form>
      </div>
    </div>
  )
}
