'use client'
// Pemilih pekan (‹ Pekan ini ›) + pengambil data presensi untuk pekan yang dipilih.
// Dashboard hanya memuat bulan pekan ini; pekan lain mengambil bulannya sendiri lewat cachedFetch (dedupe + TTL).
import { useEffect, useState } from 'react'
import { cachedFetch } from '@/lib/fetchCache'
import { Icon } from '@/components/ui'
import { baseMonths, missingMonths, weekMonday, weekRange, weekTitle } from '@/lib/weekNav'

export function useWeekAtt<T>(baseAtt: T[] | null | undefined, todayIso: string, offset: number) {
  const monday = weekMonday(todayIso, offset)
  const key = missingMonths(monday, baseMonths(todayIso)).join(',')
  const [extra, setExtra] = useState<{ key: string; docs: T[] } | null>(null)
  useEffect(() => {
    if (!key) return
    let alive = true
    Promise.all(key.split(',').map(m => cachedFetch(`/api/attendance?month=${m}`).then(r => (r?.data ?? []) as T[]).catch(() => [] as T[])))
      .then(parts => { if (alive) setExtra({ key, docs: parts.flat() }) })
    return () => { alive = false }
  }, [key])
  const ready = !key || extra?.key === key
  const att = key && extra?.key === key ? [...(baseAtt || []), ...extra.docs] : (baseAtt || [])
  return { monday, att, loading: !ready }
}

export function WeekPager({ offset, onChange, monday, loading }: { offset: number; onChange: (n: number) => void; monday: string; loading?: boolean }) {
  const title = weekTitle(offset)
  return (
    <div className="wk-pager" role="group" aria-label="Pilih pekan">
      <button type="button" aria-label="Pekan sebelumnya" onClick={() => onChange(offset - 1)}><Icon name="chev" size={16} stroke={2.4} style={{ transform: 'rotate(90deg)' }} /></button>
      <span className="lbl" aria-live="polite" aria-busy={loading || undefined}>
        {title && <b>{title}</b>}<small>{weekRange(monday)}</small>
      </span>
      <button type="button" aria-label="Pekan berikutnya" onClick={() => onChange(offset + 1)}><Icon name="chev" size={16} stroke={2.4} style={{ transform: 'rotate(-90deg)' }} /></button>
      {offset !== 0 && <button type="button" className="now" onClick={() => onChange(0)}>Kini</button>}
    </div>
  )
}
