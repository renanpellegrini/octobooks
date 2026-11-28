import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Upload, LogOut, ExternalLink } from 'lucide-react'
import { Avatar } from '../components/AppShell'
import { Button, PageTitle, Section, useToast } from '../components/ui'
import { me, pb } from '../lib/pb'

export default function ProfilePage() {
  const user = me()!
  const nav = useNavigate()
  const toast = useToast()
  const [f, setF] = useState({ name: user.name || '', handle: user.handle || '', bio: user.bio || '', isPublic: !!user.isPublic })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const avatar = user.avatar ? pb.files.getURL(user, user.avatar, { thumb: '200x200' }) : ''
  const input = 'w-full rounded-xl border border-line bg-surface px-4 py-2.5 outline-none focus:border-accent'

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true); setErr('')
    try {
      await pb.collection('users').update(user.id, { ...f, handle: f.handle.toLowerCase() })
      toast({ text: 'Perfil salvo.' })
    } catch (x) {
      const data = (x as { response?: { data?: Record<string, { message: string }> } }).response?.data
      setErr(data?.handle ? 'Esse @ já está em uso ou tem caracteres inválidos (use letras, números e _).' : 'Não foi possível salvar.')
    } finally { setSaving(false) }
  }

  async function setAvatar(file?: File) {
    if (!file) return
    const fd = new FormData()
    fd.append('avatar', file)
    await pb.collection('users').update(user.id, fd)
    toast({ text: 'Foto atualizada.' })
  }

  return (
    <>
      <PageTitle>Perfil e ajustes</PageTitle>

      <form onSubmit={save} className="mb-12 grid max-w-xl gap-4">
        <div className="flex items-center gap-4">
          <Avatar src={avatar} name={f.name || user.email} size={64} />
          <label className="cursor-pointer text-sm font-medium text-accent hover:underline">
            Trocar foto
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => setAvatar(e.target.files?.[0])} />
          </label>
        </div>
        <label className="flex flex-col gap-1.5 text-sm">Nome<input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="flex flex-col gap-1.5 text-sm">Seu @ (endereço do perfil público)
          <div className="flex items-center rounded-xl border border-line bg-surface focus-within:border-accent">
            <span className="pl-4 text-muted">@</span>
            <input className="w-full bg-transparent px-1 py-2.5 outline-none" value={f.handle} maxLength={32}
              onChange={(e) => setF({ ...f, handle: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })} />
          </div>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">Sobre você<textarea rows={3} maxLength={280} className={input} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={f.isPublic} onChange={(e) => setF({ ...f, isPublic: e.target.checked })} className="mt-1 h-4 w-4 accent-[var(--accent-fill)]" />
          <span>Perfil público<span className="block text-muted">Mostra sua estante, recomendações e citações marcadas como públicas. Notas, nota em estrelas e preços nunca aparecem.</span></span>
        </label>
        {f.isPublic && f.handle && (
          <a href={`/u/${f.handle}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline">
            Ver como os outros veem <ExternalLink size={14} />
          </a>
        )}
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        <div><Button type="submit" disabled={saving}>{saving ? 'Salvando…' : 'Salvar perfil'}</Button></div>
      </form>

      <LegacyImport />

      <Section title="Sessão">
        <Button variant="outline" onClick={() => { pb.authStore.clear(); nav('/entrar', { replace: true }) }}><LogOut size={16} /> Sair da conta</Button>
      </Section>
    </>
  )
}

function LegacyImport() {
  const qc = useQueryClient()
  const ref = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<{ done: number; total: number; created: number; skipped: number; errors: string[] } | null>(null)

  async function run(file?: File) {
    if (!file) return
    let books: unknown[] = []
    try {
      const data = JSON.parse(await file.text())
      books = Array.isArray(data) ? data : data.books || []
    } catch { setState({ done: 0, total: 0, created: 0, skipped: 0, errors: ['Arquivo não é um backup JSON válido.'] }); return }
    const st = { done: 0, total: books.length, created: 0, skipped: 0, errors: [] as string[] }
    setState({ ...st })
    for (let i = 0; i < books.length; i += 20) {
      try {
        const r = await pb.send<{ created: number; skipped: number; errors: string[] }>('/api/octo/import-legacy', { method: 'POST', body: { books: books.slice(i, i + 20) } })
        st.created += r.created; st.skipped += r.skipped; st.errors.push(...r.errors)
      } catch (x) { st.errors.push(`Lote ${i / 20 + 1}: ${(x as Error).message}`) }
      st.done = Math.min(books.length, i + 20)
      setState({ ...st })
    }
    qc.invalidateQueries()
  }

  return (
    <Section title="Trazer do Octobooks antigo">
      <p className="mb-4 max-w-prose text-muted">
        No app antigo, abra as configurações do perfil, use “Exportar JSON” e escolha o arquivo aqui. Livros, estados, diário, citações e marcadores
        vêm juntos; o que já estiver na estante é pulado.
      </p>
      <input ref={ref} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => run(e.target.files?.[0])} />
      <Button variant="outline" onClick={() => ref.current?.click()} disabled={!!state && state.done < state.total}><Upload size={16} /> Escolher backup</Button>
      {state && (
        <div className="mt-4 max-w-xl text-sm" aria-live="polite">
          {state.total > 0 && (
            <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full bg-accent-fill transition-[width]" style={{ width: `${(state.done / state.total) * 100}%` }} />
            </div>
          )}
          <p>{state.done < state.total ? `Importando ${state.done} de ${state.total}…` : `Pronto: ${state.created} livros importados, ${state.skipped} já estavam na estante.`}</p>
          {state.errors.length > 0 && (
            <details className="mt-2 text-danger"><summary>{state.errors.length} não entraram</summary>
              <ul className="mt-1 list-disc pl-5">{state.errors.slice(0, 50).map((e, i) => <li key={i}>{e}</li>)}</ul>
            </details>
          )}
        </div>
      )}
    </Section>
  )
}
