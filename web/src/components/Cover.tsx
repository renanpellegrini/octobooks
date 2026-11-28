import { useState } from 'react'

// Capas sem imagem viram uma "capa de tecido" com o título em serifa, numa das
// cores da paleta (escolhida pelo título, para ser sempre a mesma).
const CLOTH = [
  { bg: '#17867d', fg: '#eafaf7' },
  { bg: '#0f2536', fg: '#e6f0ec' },
  { bg: '#6b4a33', fg: '#f6e9dc' },
  { bg: '#3d6b7d', fg: '#eef7f9' },
  { bg: '#b5652a', fg: '#fff3e6' },
  { bg: '#4b5d3a', fg: '#eef3e6' },
]

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

interface Props {
  src?: string
  title: string
  author?: string
  className?: string
  /** Ocupa a largura do contêiner com proporção 2:3 (padrão) ou altura natural da imagem. */
  natural?: boolean
}

export default function Cover({ src, title, author, className = '', natural = false }: Props) {
  const [failed, setFailed] = useState(false)
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`Capa de ${title}`}
        loading="lazy"
        onError={() => setFailed(true)}
        className={`block w-full rounded-[3px] bg-surface-2 cover-shadow ${natural ? 'h-auto' : 'aspect-[2/3] object-cover'} ${className}`}
      />
    )
  }
  const c = CLOTH[hash(title) % CLOTH.length]
  return (
    <div
      role="img"
      aria-label={`Capa de ${title}`}
      className={`relative flex aspect-[2/3] w-full [container-type:inline-size] flex-col justify-between overflow-hidden rounded-[3px] p-[9%] cover-shadow ${className}`}
      style={{ background: c.bg, color: c.fg }}
    >
      <span className="absolute inset-y-0 left-[6%] w-px opacity-25" style={{ background: c.fg }} />
      <span className="font-serif text-[clamp(10px,11cqw,18px)] leading-tight font-semibold line-clamp-5">{title}</span>
      {author && <span className="text-[clamp(8px,8cqw,12px)] leading-tight opacity-80 line-clamp-2">{author}</span>}
    </div>
  )
}
