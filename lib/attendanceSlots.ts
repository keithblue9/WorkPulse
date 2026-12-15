// Helper murni slot presensi (tanpa DOM/DB) — dipakai UI & API supaya aturan duplikat sama.
// Aturan: dua slot dianggap DOBEL bila tipenya sama DAN jamnya bertumpuk.
// "Seharian" bertumpuk dengan jam berapa pun (mis. WFO seharian + WFO 08:00–17:00 = dobel),
// sedangkan WFO 08:00–12:00 + WFO 13:00–17:00 sah (tidak bertumpuk).

/** Slot dianggap seharian bila jam kosong / bertanda 'fullday' / isFullDay. */
export function isFullDaySlot(slot: any): boolean {
  const st = slot?.startTime, et = slot?.endTime
  if (!st || !et || st === 'fullday' || et === 'fullday') return true
  return slot?.isFullDay === true
}

const typeOf = (s: any) => String(s?.type || '').trim().toLowerCase()
const mins = (t: string) => { const [h, m] = String(t).split(':').map(Number); return (h || 0) * 60 + (m || 0) }
/** Rentang menit [mulai, selesai); seharian = sepanjang hari. */
function range(s: any): [number, number] {
  if (isFullDaySlot(s)) return [0, 24 * 60]
  const a = mins(s.startTime), b = mins(s.endTime)
  return b > a ? [a, b] : [a, a + 1]   // jam tidak valid → tetap dianggap 1 titik waktu
}

/** Kunci identitas slot: tipe + rentang jam (untuk tampilan/pengelompokan). */
export function slotKey(slot: any): string {
  return isFullDaySlot(slot) ? `${typeOf(slot)}|fullday` : `${typeOf(slot)}|${slot.startTime}|${slot.endTime}`
}

/** True bila dua slot bertipe sama dan jamnya bertumpuk. */
export function slotsClash(a: any, b: any): boolean {
  if (typeOf(a) !== typeOf(b)) return false
  const [a1, a2] = range(a), [b1, b2] = range(b)
  return a1 < b2 && b1 < a2
}

/** True bila `slot` bentrok dengan salah satu slot di `existing`. */
export function isDuplicateSlot(existing: any[] | undefined | null, slot: any): boolean {
  return (existing || []).some(s => slotsClash(s, slot))
}

/** Id slot salinan (yang bentrok dengan slot sebelumnya yang dipertahankan) — untuk "Hapus dobel". */
export function duplicateSlotIds(slots: any[] | undefined | null): string[] {
  const kept: any[] = []; const out: string[] = []
  for (const s of slots || []) {
    if (kept.some(k => slotsClash(k, s))) { if (s?._id) out.push(String(s._id)) } else kept.push(s)
  }
  return out
}

// ─────────────────────────────────────────────────────────────────────────────
// Status tunggal per waktu: TIDAK BOLEH ada dua status berbeda yang jamnya beririsan.
// Prioritas: Cuti/Sakit (dilindungi, memengaruhi kuota cuti) > status dari Aktivitas > isian manual.
// Hari Libur tidak ikut aturan ini (diterapkan ke semua member oleh route holiday).
// ─────────────────────────────────────────────────────────────────────────────
const LEAVE_RE = /cuti|sakit|leave|sick/
const HOLIDAY_RE = /libur|holiday/
export const isLeaveSlot = (s: any) => LEAVE_RE.test(typeOf(s))
export const isHolidaySlot = (s: any) => HOLIDAY_RE.test(typeOf(s))
export const isActivitySlot = (s: any) => !!s?.sourceActivityId

/** True bila dua slot (tipe apa pun) jamnya bertumpuk. */
export function slotsOverlap(a: any, b: any): boolean {
  const [a1, a2] = range(a), [b1, b2] = range(b)
  return a1 < b2 && b1 < a2
}

const plain = (s: any) => { const o = s && typeof s.toObject === 'function' ? s.toObject() : { ...s }; delete o._id; return o }

export type ApplyActivityResult = { slots: any[]; added: boolean; skipped?: 'leave' | 'covered'; replaced: number }

/**
 * Pasang slot dari aktivitas: MENIMPA slot lain yang jamnya bertumpuk (isian manual / aktivitas lain beda tipe).
 * Slot yang tertimpa disimpan di `replaced` supaya bisa dipulihkan bila aktivitas dicabut.
 * Cuti/Sakit tidak ditimpa (dilewati, `skipped:'leave'`); aktivitas lain bertipe sama yang sudah menutupi → `covered`.
 */
export function applyActivitySlot(slots: any[] | null | undefined, act: any): ApplyActivityResult {
  const cur = [...(slots || [])]
  if (cur.some(s => isLeaveSlot(s) && slotsOverlap(s, act))) return { slots: cur, added: false, skipped: 'leave', replaced: 0 }
  if (cur.some(s => isActivitySlot(s) && String(s.sourceActivityId) !== String(act.sourceActivityId) && typeOf(s) === typeOf(act) && slotsOverlap(s, act))) {
    return { slots: cur, added: false, skipped: 'covered', replaced: 0 }
  }
  const victims = cur.filter(s => !isHolidaySlot(s) && slotsOverlap(s, act))
  const keep = cur.filter(s => !victims.includes(s))
  return { slots: [...keep, { ...act, replaced: victims.map(plain) }], added: true, replaced: victims.length }
}

/** Cabut semua slot milik aktivitas; status yang dulu tertimpa dipulihkan bila tidak bentrok dengan slot yang ada. */
export function clearActivitySlots(slots: any[] | null | undefined, activityId: string): any[] {
  const id = String(activityId)
  const mine = (slots || []).filter(s => String(s?.sourceActivityId) === id)
  let rest = (slots || []).filter(s => String(s?.sourceActivityId) !== id)
  for (const m of mine) {
    for (const r of (m.replaced || [])) {
      const back = plain(r)
      if (!rest.some(x => !isHolidaySlot(x) && slotsOverlap(x, back))) rest = [...rest, back]
    }
  }
  return rest
}

export type ApplyManualResult = { slots: any[]; status: 'ok' | 'duplicate' | 'blocked'; replaced: any[]; blockedBy?: any }

/** Tambah isian manual: dobel (tipe sama bertumpuk) ditolak; status dari aktivitas memblokir; selain itu menimpa yang bertumpuk. */
export function applyManualSlot(slots: any[] | null | undefined, slot: any): ApplyManualResult {
  const cur = [...(slots || [])]
  if (isDuplicateSlot(cur, slot)) return { slots: cur, status: 'duplicate', replaced: [] }
  if (isHolidaySlot(slot)) return { slots: [...cur, slot], status: 'ok', replaced: [] }
  const blocker = cur.find(s => isActivitySlot(s) && !isHolidaySlot(s) && slotsOverlap(s, slot))
  if (blocker) return { slots: cur, status: 'blocked', replaced: [], blockedBy: blocker }
  const victims = cur.filter(s => !isHolidaySlot(s) && slotsOverlap(s, slot))
  return { slots: [...cur.filter(s => !victims.includes(s)), slot], status: 'ok', replaced: victims }
}

/** Penyembuhan saat BACA untuk data lama yang sudah bertumpuk (tidak mengubah database). Hasil: tak ada dua slot bertumpuk. */
export function resolveDaySlots<T = any>(slots: T[] | null | undefined): T[] {
  const list = (slots || []) as any[]
  const tier = (s: any) => isHolidaySlot(s) ? -1 : isLeaveSlot(s) ? 0 : isActivitySlot(s) ? 1 : 2
  const accepted = new Set<number>()
  list.forEach((s, i) => { if (tier(s) === -1) accepted.add(i) })
  for (const t of [0, 1, 2]) {
    for (let i = list.length - 1; i >= 0; i--) {               // yang lebih baru menang
      if (tier(list[i]) !== t) continue
      let clash = false
      for (const j of accepted) if (tier(list[j]) !== -1 && slotsOverlap(list[j], list[i])) { clash = true; break }
      if (!clash) accepted.add(i)
    }
  }
  return list.filter((_, i) => accepted.has(i)) as T[]
}
