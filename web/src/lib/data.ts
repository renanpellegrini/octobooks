import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  pb, me, SHELF_EXPAND,
  type ShelfEntry, type JournalEntry, type Quote, type Goal, type Status,
  type WorkInfo, type RemoteGroup,
} from './pb'

// ---------------------------------------------------------------- estante

export function useShelf() {
  return useQuery({
    queryKey: ['shelf'],
    queryFn: () => pb.collection('shelf').getFullList<ShelfEntry>({ expand: SHELF_EXPAND, sort: '-updated', batch: 500 }),
    staleTime: 30_000,
  })
}

export function useShelfEntryByWork(workId?: string) {
  const shelf = useShelf()
  return { ...shelf, data: shelf.data?.find((e) => e.work === workId) }
}

export function useUpdateEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<ShelfEntry> }) =>
      pb.collection('shelf').update<ShelfEntry>(id, patch, { expand: SHELF_EXPAND }),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: ['shelf'] })
      const prev = qc.getQueryData<ShelfEntry[]>(['shelf'])
      if (prev) qc.setQueryData(['shelf'], prev.map((e) => (e.id === id ? { ...e, ...patch } : e)))
      return { prev }
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(['shelf'], ctx.prev) },
    onSuccess: (rec) => {
      const cur = qc.getQueryData<ShelfEntry[]>(['shelf'])
      if (cur) qc.setQueryData(['shelf'], cur.map((e) => (e.id === rec.id ? rec : e)))
    },
  })
}

/** Muda o estado aplicando as datas que fazem sentido (sem sobrescrever o que existe). */
export function statusPatch(entry: Pick<ShelfEntry, 'startedAt' | 'finishedAt' | 'finishedYear' | 'owned'>, status: Status): Partial<ShelfEntry> {
  const now = new Date().toISOString()
  const p: Partial<ShelfEntry> = { status }
  if (status === 'reading' && !entry.startedAt) p.startedAt = now
  if (status === 'read') {
    if (!entry.finishedAt) p.finishedAt = now
    if (!entry.finishedYear) p.finishedYear = new Date().getFullYear()
  }
  if (status === 'wishlist') p.owned = false
  return p
}

export function useAddToShelf() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { gbId?: string; editionId?: string; workId?: string; status: Status }) =>
      pb.send<{ shelfId: string; workId: string; slug: string; created: boolean }>('/api/octo/shelf/add', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shelf'] }),
  })
}

export function useRemoveEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => pb.collection('shelf').delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shelf'] }),
  })
}

// ---------------------------------------------------------------- catálogo

export function useWork(slug?: string) {
  return useQuery({
    queryKey: ['work', slug],
    queryFn: () => pb.send<WorkInfo>(`/api/octo/works/${encodeURIComponent(slug!)}`, {}),
    enabled: !!slug,
  })
}

export function useAuthor(slug?: string) {
  return useQuery({
    queryKey: ['author', slug],
    queryFn: () => pb.send<{ id: string; name: string; slug: string; bio: string; works: WorkInfo[] }>(`/api/octo/authors/${encodeURIComponent(slug!)}`, {}),
    enabled: !!slug,
  })
}

export interface SearchResult { local: WorkInfo[]; remote: RemoteGroup[]; remoteError: string; searchedRemote: boolean }

export function useSearch(q: string, remote: 'auto' | '1' | '0') {
  return useQuery({
    queryKey: ['search', q, remote],
    queryFn: () => pb.send<SearchResult>('/api/octo/search', { query: { q, remote } }),
    enabled: q.trim().length >= 2,
    staleTime: 5 * 60_000,
    placeholderData: (prev) => prev,
  })
}

// ---------------------------------------------------------------- diário e citações

export function useJournal(shelfId?: string) {
  return useQuery({
    queryKey: ['journal', shelfId || 'all'],
    queryFn: () => pb.collection('journal').getFullList<JournalEntry>({
      filter: shelfId ? pb.filter('shelf = {:s}', { s: shelfId }) : '',
      sort: '-date,-created',
      batch: 500,
    }),
  })
}

export function useAddJournal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (d: { shelf: string; text: string; page?: number; date?: string }) =>
      pb.collection('journal').create<JournalEntry>({ user: me()!.id, date: d.date || new Date().toISOString(), ...d }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['journal'] }),
  })
}

export function useDeleteJournal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => pb.collection('journal').delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['journal'] }),
  })
}

export function useQuotes(shelfId?: string) {
  return useQuery({
    queryKey: ['quotes', shelfId || 'all'],
    queryFn: () => pb.collection('quotes').getFullList<Quote>({
      filter: shelfId ? pb.filter('shelf = {:s}', { s: shelfId }) : '',
      sort: '-created',
      batch: 500,
    }),
  })
}

export function useSaveQuote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (d: { id?: string; shelf?: string; text?: string; page?: string; isPublic?: boolean }) =>
      d.id
        ? pb.collection('quotes').update<Quote>(d.id, d)
        : pb.collection('quotes').create<Quote>({ user: me()!.id, ...d }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['quotes'] }),
  })
}

export function useDeleteQuote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => pb.collection('quotes').delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['quotes'] }),
  })
}

// ---------------------------------------------------------------- metas

export function useGoal(year: number) {
  return useQuery({
    queryKey: ['goal', year],
    queryFn: async () => {
      const list = await pb.collection('goals').getList<Goal>(1, 1, { filter: pb.filter('year = {:y}', { y: year }) })
      return list.items[0] || null
    },
  })
}

export function useSaveGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ year, target, id }: { year: number; target: number; id?: string }) =>
      id ? pb.collection('goals').update<Goal>(id, { target }) : pb.collection('goals').create<Goal>({ user: me()!.id, year, target }),
    onSuccess: (_r, v) => qc.invalidateQueries({ queryKey: ['goal', v.year] }),
  })
}
