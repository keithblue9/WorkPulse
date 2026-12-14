// Logika murni presensi tim per hari & per pekan ("Presence Tones") — tanpa DOM/DB, diuji unit.
// Empat kelompok kategori (urutan tetap): WFO · WFH · Dinas/Izin · Cuti/Sakit (+ "Lainnya" untuk tipe tak dikenal).
// Dipakai: Presensi › Tim › Bulan (timeline harian vertikal) dan widget dashboard "Presensi pekan ini".

export type TMember = { id: string; name: string }
export type TType = { key: string; label: string; textColor?: string }
export type TDoc = { userId: string; date: string; slots?: { type?: string; label?: string }[] }

export type PGroup = 'office' | 'home' | 'away' | 'leave' | 'other'
export const PGROUPS: PGroup[] = ['office', 'home', 'away', 'leave', 'other']
export const PGROUP_META: Record<PGroup, { label: string; short: string; token: string }> = {
  office: { label: 'WFO', short: 'WFO', token: 'var(--pg-office)' },
  home: { label: 'WFH', short: 'WFH', token: 'var(--pg-home)' },
  away: { label: 'Dinas · Izin', short: 'Dinas/Izin', token: 'var(--pg-away)' },
  leave: { label: 'Cuti · Sakit', short: 'Cuti/Sakit', token: 'var(--pg-leave)' },
  other: { label: 'Lainnya', short: 'Lainnya', token: 'var(--pg-other)' },
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
export const isMonthKey = (s: unknown): s is string => typeof s === 'string' && MONTH_RE.test(s)

export const isHolidayType = (t: { key?: string; label?: string } | undefined | null) =>
  !!t && (/libur|holiday/i.test(String(t.key || '')) || /libur|holiday/i.test(String(t.label || '')))

/** Kelompok kategori dari tipe presensi. Urutan cek penting: "Izin / Meeting Luar Kantor" ≠ WFO. Libur → null. */
export function groupOfType(t: { key?: string; label?: string } | undefined | null): PGroup | null {
  if (!t) return 'other'
  if (isHolidayType(t)) return null
  const s = `${t.key || ''} ${t.label || ''}`.toLowerCase()
  if (/dinas|izin|ijin|meeting|luar kota|travel|perjalanan/.test(s)) return 'away'
  if (/cuti|sakit|leave|sick/.test(s)) return 'leave'
  if (/wfh|rumah|home|remote/.test(s)) return 'home'
  if (/wfo|kantor|office|onsite/.test(s)) return 'office'
  return 'other'
}
/** Keterangan kecil di dalam blok gabungan: tampil hanya bila bukan tipe "utama" blok itu. */
function subLabel(g: PGroup, t: { key?: string; label?: string }): string | undefined {
  const s = `${t.key || ''} ${t.label || ''}`.toLowerCase()
  if (g === 'away' && !/dinas|luar kota|travel|perjalanan/.test(s)) return /meeting/.test(s) && !/izin|ijin/.test(s) ? 'Meeting' : 'Izin'
  if (g === 'leave' && /sakit|sick/.test(s)) return 'Sakit'
  if (g === 'other') return String(t.label || t.key || '')
  return undefined
}

const words = (name: string) => String(name || '').trim().split(/\s+/).filter(Boolean)

/** Nama tampilan pendek & unik: nama depan; bila bentrok tambah inisial kata kedua ("Dwi B."), lalu nama lengkap. */
export function shortNames(team: TMember[]): Map<string, string> {
  const out = new Map<string, string>()
  const first = (m: TMember) => words(m.name)[0] || '—'
  const count = new Map<string, number>()
  team.forEach(m => count.set(first(m).toLowerCase(), (count.get(first(m).toLowerCase()) || 0) + 1))
  const used = new Set<string>()
  for (const m of team) {
    const w = words(m.name)
    let s = first(m)
    if ((count.get(s.toLowerCase()) || 0) > 1 && w[1]) s = `${w[0]} ${w[1][0].toUpperCase()}.`
    if (used.has(s.toLowerCase())) s = w.join(' ') || s
    let k = s, n = 2
    while (used.has(k.toLowerCase())) k = `${s} ${n++}`
    used.add(k.toLowerCase()); out.set(String(m.id), k)
  }
  return out
}

/** Inisial 2 huruf yang unik di dalam tim (mis. Erly Fitrianti=EF, Erwin Harry=EH). */
export function memberInitials(team: TMember[]): Map<string, string> {
  const out = new Map<string, string>(); const used = new Set<string>()
  const candidates = (name: string): string[] => {
    const w = words(name).map(x => x.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean)
    if (!w.length) return ['?']
    const a = w[0], last = w[w.length - 1], c: string[] = []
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
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const dowMon = (iso: string) => (new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7   // 0=Sen … 6=Min
export const addDaysIso = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
/** Senin dari pekan yang memuat `iso`. */
export const mondayOf = (iso: string) => addDaysIso(iso, -dowMon(iso))

export type LanePerson = { id: string; name: string; short: string; sub?: string }
export type Lane = { key: PGroup; people: LanePerson[] }
export type TDay = {
  date: string; day: number; dow: number                 // dow 0=Sen … 6=Min
  weekend: boolean; today: boolean; future: boolean
  holiday: string | null
  lanes: Lane[]                                          // selalu 4 kelompok utama (+ 'other' bila ada), urutan tetap
  filled: number                                         // jumlah orang unik yang mengisi
  belum: TMember[]                                       // hanya untuk hari kerja s/d hari ini, bukan libur
}

type Idx = { byDate: Map<string, Map<string, Map<PGroup, string | undefined>>>; holidayOn: Map<string, string> }
/** Indeks dokumen: tanggal → userId → (kelompok → sub-label). Data kotor diabaikan. */
function indexDocs(docs: TDoc[] | null | undefined, team: TMember[], types: TType[], inRange: (d: string) => boolean): Idx {
  const typeOf = new Map(types.map(t => [t.key, t]))
  const members = new Set(team.map(t => String(t.id)))
  const byDate: Idx['byDate'] = new Map(); const holidayOn = new Map<string, string>()
  for (const d of Array.isArray(docs) ? docs : []) {
    if (!d || typeof d.date !== 'string' || !DATE_RE.test(d.date) || !inRange(d.date) || !Array.isArray(d.slots)) continue
    for (const s of d.slots) {
      const key = String(s?.type || '').trim()
      if (!key) continue
      const def = typeOf.get(key) || { key, label: s?.label || key }
      const g = groupOfType(def)
      if (g === null) { holidayOn.set(d.date, def.label || 'Hari Libur'); continue }
      const uid = String(d.userId)
      if (!members.has(uid)) continue
      const um = byDate.get(d.date) || new Map(); const gm = um.get(uid) || new Map<PGroup, string | undefined>()
      if (!gm.has(g)) gm.set(g, subLabel(g, def))
      um.set(uid, gm); byDate.set(d.date, um)
    }
  }
  return { byDate, holidayOn }
}

/** Daftar hari sebulan penuh untuk timeline vertikal. `today` = 'YYYY-MM-DD' zona pengguna. */
export function buildTeamDays(opts: { month: string; docs: TDoc[] | null | undefined; team: TMember[]; types: TType[]; today: string }): TDay[] {
  const { month, team, types, today } = opts
  if (!isMonthKey(month)) return []
  const { byDate, holidayOn } = indexDocs(opts.docs, team, types, d => d.startsWith(month))
  const names = shortNames(team)
  const n = daysIn(Number(month.slice(0, 4)), Number(month.slice(5, 7)))
  const out: TDay[] = []
  for (let day = 1; day <= n; day++) {
    const date = `${month}-${pad(day)}`, dow = dowMon(date), weekend = dow >= 5
    const um = byDate.get(date) || new Map<string, Map<PGroup, string | undefined>>()
    const lanes: Lane[] = PGROUPS.map(key => ({ key, people: [] as LanePerson[] }))
    for (const m of team) {
      const gm = um.get(String(m.id)); if (!gm) continue
      for (const [g, sub] of gm) lanes[PGROUPS.indexOf(g)].people.push({ id: String(m.id), name: m.name, short: names.get(String(m.id)) || m.name, ...(sub ? { sub } : {}) })
    }
    if (!lanes[4].people.length) lanes.pop()      // 'Lainnya' hanya bila ada
    const holiday = holidayOn.get(date) || null
    const expected = !weekend && !holiday && date <= today
    out.push({ date, day, dow, weekend, today: date === today, future: date > today, holiday, lanes, filled: um.size, belum: expected ? team.filter(t => !um.has(String(t.id))) : [] })
  }
  return out
}

export type WeekStat = {
  from: string; to: string; workdays: number; slots: number          // slots = anggota × hari kerja (bukan libur)
  pct: Record<PGroup | 'belum', number>                               // 0–100, dijumlah = 100 (bila slots > 0)
  count: Record<PGroup | 'belum', number>                             // orang-hari (bisa pecahan bila 2 kategori sehari)
  days: { date: string; dow: number; holiday: string | null; future: boolean; count: Record<PGroup | 'belum', number> }[]
}
const zero = (): Record<PGroup | 'belum', number> => ({ office: 0, home: 0, away: 0, leave: 0, other: 0, belum: 0 })

/** Komposisi presensi Sen–Jum pekan yang memuat `anyDate`. Orang dgn 2 kategori sehari dihitung ½ + ½. */
export function weekStats(opts: { anyDate: string; docs: TDoc[] | null | undefined; team: TMember[]; types: TType[]; today: string }): WeekStat {
  const from = mondayOf(opts.anyDate), to = addDaysIso(from, 4)
  const { byDate, holidayOn } = indexDocs(opts.docs, opts.team, opts.types, d => d >= from && d <= to)
  const total = zero(); const days: WeekStat['days'] = []
  let workdays = 0
  for (let i = 0; i < 5; i++) {
    const date = addDaysIso(from, i), holiday = holidayOn.get(date) || null
    const c = zero()
    if (!holiday) {
      workdays++
      const um = byDate.get(date) || new Map<string, Map<PGroup, string | undefined>>()
      for (const m of opts.team) {
        const gm = um.get(String(m.id))
        if (!gm || !gm.size) { c.belum++; continue }
        for (const g of gm.keys()) c[g] += 1 / gm.size
      }
      ;(Object.keys(c) as (PGroup | 'belum')[]).forEach(k => { total[k] += c[k] })
    }
    days.push({ date, dow: i, holiday, future: date > opts.today, count: c })
  }
  const slots = workdays * opts.team.length
  const pct = zero()
  if (slots) {
    // pembulatan "largest remainder" supaya total persis 100
    const keys = Object.keys(total) as (PGroup | 'belum')[]
    const raw = keys.map(k => (total[k] / slots) * 100)
    const fl = raw.map(Math.floor); let rest = 100 - fl.reduce((a, b) => a + b, 0)
    raw.map((r, i) => [r - fl[i], i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0 && raw[i] > 0) { fl[i]++; rest-- } })
    keys.forEach((k, i) => { pct[k] = fl[i] })
  }
  return { from, to, workdays, slots, pct, count: total, days }
}

// ── Tampilan Grid (kalender bulanan bulatan inisial) — dipertahankan sebagai opsi tampilan ──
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
