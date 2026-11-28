import { useParams, Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import octopus from '../octobooks.png'
import Cover from '../components/Cover'
import { Avatar } from '../components/AppShell'
import { Empty, Spinner } from '../components/ui'
import { pb, type Status } from '../lib/pb'

interface PublicBook { slug: string; title: string; authors: string[]; cover: string; status: Status; finishedYear: number | null; recommended: boolean }
interface PublicData { name: string; handle: string; bio: string; avatar: string; books: PublicBook[]; quotes: { text: string; page: string; title: string }[] }

export default function PublicProfile() {
  const { handle } = useParams()
  const q = useQuery({ queryKey: ['public', handle], queryFn: () => pb.send<PublicData>(`/api/octo/u/${handle}`, {}), retry: false })
  const logged = pb.authStore.isValid

  const Shell = ({ children }: { children: React.ReactNode }) => (
    <div className="mx-auto min-h-dvh max-w-4xl px-5 py-8 md:px-10">
      <header className="mb-10 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2"><img src={octopus} alt="" className="h-9 w-auto" /><span className="font-serif text-lg font-semibold">Octobooks</span></Link>
        <Link to="/" className="text-sm text-accent">{logged ? 'Minha estante' : 'Entrar'}</Link>
      </header>
      {children}
    </div>
  )

  if (q.isLoading) return <Shell><div className="grid place-items-center py-24"><Spinner /></div></Shell>
  if (!q.data) return <Shell><Empty>Este perfil não existe ou é privado.</Empty></Shell>
  const d = q.data
  const reading = d.books.filter((b) => b.status === 'reading')
  const recs = d.books.filter((b) => b.recommended)
  const read = d.books.filter((b) => b.status === 'read')
  const years = [...new Set(read.map((b) => b.finishedYear || 0))].sort((a, b) => b - a)

  const Grid = ({ books }: { books: PublicBook[] }) => (
    <ul className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-5 md:grid-cols-6">
      {books.map((b) => (
        <li key={b.slug + b.status}>
          <Cover src={b.cover} title={b.title} author={b.authors.join(', ')} />
          <p className="mt-2 font-serif text-sm leading-snug font-semibold line-clamp-2">{b.title}</p>
          <p className="truncate text-xs text-muted">{b.authors.join(', ')}</p>
        </li>
      ))}
    </ul>
  )

  return (
    <Shell>
      <div className="mb-12 flex items-center gap-5">
        <Avatar src={d.avatar} name={d.name || d.handle} size={80} />
        <div>
          <h1 className="font-serif text-3xl font-semibold">{d.name || `@${d.handle}`}</h1>
          <p className="text-muted">@{d.handle}</p>
          {d.bio && <p className="mt-2 max-w-prose font-serif italic">{d.bio}</p>}
        </div>
      </div>
      {reading.length > 0 && <section className="mb-12"><h2 className="mb-4 text-lg font-semibold">Lendo agora</h2><Grid books={reading} /></section>}
      {recs.length > 0 && <section className="mb-12"><h2 className="mb-4 text-lg font-semibold">Recomenda</h2><Grid books={recs} /></section>}
      {years.map((y) => (
        <section key={y} className="mb-12">
          <h2 className="mb-4 text-lg font-semibold">{y ? `Lidos em ${y}` : 'Lidos'}</h2>
          <Grid books={read.filter((b) => (b.finishedYear || 0) === y)} />
        </section>
      ))}
      {d.quotes.length > 0 && (
        <section className="mb-12">
          <h2 className="mb-4 text-lg font-semibold">Citações</h2>
          <ul className="flex flex-col gap-6">
            {d.quotes.map((x, i) => (
              <li key={i}>
                <blockquote className="ink max-w-prose border-l-2 border-sepia/40 pl-4 text-[17px] leading-relaxed italic">“{x.text}”</blockquote>
                <p className="mt-1 pl-4 text-sm text-muted">{x.title}{x.page ? `, página ${x.page}` : ''}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  )
}
