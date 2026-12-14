import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { groupPengaju, groupState, toggleGroup, pengajuKey } from '../cashierSelect'

const Q = [
  { _id: 'a1', userId: 'u1', userName: 'Bakhiit Novel', amount: 100000 },
  { _id: 'a2', userId: 'u1', userName: 'Bakhiit Novel', amount: 226500 },
  { _id: 'b1', userId: 'u2', userName: 'Augina Nabighah', amount: '50000' },
  { _id: 'c1', userName: 'Erly Fitrianti', amount: 75000 },
  { _id: 'c2', userName: ' erly fitrianti ', amount: 25000 },
]

describe('kelompok pengaju', () => {
  it('per pengaju, urut nama, subtotal benar', () => {
    const g = groupPengaju(Q)
    expect(g.map(x => x.name)).toEqual(['Augina Nabighah', 'Bakhiit Novel', 'Erly Fitrianti'])
    expect(g[1]).toMatchObject({ ids: ['a1', 'a2'], count: 2, total: 326500 })
    expect(g[0].total).toBe(50000)
    expect(g[2].ids).toEqual(['c1', 'c2'])   // tanpa userId → dicocokkan by nama (abaikan besar-kecil/spasi)
  })
  it('data kotor: tanpa _id diabaikan, id dobel dihitung sekali, nominal tak valid = 0, nama kosong = —', () => {
    const g = groupPengaju([{ _id: '' } as any, { _id: 'x', amount: 'abc' }, { _id: 'x', amount: 5 }, null as any])
    expect(g).toEqual([{ key: 'nm:-', name: '—', ids: ['x'], count: 1, total: 0 }])
    expect(groupPengaju(undefined as any)).toEqual([])
  })
  it('userId sama tapi nama beda tetap satu kelompok', () => {
    expect(pengajuKey({ _id: '1', userId: 'u1', userName: 'A' })).toBe(pengajuKey({ _id: '2', userId: 'u1', userName: 'B' }))
  })
})

describe('centang per nama', () => {
  it('pilih semua item satu nama; nama lain tidak tersentuh', () => {
    const s = toggleGroup(new Set(['b1']), ['a1', 'a2'])
    expect([...s].sort()).toEqual(['a1', 'a2', 'b1'])
  })
  it('sebagian terpilih → centang nama melengkapi; semua terpilih → centang nama melepas', () => {
    expect(groupState(new Set(['a1']), ['a1', 'a2'])).toBe('some')
    const full = toggleGroup(new Set(['a1']), ['a1', 'a2'])
    expect(groupState(full, ['a1', 'a2'])).toBe('all')
    const off = toggleGroup(new Set([...full, 'b1']), ['a1', 'a2'])
    expect([...off]).toEqual(['b1'])
  })
  it('kelompok kosong aman', () => {
    expect(groupState(new Set(['a']), [])).toBe('none')
    expect([...toggleGroup(new Set(['a']), [])]).toEqual(['a'])
  })
  it('properti: toggle 2x mengembalikan keadaan untuk state none/all; tidak pernah mengubah id di luar kelompok', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    fc.assert(fc.property(fc.subarray(ids), fc.subarray(ids, { minLength: 1 }), (sel, grp) => {
      const s0 = new Set(sel)
      const s1 = toggleGroup(s0, grp)
      ids.filter(i => !grp.includes(i)).forEach(i => expect(s1.has(i)).toBe(s0.has(i)))
      expect(['all', 'none']).toContain(groupState(s1, grp))
      const st0 = groupState(s0, grp)
      if (st0 !== 'some') expect([...toggleGroup(s1, grp)].sort()).toEqual([...s0].sort())
    }), { numRuns: 3000 })
  })
})
