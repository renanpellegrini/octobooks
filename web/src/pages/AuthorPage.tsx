import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import Cover from '../components/Cover'
import { Empty, Spinner } from '../components/ui'
import { useAuthor, useShelf } from '../lib/data'
import { STATUS } from '../lib/status'

export default function AuthorPage() {
  const { slug } = useParams()
  const nav = useNavigate()
  const a = useAuthor(slug)
  const shelf = useShelf()
  const mine = new Map((shelf.data || []).map((e) => [e.work, e.status]))

  if (a.isLoading) return <div className="grid place-items-center py-24"><Spinner /></div>
  if (!a.data) return <Empty>Autor não encontrado.</Empty>

  return (
    <>
      <button onClick={() => nav(-1)} className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Voltar</button>
      <h1 className="mb-2 font-serif text-4xl font-semibold tracking-[-0.015em]">{a.data.name}</h1>
      {a.data.bio && <p className="mb-6 max-w-prose font-serif text-[17px] leading-relaxed">{a.data.bio}</p>}
      <p className="mb-8 text-muted">{a.data.works.length} {a.data.works.length === 1 ? 'livro' : 'livros'} no catálogo</p>
      <ul className="grid grid-cols-3 gap-x-5 gap-y-8 sm:grid-cols-4 lg:grid-cols-6">
        {a.data.works.map((w) => {
          const st = mine.get(w.id)
          return (
            <li key={w.id}>
              <Link to={`/livro/${w.slug}`} className="group block">
                <Cover src={w.edition?.cover} title={w.title} author={w.authors.join(', ')} />
                <p className="mt-2 font-serif text-[15px] leading-snug font-semibold group-hover:text-accent line-clamp-2">{w.title}</p>
                {w.series && <p className="text-xs text-muted">{w.series.name}{w.series.position ? `, livro ${w.series.position}` : ''}</p>}
                {st && <p className="mt-0.5 text-xs font-medium text-accent">{STATUS[st].label}</p>}
              </Link>
            </li>
          )
        })}
      </ul>
    </>
  )
}
