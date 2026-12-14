'use client'
// Presensi › Tim › Bulan — timeline harian vertikal ala Structured ("Presence Tones").
// Tiap hari: kapsul tanggal + rel, lalu 4 blok kategori (WFO · WFH · Dinas/Izin · Cuti/Sakit) berisi nama.
import { useEffect, useMemo, useRef } from 'react'
import { Icon } from '@/components/ui'
import { buildTeamDays, shiftMonth, PGROUP_META, type TDoc, type TMember, type TType, type TDay } from '@/lib/teamMonth'

const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember']
const HARI = ['Sen','Sel','Rab','Kam','Jum','Sab','Min']
const HARI_PANJANG = ['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu']

function DayRow({ d, onOpen, total }: { d: TDay; onOpen: (date: string) => void; total: number }) {
  const empty = d.filled === 0
  const compact = empty && (d.weekend || d.future || !!d.holiday)
  const label = `${HARI_PANJANG[d.dow]}, ${d.day} ${BULAN[Number(d.date.slice(5, 7)) - 1]}`
  return (
    <li className={`ptl-day${d.today ? ' today' : ''}${d.weekend ? ' we' : ''}${d.future ? ' future' : ''}${compact ? ' compact' : ''}`} data-date={d.date} aria-current={d.today ? 'date' : undefined}>
      <button type="button" className="ptl-date" onClick={() => onOpen(d.date)} aria-label={`${label}: buka detail hari`}>
        <small>{HARI[d.dow]}</small><b>{d.day}</b>
      </button>
      <span className="ptl-rail" aria-hidden="true" />
      <div className="ptl-body">
        <div className="ptl-head">
          <span className="ptl-title">{d.today ? <><b>Hari ini</b> · {HARI_PANJANG[d.dow]}</> : HARI_PANJANG[d.dow]}</span>
          {d.holiday && <span className="ptl-hol">{d.holiday}</span>}
          {!compact && !d.weekend && !d.holiday && <span className="ptl-count">{d.filled}/{total} terisi</span>}
        </div>
        {compact ? (
          <span className="ptl-quiet">{d.holiday ? 'Tidak ada presensi' : d.weekend ? 'Akhir pekan' : 'Belum ada rencana'}</span>
        ) : (
          <div className="ptl-lanes">
            {d.lanes.map(l => {
              const meta = PGROUP_META[l.key]
              return (
                <section key={l.key} className={`ptl-lane pg-${l.key}${l.people.length ? '' : ' empty'}`} aria-label={`${meta.label}: ${l.people.length} orang`}>
                  <header><span>{meta.label}</span><b>{l.people.length}</b></header>
                  {l.people.length > 0
                    ? <ul>{l.people.map(p => <li key={p.id} title={p.name}>{p.short}{p.sub && <em>{p.sub}</em>}</li>)}</ul>
                    : <span className="ptl-none">—</span>}
                </section>
              )
            })}
          </div>
        )}
        {d.belum.length > 0 && (
          <p className="ptl-belum"><span>Belum isi · {d.belum.length}</span>{d.belum.map(b => b.name.split(/\s+/)[0]).join(', ')}</p>
        )}
      </div>
    </li>
  )
}

export default function TeamMonthView({ month, setMonth, docs, team, attTypes, today, onPickDate, modeSwitch }: {
  month: string; setMonth: (m: string) => void; docs: TDoc[] | null; team: TMember[]; attTypes: TType[]
  today: string; onPickDate: (date: string) => void; modeSwitch: React.ReactNode
}) {
  const types = useMemo(() => attTypes.map(t => ({ key: t.key, label: t.label })), [attTypes])
  const days = useMemo(() => buildTeamDays({ month, docs, team, types, today }), [month, docs, team, types, today])
  const label = `${BULAN[Number(month.slice(5, 7)) - 1] || ''} ${month.slice(0, 4)}`
  const thisMonth = today.slice(0, 7)
  const listRef = useRef<HTMLOListElement>(null)
  const missingDays = days.filter(d => d.belum.length).length

  // Bulan berjalan: gulir ke "hari ini" sekali saat data siap (seperti Structured membuka hari aktif).
  const scrolled = useRef('')
  useEffect(() => {
    if (docs === null || month !== thisMonth || scrolled.current === month) return
    scrolled.current = month
    const el = listRef.current?.querySelector<HTMLElement>('.ptl-day.today')
    if (el && el.getBoundingClientRect().top > window.innerHeight * 0.6) el.scrollIntoView({ block: 'center' })
  }, [docs, month, thisMonth])

  return (
    <div className="au-col" style={{ gap: 14, maxWidth: 1100 }}>
      <section className="au-card ptl-bar">
        {modeSwitch}
        <div className="au-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className="btn btn-icon" aria-label="Bulan sebelumnya"><Icon name="left" size={18} /></button>
          <b className="ptl-month" aria-live="polite">{label}</b>
          <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} className="btn btn-icon" aria-label="Bulan berikutnya"><Icon name="right" size={18} /></button>
        </div>
        <button type="button" onClick={() => setMonth(thisMonth)} className="btn" disabled={month === thisMonth}>Bulan ini</button>
        <ul className="ptl-legend" aria-label="Keterangan warna">
          {(['office', 'home', 'away', 'leave'] as const).map(k => <li key={k} className={`pg-${k}`}><i />{PGROUP_META[k].label}</li>)}
        </ul>
      </section>

      <section className="au-card ptl-card" aria-busy={docs === null} aria-label={`Presensi tim ${label}`}>
        {docs === null
          ? <div className="au-col" style={{ gap: 12 }}>{[0, 1, 2, 3].map(i => <div key={i} className="au-skel" style={{ height: 92, borderRadius: 18 }} />)}</div>
          : <ol className="ptl-list" ref={listRef}>{days.map(d => <DayRow key={d.date} d={d} onOpen={onPickDate} total={team.length} />)}</ol>}
      </section>

      {docs !== null && (
        <p className="au-xs au-muted" style={{ margin: '0 4px' }}>
          {missingDays ? `${missingDays} hari kerja masih ada yang belum isi.` : 'Semua hari kerja sampai hari ini sudah terisi lengkap.'} “Belum isi” hanya dihitung untuk hari kerja sampai hari ini, di luar hari libur. Ketuk tanggal untuk detail.
        </p>
      )}
    </div>
  )
}
