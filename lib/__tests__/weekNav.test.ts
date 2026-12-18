import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { weekMonday, weekDays, weekMonths, baseMonths, missingMonths, weekRange, weekTitle } from '@/lib/weekNav'

describe('weekNav', () => {
  it('pekan ini, lalu, depan dari Jumat 18 Des 2026', () => {
    expect(weekMonday('2026-12-18', 0)).toBe('2026-12-14')
    expect(weekMonday('2026-12-18', -1)).toBe('2026-12-07')
    expect(weekMonday('2026-12-18', 1)).toBe('2026-12-21')
    expect(weekMonday('2026-12-18', 2)).toBe('2026-12-28')
  })
  it('Minggu dihitung ke pekan Senin sebelumnya', () => {
    expect(weekMonday('2026-12-20', 0)).toBe('2026-12-14')
  })
  it('lima hari kerja Senin–Jumat', () => {
    expect(weekDays('2026-12-28')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'])
  })
  it('pekan lintas tahun menyentuh dua bulan', () => {
    expect(weekMonths('2026-12-28')).toEqual(['2026-12', '2027-01'])
    expect(weekMonths('2026-12-21')).toEqual(['2026-12'])
  })
  it('bulan yang perlu diambil hanya yang belum dimuat', () => {
    const loaded = baseMonths('2026-12-18')
    expect(loaded).toEqual(['2026-12'])
    expect(missingMonths('2026-12-21', loaded)).toEqual([])
    expect(missingMonths('2026-12-28', loaded)).toEqual(['2027-01'])
    expect(missingMonths('2026-11-30', loaded)).toEqual(['2026-11'])
  })
  it('awal bulan: bulan Senin pekan ini ikut dimuat', () => {
    expect(baseMonths('2026-12-02')).toEqual(['2026-11', '2026-12'])
  })
  it('rentang dan judul', () => {
    expect(weekRange('2026-12-14')).toBe('14–18 Des')
    expect(weekRange('2026-12-28')).toBe('28 Des – 1 Jan')
    expect(weekTitle(0)).toBe('Pekan ini')
    expect(weekTitle(-1)).toBe('Pekan lalu')
    expect(weekTitle(1)).toBe('Pekan depan')
    expect(weekTitle(3)).toBeNull()
  })
  it('properti: Senin selalu Senin, geser n lalu -n kembali', () => {
    const day = fc.integer({ min: 0, max: 3650 }).map(n => new Date(Date.UTC(2024, 0, 1) + n * 86400000).toISOString().slice(0, 10))
    fc.assert(fc.property(day, fc.integer({ min: -60, max: 60 }), (iso, off) => {
      const m = weekMonday(iso, off)
      expect(new Date(m + 'T00:00:00Z').getUTCDay()).toBe(1)
      expect(weekMonday(m, -off)).toBe(weekMonday(iso, 0))
      expect(weekMonths(m).length).toBeGreaterThanOrEqual(1)
      expect(weekMonths(m).length).toBeLessThanOrEqual(2)
    }))
  })
})
