import { Bookmark, BookOpen, BookCheck, PauseCircle, Heart, type LucideIcon } from 'lucide-react'
import type { Status } from './pb'

// Vocabulário único dos estados de leitura — usado em todas as telas.
export const STATUS: Record<Status, { label: string; plural: string; icon: LucideIcon }> = {
  reading: { label: 'Lendo', plural: 'Lendo agora', icon: BookOpen },
  want: { label: 'Quero ler', plural: 'Quero ler', icon: Bookmark },
  read: { label: 'Lido', plural: 'Lidos', icon: BookCheck },
  dnf: { label: 'Abandonado', plural: 'Abandonados', icon: PauseCircle },
  wishlist: { label: 'Lista de desejos', plural: 'Lista de desejos', icon: Heart },
}

export const STATUS_ORDER: Status[] = ['reading', 'want', 'read', 'dnf', 'wishlist']
