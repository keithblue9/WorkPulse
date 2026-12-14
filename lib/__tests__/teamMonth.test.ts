import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import {
  groupOfType, shortNames, memberInitials, buildTeamDays, weekStats, mondayOf, addDaysIso,
  shiftMonth, monthRange, isMonthKey, isHolidayType, PGROUPS, type TMember, type TDoc,
} from '../teamMonth'

const TEAM: TMember[] = [
  { id: '1', name: 'Erly Fitrianti' }, { id: '2', name: 'Augina Nabighah' }, { id: '3', name: 'Bakhiit Novel' },
  { id: '4', name: 'Fitri Nabila' }, { id: '5', name: 'Felix Rasyada Rafif' }, { id: '6', name: 'Dwi Bagus Harso Wibowo' },
  { id: '7', name: 'Erwin Harry Saputra' }, { id: '8', name: 'Nabila Fithri Azizah' }, { id: '9', name: 'Jaoza Haqquesda' },
]
const TYPES = [
  { key: 'wfo', label: 'WFO' }, { key: 'wfh', label: 'WFH' }, { key: 'dinas', label: 'Dinas Luar Kota' },
  { key: 'izin', label: 'Izin / Meeting Luar Kantor' }, { key: 'cuti', label: 'Cuti' }, { key: 'sakit', label: 'Sakit' },
  { key: 'libur', label: 'Hari Libur' },
]
const doc = (userId: string, date: string, ...types: string[]): TDoc => ({ userId, date, slots: types.map(type => ({ type })) })
const T = '2026-12-14'
const dayOf = (days: ReturnType<typeof buildTeamDays>, date: string) => days.find(d => d.date === date)!
const lane = (d: ReturnType<typeof buildTeamDays>[number], k: string) => d.lanes.find(l => l.key === k)!

describe('kelompok kategori', () => {
  it('4 kelompok + libur + lainnya; Izin / Meeting masuk WFO, Dinas hanya Dinas', () => {
    expect(groupOfType({ key: 'wfo', label: 'WFO' })).toBe('office')
    expect(groupOfType({ key: 'wfh', label: 'WFH' })).toBe('home')
    expect(groupOfType({ key: 'izin', label: 'Izin / Meeting Luar Kantor' })).toBe('office')
    expect(groupOfType({ key: 'dinas', label: 'Dinas Luar Kota' })).toBe('away')
    expect(groupOfType({ key: 'cuti', label: 'Cuti' })).toBe('leave')
    expect(groupOfType({ key: 'sakit', label: 'Sakit' })).toBe('leave')
    expect(groupOfType({ key: 'libur', label: 'Hari Libur' })).toBeNull()
    expect(groupOfType({ key: 'training', label: 'Training' })).toBe('other')
    expect(groupOfType(null)).toBe('other')
    expect(isHolidayType({ key: 'x', label: 'Holiday' })).toBe(true)
  })
})

describe('nama pendek', () => {
  it('nama depan; bentrok → inisial kata kedua; selalu unik', () => {
    const n = shortNames(TEAM)
    expect(n.get('1')).toBe('Erly'); expect(n.get('6')).toBe('Dwi')
    const m = shortNames([{ id: 'a', name: 'Dwi Bagus' }, { id: 'b', name: 'Dwi Budi' }, { id: 'c', name: 'Dwi Cahya' }, { id: 'd', name: '' }])
    expect(m.get('a')).toBe('Dwi B.'); expect(m.get('c')).toBe('Dwi C.')
    expect(new Set(m.values()).size).toBe(4)
  })
  it('properti: nama pendek & inisial selalu unik', () => {
    fc.assert(fc.property(fc.array(fc.string({ maxLength: 16 }), { maxLength: 25 }), names => {
      const team = names.map((n, i) => ({ id: String(i), name: n }))
      expect(new Set(shortNames(team).values()).size).toBe(team.length)
      expect(new Set(memberInitials(team).values()).size).toBe(team.length)
    }), { numRuns: 2000 })
  })
})

describe('timeline harian', () => {
  const full = TEAM.map((t, i) => doc(t.id, T, ['wfo', 'wfo', 'wfo', 'wfo', 'wfo', 'wfh', 'wfh', 'cuti', 'cuti'][i]))
  it('31 hari Desember, Senin = dow 0, akhir pekan ditandai', () => {
    const days = buildTeamDays({ month: '2026-12', docs: [], team: TEAM, types: TYPES, today: T })
    expect(days.length).toBe(31)
    expect(dayOf(days, '2026-12-14').dow).toBe(0)
    expect(dayOf(days, '2026-12-19').weekend).toBe(true)
  })
  it('kasus nyata 14 Des: WFO 5 · WFH 2 · Cuti/Sakit 2, urutan blok tetap', () => {
    const d = dayOf(buildTeamDays({ month: '2026-12', docs: full, team: TEAM, types: TYPES, today: T }), T)
    expect(d.lanes.map(l => l.key)).toEqual(['office', 'home', 'away', 'leave'])
    expect(d.lanes.map(l => l.people.length)).toEqual([5, 2, 0, 2])
    expect(lane(d, 'office').people.map(p => p.short)).toEqual(['Erly', 'Augina', 'Bakhiit', 'Fitri', 'Felix'])
    expect(d.filled).toBe(9); expect(d.belum).toEqual([]); expect(d.today).toBe(true)
  })
  it('Izin (di WFO) & Sakit diberi keterangan; Dinas & Cuti tidak', () => {
    const d = dayOf(buildTeamDays({ month: '2026-12', docs: [doc('1', T, 'izin'), doc('2', T, 'dinas'), doc('3', T, 'sakit'), doc('4', T, 'cuti')], team: TEAM, types: TYPES, today: T }), T)
    expect(lane(d, 'office').people.map(p => p.sub)).toEqual(['Izin'])
    expect(lane(d, 'away').people.map(p => p.sub)).toEqual([undefined])
    expect(lane(d, 'leave').people.map(p => p.sub)).toEqual(['Sakit', undefined])
  })
  it('belum isi hanya hari kerja s/d hari ini & bukan libur', () => {
    const docs = [doc('1', '2026-12-01', 'wfo'), ...TEAM.map(t => doc(t.id, '2026-12-25', 'libur')), doc('5', '2026-12-16', 'sakit')]
    const days = buildTeamDays({ month: '2026-12', docs, team: TEAM, types: TYPES, today: T })
    expect(dayOf(days, '2026-12-01').belum.length).toBe(8)
    expect(dayOf(days, '2026-12-05').belum).toEqual([])           // Sabtu
    expect(dayOf(days, '2026-12-16').belum).toEqual([])           // mendatang
    expect(dayOf(days, '2026-12-16').future).toBe(true)
    expect(lane(dayOf(days, '2026-12-16'), 'leave').people.length).toBe(1)
    const xmas = dayOf(buildTeamDays({ month: '2026-12', docs, team: TEAM, types: TYPES, today: '2026-12-31' }), '2026-12-25')
    expect(xmas.holiday).toBe('Hari Libur'); expect(xmas.belum).toEqual([]); expect(xmas.filled).toBe(0)
  })
  it('2 kategori sehari → muncul di 2 blok; tipe dobel tidak diulang; tipe tak dikenal → Lainnya', () => {
    const d = dayOf(buildTeamDays({ month: '2026-12', docs: [doc('3', T, 'wfo', 'dinas', 'wfo'), doc('3', T, 'wfo'), doc('1', T, 'training')], team: TEAM, types: TYPES, today: T }), T)
    expect(lane(d, 'office').people.map(p => p.id)).toEqual(['3'])
    expect(lane(d, 'away').people.map(p => p.id)).toEqual(['3'])
    expect(d.lanes.at(-1)).toMatchObject({ key: 'other', people: [{ id: '1', sub: 'training' }] })
    expect(d.filled).toBe(2)
  })
  it('data kotor diabaikan & tidak melempar', () => {
    const docs: any[] = [null, 'x', { userId: '1' }, { userId: '1', date: '2026-12-14', slots: 'bad' }, { userId: '1', date: '14-12-2026', slots: [{ type: 'wfo' }] },
      { userId: '999', date: T, slots: [{ type: 'wfo' }] }, { userId: '2', date: T, slots: [null, {}, { type: '  ' }] }, doc('2', '2026-11-30', 'wfo')]
    const d = dayOf(buildTeamDays({ month: '2026-12', docs, team: TEAM, types: TYPES, today: T }), T)
    expect(d.filled).toBe(0); expect(d.belum.length).toBe(9)
    expect(buildTeamDays({ month: '2026-12', docs: 'nope' as any, team: TEAM, types: TYPES, today: T }).length).toBe(31)
    for (const bad of ['2026-13', 'abc', '', '2026-1']) expect(buildTeamDays({ month: bad, docs: [], team: TEAM, types: TYPES, today: T })).toEqual([])
  })
  it('properti: tiap anggota hari kerja lampau ada di blok ATAU belum (tidak keduanya); tak ada duplikat per blok', () => {
    const dates = Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`)
    const arb = fc.array(fc.record({ u: fc.constantFrom(...TEAM.map(t => t.id), 'x'), d: fc.constantFrom(...dates), t: fc.constantFrom('wfo', 'wfh', 'dinas', 'izin', 'cuti', 'sakit', 'libur', 'xyz', '') }), { maxLength: 220 })
    fc.assert(fc.property(arb, rows => {
      const days = buildTeamDays({ month: '2026-12', docs: rows.map(r => doc(r.u, r.d, r.t)), team: TEAM, types: TYPES, today: T })
      for (const d of days) {
        const inLanes = new Set(d.lanes.flatMap(l => l.people.map(p => p.id)))
        d.lanes.forEach(l => expect(new Set(l.people.map(p => p.id)).size).toBe(l.people.length))
        expect(inLanes.size).toBe(d.filled)
        d.belum.forEach(b => expect(inLanes.has(b.id)).toBe(false))
        if (!d.weekend && !d.holiday && d.date <= T) expect(d.filled + d.belum.length).toBe(TEAM.length)
        else expect(d.belum.length).toBe(0)
        expect(d.lanes.slice(0, 4).map(l => l.key)).toEqual(PGROUPS.slice(0, 4))
      }
    }), { numRuns: 1500 })
  })
})

describe('statistik pekanan', () => {
  it('Senin pekan & rentang Sen–Jum (lintas bulan)', () => {
    expect(mondayOf('2026-12-14')).toBe('2026-12-14'); expect(mondayOf('2026-12-20')).toBe('2026-12-14')
    expect(mondayOf('2027-01-01')).toBe('2026-12-28')
    const w = weekStats({ anyDate: '2027-01-01', docs: [], team: TEAM, types: TYPES, today: T })
    expect([w.from, w.to]).toEqual(['2026-12-28', '2027-01-01'])
  })
  it('persentase pekan nyata: 5 hari × 9 orang, total tepat 100', () => {
    const plan = ['wfo', 'wfo', 'wfo', 'wfo', 'wfo', 'wfh', 'wfh', 'cuti', 'cuti']
    const docs = [0, 1, 2, 3, 4].flatMap(i => TEAM.map((t, j) => doc(t.id, addDaysIso('2026-12-14', i), plan[j])))
    const w = weekStats({ anyDate: T, docs, team: TEAM, types: TYPES, today: T })
    expect(w.workdays).toBe(5); expect(w.slots).toBe(45)
    expect(w.pct).toMatchObject({ office: 56, home: 22, away: 0, leave: 22, belum: 0 })
    expect(Object.values(w.pct).reduce((a, b) => a + b, 0)).toBe(100)
  })
  it('hari libur tidak dihitung; belum isi = sisa; 2 kategori = ½ + ½', () => {
    const docs = [...TEAM.map(t => doc(t.id, '2026-12-25', 'libur')), doc('1', '2026-12-21', 'wfo', 'dinas')]
    const w = weekStats({ anyDate: '2026-12-23', docs, team: TEAM, types: TYPES, today: '2026-12-31' })
    expect(w.workdays).toBe(4); expect(w.slots).toBe(36)
    expect(w.count.office).toBe(0.5); expect(w.count.away).toBe(0.5); expect(w.count.belum).toBe(35)
    expect(w.days[4].holiday).toBe('Hari Libur')
  })
  it('tim kosong / data kotor → 0%, tidak NaN', () => {
    const w = weekStats({ anyDate: T, docs: null, team: [], types: TYPES, today: T })
    expect(Object.values(w.pct).every(v => v === 0)).toBe(true)
    const w2 = weekStats({ anyDate: T, docs: [null as any, { userId: '1' } as any], team: TEAM, types: TYPES, today: T })
    expect(w2.pct.belum).toBe(100)
  })
  it('properti: persentase bilangan bulat 0–100 dan berjumlah 100', () => {
    const dates = [0, 1, 2, 3, 4, 5, 6].map(i => addDaysIso('2026-12-14', i))
    const arb = fc.array(fc.record({ u: fc.constantFrom(...TEAM.map(t => t.id)), d: fc.constantFrom(...dates), t: fc.array(fc.constantFrom('wfo', 'wfh', 'dinas', 'izin', 'cuti', 'sakit', 'libur', 'x'), { minLength: 1, maxLength: 3 }) }), { maxLength: 120 })
    fc.assert(fc.property(arb, rows => {
      const w = weekStats({ anyDate: T, docs: rows.map(r => doc(r.u, r.d, ...r.t)), team: TEAM, types: TYPES, today: T })
      const v = Object.values(w.pct)
      v.forEach(x => { expect(Number.isInteger(x)).toBe(true); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(100) })
      if (w.slots) expect(v.reduce((a, b) => a + b, 0)).toBe(100)
      const sum = Object.values(w.count).reduce((a, b) => a + b, 0)
      expect(Math.abs(sum - w.slots)).toBeLessThan(1e-9)
    }), { numRuns: 2000 })
  })
})

describe('helper bulan', () => {
  it('geser & rentang', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01'); expect(shiftMonth('2026-01', -1)).toBe('2025-12'); expect(shiftMonth('bad', 1)).toBe('bad')
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' }); expect(monthRange('x')).toBeNull()
    expect(isMonthKey('2026-12')).toBe(true); expect(isMonthKey(202612)).toBe(false)
  })
})
