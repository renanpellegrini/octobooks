import PocketBase, { type RecordModel } from 'pocketbase'

// O app é servido pelo próprio PocketBase, então a API está na mesma origem.
export const pb = new PocketBase(location.origin)
pb.autoCancellation(false)

export type Status = 'want' | 'reading' | 'read' | 'dnf' | 'wishlist'

export interface Author extends RecordModel { name: string; slug: string }
export interface Series extends RecordModel { name: string; total: number }
export interface Work extends RecordModel {
  title: string
  subtitle: string
  originalTitle: string
  slug: string
  authors: string[]
  series: string
  seriesPosition: number
  kind: '' | 'fiction' | 'nonfiction'
  genres: string[] | null
  description: string
  firstYear: number
  expand?: { authors?: Author[]; series?: Series }
}
export interface Edition extends RecordModel {
  work: string
  title: string
  isbn13: string
  publisher: string
  year: number
  pages: number
  lang: string
  format: 'physical' | 'ebook' | 'audiobook'
  cover: string
  coverUrl: string
  brazilian: boolean
}
export interface ShelfEntry extends RecordModel {
  user: string
  work: string
  edition: string
  status: Status
  owned: boolean
  startedAt: string
  finishedAt: string
  finishedYear: number
  currentPage: number
  rating: number
  notes: string
  tags: string[] | null
  targetYear: number
  recommended: boolean
  price: number
  rereads: number
  expand?: { work?: Work; edition?: Edition }
}
export interface JournalEntry extends RecordModel { user: string; shelf: string; date: string; page: number; text: string }
export interface Quote extends RecordModel { user: string; shelf: string; text: string; page: string; isPublic: boolean }
export interface Goal extends RecordModel { user: string; year: number; target: number }

// Formato devolvido pelas rotas /api/octo/*.
export interface EditionInfo {
  id: string
  title: string
  isbn13: string
  publisher: string
  year: number | null
  pages: number | null
  lang: string
  format: string
  brazilian: boolean
  cover: string
  source: string
}
export interface WorkInfo {
  id: string
  slug: string
  title: string
  subtitle: string
  originalTitle: string
  authors: string[]
  kind: string
  genres: string[]
  firstYear: number | null
  series: null | { id: string; name: string; total: number | null; position: number | null; works?: { id: string; slug: string; title: string; position: number | null; cover: string }[] }
  edition: EditionInfo | null
  editionCount: number
  description?: string
  editions?: EditionInfo[]
  authorSlugs?: { name: string; slug: string }[]
}
export interface RemoteEdition {
  gbId: string
  title: string
  subtitle: string
  authors: string[]
  publisher: string
  year: number | null
  pages: number | null
  isbn13: string
  lang: string
  brazilian: boolean
  cover: string
  localWorkId: string | null
}
export interface RemoteGroup { title: string; subtitle: string; authors: string[]; editions: RemoteEdition[] }

export const SHELF_EXPAND = 'work,work.authors,work.series,edition'

export function me() {
  return pb.authStore.record as (RecordModel & { name: string; handle: string; bio: string; isPublic: boolean; avatar: string; role: string }) | null
}

export function editionCover(ed?: Edition | null, thumb = '320x480f'): string {
  if (!ed) return ''
  if (ed.cover) return pb.files.getURL(ed, ed.cover, { thumb })
  return ed.coverUrl || ''
}

export function authorsOf(w?: Work | null): string {
  return (w?.expand?.authors || []).map((a) => a.name).join(', ')
}

export function pagesOf(e: ShelfEntry): number {
  return e.expand?.edition?.pages || 0
}
