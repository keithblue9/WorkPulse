// Pilih antrian transfer per pengaju (Cashier) — logika murni, diuji unit.

export type QItem = { _id: string; userId?: string; userName?: string; amount?: number | string }
export type PGroup = { key: string; name: string; ids: string[]; count: number; total: number }

/** Kunci pengaju: userId bila ada, selain itu nama (case-insensitive). */
export const pengajuKey = (r: QItem) => (r.userId ? `id:${r.userId}` : `nm:${String(r.userName || '').trim().toLowerCase() || '-'}`)

/** Kelompokkan antrian per pengaju, urut nama. */
export function groupPengaju(items: QItem[]): PGroup[] {
  const map = new Map<string, PGroup>()
  for (const r of items || []) {
    if (!r?._id) continue
    const key = pengajuKey(r)
    const g = map.get(key) || { key, name: String(r.userName || '').trim() || '—', ids: [], count: 0, total: 0 }
    if (!g.ids.includes(r._id)) { g.ids.push(r._id); g.count++; g.total += Number(r.amount) || 0 }
    map.set(key, g)
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'id'))
}

export type GState = 'all' | 'some' | 'none'
export function groupState(selected: Set<string>, ids: string[]): GState {
  if (!ids.length) return 'none'
  const n = ids.filter(id => selected.has(id)).length
  return n === 0 ? 'none' : n === ids.length ? 'all' : 'some'
}

/** Centang nama: bila semua item nama itu sudah terpilih → lepas semua; selain itu → pilih semua. Item nama lain tidak berubah. */
export function toggleGroup(selected: Set<string>, ids: string[]): Set<string> {
  const next = new Set(selected)
  if (groupState(selected, ids) === 'all') ids.forEach(id => next.delete(id))
  else ids.forEach(id => next.add(id))
  return next
}
