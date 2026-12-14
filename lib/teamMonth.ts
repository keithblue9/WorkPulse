// Logika murni tampilan "Tim per bulan" (kalender presensi seluruh tim) — tanpa DOM/DB, diuji unit.
// Aturan:
// - Satu bulatan per orang per tanggal (maks = jumlah anggota). Orang dengan beberapa kategori
//   di hari yang sama (mis. WFO pagi + Dinas sore) tetap SATU bulatan, warnanya dibagi.
// - Yang belum mengisi TIDAK masuk sel; namanya masuk catatan kaki (footnote) — hanya untuk
//   hari kerja (Sen–Jum) yang sudah lewat/hari ini dan bukan hari libur.

export type TMember = { id: string; name: string }
export type TType = { key: string; label: string; textColor?: string }
export type TDoc = { userId: string; date: string; slots?: { type?: string; label?: string }[] }

export type TPerson = { id: string; name: string; initials: string; types: string[] }
export type TCell = {
  date: string; day: number; dow: number          // dow: 0=Sen … 6=Min
  weekend: boolean; today: boolean; future: boolean
  holiday: string | null                          // label hari libur bila ada
  people: TPerson[]
  belum: TMember[]                                // anggota yang belum isi (untuk catatan kaki)
  footnote: number | null                         // nomor catatan kaki bila ada yang belum isi
}
export type TMonth = { month: string; weeks: (TCell | null)[][]; footnotes: { n: number; date: string; names: string[] }[] }

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
export const isMonthKey = (s: unknown): s is string => typeof s === 'string' && MONTH_RE.test(s)

export const isHolidayType = (t: { key?: string; label?: string } | undefined | null) =>
  !!t && (/libur|holiday/i.test(String(t.key || '')) || /libur|holiday/i.test(String(t.label || '')))

const words = (name: string) => String(name || '').trim().split(/\s+/).filter(Boolean).map(w => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean)

/** Inisial 2 huruf yang unik di dalam tim (mis. Erly Fitrianti=EF, Erwin Harry=EH, Fitri Nabila=FN). */
export function memberInitials(team: TMember[]): Map<string, string> {
  const out = new Map<string, string>()
  const used = new Set<string>()
  const candidates = (name: string): string[] => {
    const w = words(name)
    if (!w.length) return ['?']
    const a = w[0], last = w[w.length - 1]
    const c: string[] = []
    if (w.length > 1) c.push(a[0] + w[1][0])
    if (w.length > 2) c.push(a[0] + last[0])
    if (a.length > 1) c.push(a.slice(0, 2))
    for (let i = 2; i < a.length; i++) c.push(a[0] + a[i])
    for (const x of w.slice(1)) for (let i = 1; i < x.length; i++) c.push(a[0] + x[i])
    if (!c.length) c.push(a[0])
    return c.map(s => s.toUpperCase())
  }
  for (const m of team) {
    const cs = candidates(m.name)
    let pick = cs.find(s => !used.has(s))
    if (!pick) { let n = 2; const base = cs[0].slice(0, 1); while (used.has(base + n)) n++; pick = base + n }
    used.add(pick); out.set(String(m.id), pick)
  }
  return out
}

const pad = (n: number) => String(n).padStart(2, '0')
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()   // m 1..12

/** Susun kalender bulanan seluruh tim. `today` = 'YYYY-MM-DD' (zona lokal pengguna). */
export function buildTeamMonth(opts: { month: string; docs: TDoc[] | null | undefined; team: TMember[]; types: TType[]; today: string }): TMonth {
  const { month, team, types, today } = opts
  if (!isMonthKey(month)) return { month, weeks: [], footnotes: [] }
  const y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7))
  const initials = memberInitials(team)
  const order = new Map(types.map((t, i) => [t.key, i]))
  const typeOf = new Map(types.map(t => [t.key, t]))
  const teamIdx = new Map(team.map((t, i) => [String(t.id), i]))

  // tanggal → userId → daftar tipe (unik, urut sesuai konfigurasi)
  const byDate = new Map<string, Map<string, Set<string>>>()
  const holidayOn = new Map<string, string>()
  for (const d of opts.docs || []) {
    if (!d || typeof d.date !== 'string' || !d.date.startsWith(month)) continue
    for (const s of d.slots || []) {
      const key = String(s?.type || '').trim()
      if (!key) continue
      const def = typeOf.get(key) || { key, label: s?.label || key }
      if (isHolidayType(def)) { holidayOn.set(d.date, def.label || 'Libur'); continue }
      const uid = String(d.userId)
      if (!teamIdx.has(uid)) continue                // bukan anggota aktif/internal
      const um = byDate.get(d.date) || new Map<string, Set<string>>()
      const set = um.get(uid) || new Set<string>()
      set.add(key); um.set(uid, set); byDate.set(d.date, um)
    }
  }

  const n = daysIn(y, m)
  const firstDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const cells: (TCell | null)[] = Array.from({ length: firstDow }, () => null)
  const footnotes: TMonth['footnotes'] = []
  for (let day = 1; day <= n; day++) {
    const date = `${month}-${pad(day)}`
    const dow = (firstDow + day - 1) % 7
    const weekend = dow >= 5
    const um = byDate.get(date) || new Map()
    const people: TPerson[] = team
      .filter(t => um.has(String(t.id)))
      .map(t => {
        const ts = Array.from(um.get(String(t.id)) as Set<string>).sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99))
        return { id: String(t.id), name: t.name, initials: initials.get(String(t.id)) || '?', types: ts }
      })
      .sort((a, b) => (order.get(a.types[0]) ?? 99) - (order.get(b.types[0]) ?? 99) || (teamIdx.get(a.id)! - teamIdx.get(b.id)!))
    const holiday = holidayOn.get(date) || null
    const expected = !weekend && !holiday && date <= today
    const belum = expected ? team.filter(t => !um.has(String(t.id))) : []
    let footnote: number | null = null
    if (belum.length) { footnote = footnotes.length + 1; footnotes.push({ n: footnote, date, names: belum.map(b => b.name) }) }
    cells.push({ date, day, dow, weekend, today: date === today, future: date > today, holiday, people, belum, footnote })
  }
  while (cells.length % 7) cells.push(null)
  const weeks: (TCell | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return { month, weeks, footnotes }
}

/** Geser bulan 'YYYY-MM' sebanyak n. */
export function shiftMonth(month: string, n: number): string {
  if (!isMonthKey(month)) return month
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
}
export const monthRange = (month: string) => isMonthKey(month)
  ? { from: `${month}-01`, to: `${month}-${pad(daysIn(Number(month.slice(0, 4)), Number(month.slice(5, 7))))}` }
  : null
