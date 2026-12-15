import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { isFullDaySlot, isDuplicateSlot, duplicateSlotIds, slotsClash } from '../attendanceSlots'

const FD = { startTime: 'fullday', endTime: 'fullday' }

describe('slot presensi', () => {
  it('full day dikenali dari sentinel / jam kosong / flag', () => {
    expect(isFullDaySlot({ type: 'wfo', ...FD })).toBe(true)
    expect(isFullDaySlot({ type: 'wfo' })).toBe(true)
    expect(isFullDaySlot({ type: 'wfo', startTime: '08:00', endTime: '17:00', isFullDay: true })).toBe(true)
    expect(isFullDaySlot({ type: 'wfo', startTime: '08:00', endTime: '12:00' })).toBe(false)
  })
  it('kasus nyata tgl 11: WFO seharian + WFO 08:00 = dobel', () => {
    expect(isDuplicateSlot([{ type: 'wfo', ...FD }], { type: 'wfo', startTime: '08:00', endTime: '17:00' })).toBe(true)
    expect(isDuplicateSlot([{ type: 'wfo', startTime: '08:00', endTime: '17:00' }], { type: 'wfo', ...FD })).toBe(true)
    expect(isDuplicateSlot([{ type: 'WFO' }], { type: 'wfo', isFullDay: true })).toBe(true)
  })
  it('pagi WFO + sore WFO sah; beda tipe sah', () => {
    const ex = [{ type: 'wfo', startTime: '08:00', endTime: '12:00' }]
    expect(isDuplicateSlot(ex, { type: 'wfo', startTime: '12:00', endTime: '17:00' })).toBe(false)
    expect(isDuplicateSlot(ex, { type: 'wfo', startTime: '11:00', endTime: '13:00' })).toBe(true)
    expect(isDuplicateSlot(ex, { type: 'dinas', startTime: '08:00', endTime: '12:00' })).toBe(false)
    expect(isDuplicateSlot([{ type: 'wfo', ...FD }], { type: 'izin', ...FD })).toBe(false)
    expect(isDuplicateSlot([], { type: 'wfo' })).toBe(false)
    expect(isDuplicateSlot(null, { type: 'wfo' })).toBe(false)
  })
  it('duplicateSlotIds menyisakan kemunculan pertama', () => {
    const s = [{ _id: 'a', type: 'wfo', ...FD }, { _id: 'b', type: 'wfo', startTime: '08:00', endTime: '17:00' }, { _id: 'c', type: 'izin', ...FD }, { _id: 'd', type: 'wfo', ...FD }]
    expect(duplicateSlotIds(s)).toEqual(['b', 'd'])
  })
  it('properti: setelah hapus dobel, tak ada slot yang saling bentrok & tiap tipe tetap terwakili', () => {
    const slotArb = fc.oneof(
      fc.record({ _id: fc.uuid(), type: fc.constantFrom('wfo', 'wfh', 'dinas'), startTime: fc.constant('fullday'), endTime: fc.constant('fullday') }),
      fc.record({ _id: fc.uuid(), type: fc.constantFrom('wfo', 'wfh', 'dinas'), startTime: fc.constantFrom('07:00', '08:00', '12:00', '13:00'), endTime: fc.constantFrom('12:00', '15:00', '17:00') }),
    )
    fc.assert(fc.property(fc.array(slotArb, { maxLength: 12 }), slots => {
      const drop = new Set(duplicateSlotIds(slots))
      const kept = slots.filter(s => !drop.has(s._id))
      for (let i = 0; i < kept.length; i++) for (let j = i + 1; j < kept.length; j++) expect(slotsClash(kept[i], kept[j])).toBe(false)
      expect(new Set(kept.map(s => s.type))).toEqual(new Set(slots.map(s => s.type)))
      if (slots.length) expect(drop.has(slots[0]._id)).toBe(false)
    }), { numRuns: 1000 })
  })
})

import { applyActivitySlot, clearActivitySlots, applyManualSlot, resolveDaySlots, slotsOverlap, isActivitySlot } from '../attendanceSlots'

const types = ['wfo', 'wfh', 'dinas', 'izin', 'cuti', 'sakit', 'libur']
const slotArb = fc.record({
  type: fc.constantFrom(...types),
  t: fc.oneof(fc.constant<[string, string]>(['fullday', 'fullday']), fc.tuple(fc.integer({ min: 0, max: 22 }), fc.integer({ min: 1, max: 8 })).map(([h, d]): [string, string] => [`${String(h).padStart(2, '0')}:00`, `${String(Math.min(h + d, 23)).padStart(2, '0')}:00`])),
}).map(({ type, t }) => ({ type, startTime: t[0], endTime: t[1] }))
const noClash = (xs: any[]) => xs.every((a, i) => xs.every((b, j) => i === j || a.type === 'libur' || b.type === 'libur' || !slotsOverlap(a, b)))
const sig = (xs: any[]) => xs.map(s => `${s.type}|${s.startTime}|${s.endTime}`).sort()

describe('status tunggal: aktivitas menimpa presensi', () => {
  it('kasus nyata: Erly WFO seharian, ditag meeting di luar kantor → hanya izin', () => {
    const r = applyActivitySlot([{ _id: 'w', type: 'wfo', ...FD }], { type: 'izin', ...FD, sourceActivityId: 'A1' })
    expect(r.added).toBe(true); expect(r.replaced).toBe(1)
    expect(r.slots.map(s => s.type)).toEqual(['izin'])
    expect(r.slots[0].replaced[0]).toMatchObject({ type: 'wfo' })
  })
  it('dinas luar kota juga menimpa WFH', () => {
    const r = applyActivitySlot([{ type: 'wfh', ...FD }], { type: 'dinas', ...FD, sourceActivityId: 'A2' })
    expect(r.slots.map(s => s.type)).toEqual(['dinas'])
  })
  it('hari tanpa presensi → hanya slot aktivitas', () => {
    expect(applyActivitySlot([], { type: 'izin', ...FD, sourceActivityId: 'A' }).slots).toHaveLength(1)
    expect(applyActivitySlot(undefined, { type: 'izin', ...FD, sourceActivityId: 'A' }).slots).toHaveLength(1)
  })
  it('Cuti/Sakit dilindungi: tidak ditimpa, dilewati', () => {
    for (const t of ['cuti', 'sakit']) {
      const r = applyActivitySlot([{ type: t, ...FD }], { type: 'izin', ...FD, sourceActivityId: 'A' })
      expect(r.added).toBe(false); expect(r.skipped).toBe('leave'); expect(r.slots.map(s => s.type)).toEqual([t])
    }
  })
  it('jam tidak bertumpuk tidak saling menimpa (WFO pagi + meeting sore)', () => {
    const r = applyActivitySlot([{ type: 'wfo', startTime: '08:00', endTime: '12:00' }], { type: 'izin', startTime: '13:00', endTime: '15:00', sourceActivityId: 'A' })
    expect(r.slots.map(s => s.type).sort()).toEqual(['izin', 'wfo'])
  })
  it('meeting jam 13–15 menimpa WFO seharian', () => {
    const r = applyActivitySlot([{ type: 'wfo', ...FD }], { type: 'izin', startTime: '13:00', endTime: '15:00', sourceActivityId: 'A' })
    expect(r.slots.map(s => s.type)).toEqual(['izin'])
  })
  it('aktivitas kedua beda tipe menimpa yang pertama; tipe sama dianggap tertutup', () => {
    const a = applyActivitySlot([], { type: 'izin', ...FD, sourceActivityId: 'A' }).slots
    const b = applyActivitySlot(a, { type: 'dinas', ...FD, sourceActivityId: 'B' })
    expect(b.slots.map(s => s.type)).toEqual(['dinas'])
    const c = applyActivitySlot(a, { type: 'izin', ...FD, sourceActivityId: 'C' })
    expect(c.added).toBe(false); expect(c.skipped).toBe('covered')
  })
  it('hari libur tidak ditimpa dan tidak menimpa', () => {
    const r = applyActivitySlot([{ type: 'libur', ...FD }, { type: 'wfo', ...FD }], { type: 'izin', ...FD, sourceActivityId: 'A' })
    expect(r.slots.map(s => s.type).sort()).toEqual(['izin', 'libur'])
  })
  it('cabut aktivitas memulihkan WFO semula', () => {
    const ap = applyActivitySlot([{ type: 'wfo', ...FD, note: 'n' }], { type: 'izin', ...FD, sourceActivityId: 'A' })
    const back = clearActivitySlots(ap.slots, 'A')
    expect(back).toHaveLength(1); expect(back[0]).toMatchObject({ type: 'wfo', note: 'n' }); expect(isActivitySlot(back[0])).toBe(false)
  })
  it('cabut aktivitas tanpa aktivitas dikenal tak mengubah apa pun; id campur tipe', () => {
    const s = [{ type: 'wfo', ...FD }]
    expect(clearActivitySlots(s, 'zzz')).toEqual(s)
    expect(clearActivitySlots(null, 5 as any)).toEqual([])
  })
  it('pemulihan dibatalkan bila sudah ada status lain di jam itu', () => {
    const ap = applyActivitySlot([{ type: 'wfo', ...FD }], { type: 'izin', ...FD, sourceActivityId: 'A' })
    const withManualLeave = [...ap.slots, { type: 'cuti', startTime: '09:00', endTime: '10:00' }]
    expect(clearActivitySlots(withManualLeave, 'A').map(s => s.type)).toEqual(['cuti'])
  })
  it('manual: menimpa beda tipe, menolak dobel, diblokir aktivitas', () => {
    expect(applyManualSlot([{ type: 'wfo', ...FD }], { type: 'wfh', ...FD })).toMatchObject({ status: 'ok' })
    expect(applyManualSlot([{ type: 'wfo', ...FD }], { type: 'wfh', ...FD }).slots.map(s => s.type)).toEqual(['wfh'])
    expect(applyManualSlot([{ type: 'wfo', ...FD }], { type: 'wfo', ...FD }).status).toBe('duplicate')
    expect(applyManualSlot([{ type: 'izin', ...FD, sourceActivityId: 'A' }], { type: 'wfo', ...FD }).status).toBe('blocked')
    expect(applyManualSlot([{ type: 'wfo', startTime: '08:00', endTime: '12:00' }], { type: 'wfh', startTime: '13:00', endTime: '17:00' }).slots).toHaveLength(2)
  })
  it('resolveDaySlots menyembuhkan data lama (WFO + izin seharian → izin; cuti tetap menang)', () => {
    expect(resolveDaySlots([{ type: 'wfo', ...FD }, { type: 'izin', ...FD, sourceActivityId: 'A' }]).map(s => s.type)).toEqual(['izin'])
    expect(resolveDaySlots([{ type: 'wfo', ...FD }, { type: 'wfh', ...FD }]).map(s => s.type)).toEqual(['wfh'])
    expect(resolveDaySlots([{ type: 'izin', ...FD, sourceActivityId: 'A' }, { type: 'cuti', ...FD }]).map(s => s.type)).toEqual(['cuti'])
    expect(resolveDaySlots([{ type: 'wfo', ...FD }, { type: 'wfo', startTime: '08:00', endTime: '17:00' }])).toHaveLength(1)
    expect(resolveDaySlots(undefined)).toEqual([]); expect(resolveDaySlots([])).toEqual([])
  })
  it('PROPERTI: resolveDaySlots → tak ada tumpang tindih, idempoten, himpunan bagian', () => {
    fc.assert(fc.property(fc.array(slotArb, { maxLength: 8 }), fc.array(fc.boolean(), { maxLength: 8 }), (xs, flags) => {
      const input = xs.map((s, i) => flags[i] ? { ...s, sourceActivityId: 'A' + i } : s)
      const out = resolveDaySlots(input)
      expect(noClash(out)).toBe(true)
      expect(resolveDaySlots(out)).toEqual(out)
      expect(out.every(o => input.includes(o))).toBe(true)
      expect(out.filter(o => o.type === 'libur')).toHaveLength(input.filter(o => o.type === 'libur').length)
    }), { numRuns: 500 })
  })
  it('PROPERTI: dari hari bersih, apply aktivitas → tetap bersih; cabut → kembali persis semula', () => {
    fc.assert(fc.property(fc.array(slotArb, { maxLength: 6 }), slotArb, (xs, a) => {
      const clean = resolveDaySlots(xs)
      const act = { ...a, type: fc.sample(fc.constantFrom('izin', 'dinas'), 1)[0], sourceActivityId: 'ACT' }
      const r = applyActivitySlot(clean, act)
      expect(noClash(r.slots)).toBe(true)
      if (r.added) {
        expect(r.slots.filter(isActivitySlot)).toHaveLength(1)
        expect(sig(clearActivitySlots(r.slots, 'ACT'))).toEqual(sig(clean))
      } else expect(sig(r.slots)).toEqual(sig(clean))
    }), { numRuns: 500 })
  })
  it('PROPERTI: manual tidak pernah menghasilkan tumpang tindih', () => {
    fc.assert(fc.property(fc.array(slotArb, { maxLength: 6 }), slotArb, (xs, s) => {
      const r = applyManualSlot(resolveDaySlots(xs), s)
      expect(noClash(r.slots)).toBe(true)
    }), { numRuns: 500 })
  })
})
