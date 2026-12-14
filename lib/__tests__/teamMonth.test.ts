import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { memberInitials, buildTeamMonth, shiftMonth, monthRange, isMonthKey, isHolidayType, type TMember, type TDoc } from '../teamMonth'

const TEAM: TMember[] = [
  { id: '1', name: 'Erly Fitrianti' }, { id: '2', name: 'Augina Nabighah' }, { id: '3', name: 'Bakhiit Novel' },
  { id: '4', name: 'Fitri Nabila' }, { id: '5', name: 'Felix Rasyada Rafif' }, { id: '6', name: 'Dwi Bagus Harso Wibowo' },
  { id: '7', name: 'Erwin Harry Saputra' }, { id: '8', name: 'Nabila Fithri Azizah' }, { id: '9', name: 'Jaoza Haqquesda' },
]
const TYPES = [
  { key: 'wfo', label: 'WFO', textColor: '#4f8ef7' }, { key: 'wfh', label: 'WFH', textColor: '#a78bfa' },
  { key: 'dinas', label: 'Dinas Luar Kota' }, { key: 'cuti', label: 'Cuti' }, { key: 'sakit', label: 'Sakit' },
  { key: 'libur', label: 'Hari Libur' },
]
const FD = { startTime: 'fullday', endTime: 'fullday' }
const doc = (userId: string, date: string, ...types: string[]): TDoc => ({ userId, date, slots: types.map(type => ({ type, ...FD })) })
const cellOf = (m: ReturnType<typeof buildTeamMonth>, date: string) => m.weeks.flat().find(c => c?.date === date)!

describe('inisial', () => {
  it('2 huruf & unik untuk tim nyata', () => {
    const ini = memberInitials(TEAM)
    expect(ini.get('1')).toBe('EF'); expect(ini.get('7')).toBe('EH')
    expect(ini.get('4')).toBe('FN'); expect(ini.get('5')).toBe('FR')
    expect(new Set(ini.values()).size).toBe(TEAM.length)
  })
  it('nama bentrok / satu kata / kosong tetap unik', () => {
    const ini = memberInitials([{ id: 'a', name: 'Dwi Bagus' }, { id: 'b', name: 'Dwi Budi' }, { id: 'c', name: 'Dwi' }, { id: 'd', name: '' }, { id: 'e', name: '   ' }])
    expect(new Set(ini.values()).size).toBe(5)
    ini.forEach(v => expect(v.length).toBeLessThanOrEqual(3))
  })
  it('properti: selalu unik & maks 3 karakter', () => {
    fc.assert(fc.property(fc.array(fc.string({ maxLength: 20 }), { maxLength: 30 }), names => {
      const team = names.map((n, i) => ({ id: String(i), name: n }))
      const ini = memberInitials(team)
      expect(ini.size).toBe(team.length)
      expect(new Set(ini.values()).size).toBe(team.length)
    }), { numRuns: 2000 })
  })
})

describe('kalender bulanan tim', () => {
  const today = '2026-12-14'
  it('Des 2026 mulai Selasa; grid 7 kolom; 31 tanggal', () => {
    const m = buildTeamMonth({ month: '2026-12', docs: [], team: TEAM, types: TYPES, today })
    expect(m.weeks.every(w => w.length === 7)).toBe(true)
    expect(m.weeks[0][0]).toBeNull(); expect(m.weeks[0][1]?.date).toBe('2026-12-01')
    expect(m.weeks.flat().filter(Boolean).length).toBe(31)
  })
  it('kasus screenshot 14 Des: 9 terisi → 9 bulatan, tanpa catatan kaki', () => {
    const docs = [doc('1', '2026-12-14', 'wfo'), doc('2', '2026-12-14', 'wfo'), doc('3', '2026-12-14', 'wfo'), doc('4', '2026-12-14', 'wfo'),
      doc('5', '2026-12-14', 'wfo'), doc('6', '2026-12-14', 'wfh'), doc('7', '2026-12-14', 'wfh'), doc('8', '2026-12-14', 'cuti'), doc('9', '2026-12-14', 'cuti')]
    const m = buildTeamMonth({ month: '2026-12', docs, team: TEAM, types: TYPES, today })
    const c = cellOf(m, '2026-12-14')
    expect(c.people.length).toBe(9); expect(c.belum).toEqual([]); expect(c.footnote).toBeNull()
    expect(c.people.map(p => p.types[0])).toEqual(['wfo', 'wfo', 'wfo', 'wfo', 'wfo', 'wfh', 'wfh', 'cuti', 'cuti'])   // dikelompokkan per kategori
    expect(c.today).toBe(true)
  })
  it('yang belum isi tidak masuk sel, masuk catatan kaki bernomor urut', () => {
    const docs = [doc('1', '2026-12-01', 'wfo'), doc('2', '2026-12-02', 'wfh')]
    const m = buildTeamMonth({ month: '2026-12', docs, team: TEAM, types: TYPES, today: '2026-12-02' })
    const c1 = cellOf(m, '2026-12-01'), c2 = cellOf(m, '2026-12-02')
    expect(c1.people.map(p => p.id)).toEqual(['1']); expect(c1.belum.length).toBe(8); expect(c1.footnote).toBe(1)
    expect(c1.belum.some(b => b.id === '1')).toBe(false)
    expect(c2.footnote).toBe(2)
    expect(m.footnotes.map(f => f.date)).toEqual(['2026-12-01', '2026-12-02'])
  })
  it('akhir pekan, hari libur, dan tanggal mendatang tidak dibuat catatan kaki', () => {
    const docs = [...TEAM.map(t => doc(t.id, '2026-12-25', 'libur')), doc('1', '2026-12-16', 'wfo')]
    const m = buildTeamMonth({ month: '2026-12', docs, team: TEAM, types: TYPES, today: '2026-12-31' })
    expect(cellOf(m, '2026-12-05').footnote).toBeNull()   // Sabtu
    expect(cellOf(m, '2026-12-06').footnote).toBeNull()   // Minggu
    const xmas = cellOf(m, '2026-12-25')
    expect(xmas.holiday).toBe('Hari Libur'); expect(xmas.people).toEqual([]); expect(xmas.footnote).toBeNull()
    const f = buildTeamMonth({ month: '2026-12', docs, team: TEAM, types: TYPES, today: '2026-12-14' })
    expect(cellOf(f, '2026-12-16').future).toBe(true); expect(cellOf(f, '2026-12-16').footnote).toBeNull()
    expect(cellOf(f, '2026-12-16').people.length).toBe(1)  // rencana ke depan tetap tampil
  })
  it('satu orang dua kategori = satu bulatan dengan dua tipe; tipe dobel tidak diulang', () => {
    const m = buildTeamMonth({ month: '2026-12', docs: [doc('3', '2026-12-14', 'dinas', 'wfo', 'wfo'), doc('3', '2026-12-14', 'wfo')], team: TEAM, types: TYPES, today })
    const c = cellOf(m, '2026-12-14')
    expect(c.people.length).toBe(1); expect(c.people[0].types).toEqual(['wfo', 'dinas'])
  })
  it('data kotor diabaikan: user bukan anggota, slot tanpa tipe, tanggal di luar bulan, docs null', () => {
    const docs: any[] = [doc('999', '2026-12-14', 'wfo'), { userId: '1', date: '2026-12-14', slots: [{}, { type: '' }, null] }, doc('2', '2026-11-30', 'wfo'), null, { userId: '3' }]
    const m = buildTeamMonth({ month: '2026-12', docs, team: TEAM, types: TYPES, today })
    expect(cellOf(m, '2026-12-14').people).toEqual([])
    expect(buildTeamMonth({ month: '2026-12', docs: null, team: TEAM, types: TYPES, today }).weeks.length).toBeGreaterThan(0)
  })
  it('tipe tak dikenal tetap ditampilkan (bukan hilang)', () => {
    const m = buildTeamMonth({ month: '2026-12', docs: [doc('1', '2026-12-14', 'training')], team: TEAM, types: TYPES, today })
    expect(cellOf(m, '2026-12-14').people[0].types).toEqual(['training'])
  })
  it('bulan tidak valid → kosong, tidak melempar', () => {
    for (const bad of ['2026-13', '2026-1', 'abc', '', '2026-00']) expect(buildTeamMonth({ month: bad, docs: [], team: TEAM, types: TYPES, today }).weeks).toEqual([])
  })
  it('Februari kabisat & non-kabisat', () => {
    expect(buildTeamMonth({ month: '2028-02', docs: [], team: [], types: TYPES, today }).weeks.flat().filter(Boolean).length).toBe(29)
    expect(buildTeamMonth({ month: '2027-02', docs: [], team: [], types: TYPES, today }).weeks.flat().filter(Boolean).length).toBe(28)
  })
  it('properti: bulatan per sel ≤ jumlah anggota & tiap anggota hari kerja lampau ada di sel ATAU catatan kaki (tidak keduanya)', () => {
    const dates = Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`)
    const arb = fc.array(fc.record({ u: fc.constantFrom(...TEAM.map(t => t.id), 'x'), d: fc.constantFrom(...dates), t: fc.constantFrom('wfo', 'wfh', 'dinas', 'cuti', 'sakit', 'libur', '') }), { maxLength: 200 })
    fc.assert(fc.property(arb, rows => {
      const docs = rows.map(r => doc(r.u, r.d, r.t))
      const m = buildTeamMonth({ month: '2026-12', docs, team: TEAM, types: TYPES, today })
      for (const c of m.weeks.flat()) {
        if (!c) continue
        expect(c.people.length).toBeLessThanOrEqual(TEAM.length)
        expect(new Set(c.people.map(p => p.id)).size).toBe(c.people.length)
        const ids = new Set(c.people.map(p => p.id))
        c.belum.forEach(b => expect(ids.has(b.id)).toBe(false))
        if (!c.weekend && !c.holiday && c.date <= today) expect(c.people.length + c.belum.length).toBe(TEAM.length)
        else expect(c.belum.length).toBe(0)
      }
      m.footnotes.forEach((f, i) => expect(f.n).toBe(i + 1))
    }), { numRuns: 1500 })
  })
})

describe('helper bulan', () => {
  it('geser & rentang', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01'); expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('bad', 1)).toBe('bad')
    expect(monthRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(monthRange('x')).toBeNull()
    expect(isMonthKey('2026-12')).toBe(true); expect(isMonthKey(202612)).toBe(false)
    expect(isHolidayType({ key: 'libur' })).toBe(true); expect(isHolidayType({ key: 'x', label: 'Holiday' })).toBe(true); expect(isHolidayType(null)).toBe(false)
  })
})
