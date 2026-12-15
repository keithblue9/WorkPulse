'use client'
// Presensi › Tim › Bulan — timeline harian vertikal ala Structured ("Presence Tones").
// Tema Aurora. Tiap hari: kapsul tanggal + rel, bar komposisi, lalu 4 kelompok (WFO termasuk Izin · WFH · Dinas · Cuti/Sakit).
// Dua gaya: Kartu (baris bertumpuk, default) dan Lajur (4 persegi). Legenda bisa menyorot satu kategori.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '@/components/ui'
import { buildTeamDays, shiftMonth, PGROUP_META, type PGroup, type TDoc, type TMember, type TType, type TDay } from '@/lib/teamMonth'

const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember']
const HARI = ['Sen','Sel','Rab','Kam','Jum','Sab','Min']
const HARI_PANJANG = ['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu']

const ICONS: Record<PGroup, string> = {
  office: 'M5 21V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v16M14 10h4a1 1 0 0 1 1 1v10M3 21h18M8.5 8h2M8.5 12h2M8.5 16h2',
  home: 'M3 11l9-8 9 8M5 9.5V20h14V9.5M10 20v-5h4v5',
  away: 'M5.5 7h13A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-8A2.5 2.5 0 0 1 5.5 7zM9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 13h18',
  leave: 'M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z',
  other: 'M5 12h.01M12 12h.01M19 12h.01',
}
const Ico = ({ g }: { g: PGroup }) => <svg className="ptl-ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[g]} /></svg>
type Style = 'card' | 'lane'
const initial = (s: string) => (s.trim()[0] || '?').toUpperCase()

/** Persentase dari seluruh anggota tim (sama dengan penyebut "x/total terisi"). */
const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0)

function DayRow({ d, onOpen, total, style, focus }: { d: TDay; onOpen: (date: string) => void; total: number; style: Style; focus: PGroup | null }) {
  const empty = d.filled === 0
  const compact = empty && (d.weekend || d.future || !!d.holiday)
  const label = `${HARI_PANJANG[d.dow]}, ${d.day} ${BULAN[Number(d.date.slice(5, 7)) - 1]}`
  return (
    <li className={`ptl-day${d.holiday ? ' holiday' : ''}${d.today ? ' today' : ''}${d.weekend ? ' we' : ''}${d.future ? ' future' : ''}${compact ? ' compact' : ''}`} data-date={d.date} aria-current={d.today ? 'date' : undefined}>
      <button type="button" className="ptl-date" onClick={() => onOpen(d.date)} aria-label={`${label}: buka detail hari`}>
        <small>{HARI[d.dow]}</small><b>{d.day}</b>
      </button>
      <span className="ptl-rail" aria-hidden="true" />
      <div className="ptl-body">
        <div className="ptl-head">
          <span className="ptl-title">{d.today ? <><b>Hari ini</b> <span className="ptl-tag">{HARI_PANJANG[d.dow]}</span></> : HARI_PANJANG[d.dow]}</span>
          {d.holiday && <span className="ptl-hol">Libur · {d.holiday}</span>}
          {!compact && !d.weekend && !d.holiday && <span className="ptl-count">{d.filled}/{total} terisi</span>}
        </div>
        {compact ? (
          <span className="ptl-quiet">{d.holiday ? 'Tidak ada presensi' : d.weekend ? 'Akhir pekan' : 'Belum ada rencana'}</span>
        ) : (
          <>
            <div className="ptl-mix" role="img" aria-label={d.lanes.filter(l => l.people.length).map(l => `${PGROUP_META[l.key].label} ${l.people.length} (${pct(l.people.length, total)}%)`).concat(d.belum.length ? [`belum isi ${d.belum.length}`] : []).join(', ')}>
              {d.lanes.map(l => l.people.length ? <i key={l.key} className={`pg-${l.key}`} style={{ ['--n' as string]: l.people.length }} /> : null)}
              {d.belum.length > 0 && <i className="b" style={{ ['--n' as string]: d.belum.length }} />}
            </div>
            {style === 'card' ? (
              <div className="ptl-rows">
                {d.lanes.filter(l => l.people.length > 0).map(l => {
                  const meta = PGROUP_META[l.key]
                  return (
                    <section key={l.key} className={`ptl-row pg-${l.key}${focus === l.key ? ' hit' : ''}`} aria-label={`${meta.label}: ${l.people.length} orang, ${pct(l.people.length, total)} persen`}>
                      <span className="ptl-tile"><Ico g={l.key} /></span>
                      <div className="ptl-rl">{meta.label}<small>{l.people.length} <span className="ptl-pct">({pct(l.people.length, total)}%)</span></small></div>
                      <ul className="ptl-chips">{l.people.map(p => <li key={p.id} title={p.name}><i>{initial(p.short)}</i>{p.short}{p.sub && <em>· {p.sub.toLowerCase()}</em>}</li>)}</ul>
                    </section>
                  )
                })}
              </div>
            ) : (
              <div className="ptl-lanes">
                {d.lanes.map(l => {
                  const meta = PGROUP_META[l.key]
                  return (
                    <section key={l.key} className={`ptl-lane pg-${l.key}${l.people.length ? '' : ' empty'}${focus === l.key ? ' hit' : ''}`} aria-label={`${meta.label}: ${l.people.length} orang, ${pct(l.people.length, total)} persen`}>
                      <header><Ico g={l.key} />{meta.label}<b>{l.people.length}<span className="ptl-pct"> ({pct(l.people.length, total)}%)</span></b></header>
                      {l.people.length > 0
                        ? <ul>{l.people.map(p => <li key={p.id} title={p.name}>{p.short}{p.sub && <em>· {p.sub.toLowerCase()}</em>}</li>)}</ul>
                        : <span className="ptl-none">–</span>}
                    </section>
                  )
                })}
              </div>
            )}
          </>
        )}
        {d.belum.length > 0 && (
          <p className="ptl-belum"><span>Belum isi · {d.belum.length}</span>{d.belum.map(b => b.name.split(/\s+/)[0]).join(', ')}</p>
        )}
      </div>
    </li>
  )
}

export default function TeamDaysView({ month, setMonth, docs, team, attTypes, today, onPickDate, modeSwitch }: {
  month: string; setMonth: (m: string) => void; docs: TDoc[] | null; team: TMember[]; attTypes: TType[]
  today: string; onPickDate: (date: string) => void; modeSwitch: React.ReactNode
}) {
  const types = useMemo(() => attTypes.map(t => ({ key: t.key, label: t.label })), [attTypes])
  const days = useMemo(() => buildTeamDays({ month, docs, team, types, today }), [month, docs, team, types, today])
  const label = `${BULAN[Number(month.slice(5, 7)) - 1] || ''} ${month.slice(0, 4)}`
  const thisMonth = today.slice(0, 7)
  const listRef = useRef<HTMLOListElement>(null)
  const [style, setStyle] = useState<Style>('card')
  const [focus, setFocus] = useState<PGroup | null>(null)
  useEffect(() => { try { if (localStorage.getItem('wp.presensi.dayStyle') === 'lane') setStyle('lane') } catch {} }, [])
  const pickStyle = (k: Style) => { setStyle(k); try { localStorage.setItem('wp.presensi.dayStyle', k) } catch {} }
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
        <div className="ptl-seg" role="group" aria-label="Gaya daftar" style={{ marginLeft: 'auto' }}>
          {(['card', 'lane'] as const).map(k => <button key={k} type="button" aria-pressed={style === k} onClick={() => pickStyle(k)}>{k === 'card' ? 'Kartu' : 'Lajur'}</button>)}
        </div>
        <ul className={`ptl-legend${focus ? ' f' : ''}`} aria-label="Sorot kategori">
          {(['office', 'home', 'away', 'leave'] as const).map(k => (
            <li key={k} className={`pg-${k}`}><button type="button" className="ptl-lg" aria-pressed={focus === k} onClick={() => setFocus(f => f === k ? null : k)}><i><Ico g={k} /></i>{PGROUP_META[k].label}</button></li>
          ))}
        </ul>
      </section>

      <section className="au-card ptl-card" aria-busy={docs === null} aria-label={`Presensi tim ${label}`}>
        {docs === null
          ? <div className="au-col" style={{ gap: 12 }}>{[0, 1, 2, 3].map(i => <div key={i} className="au-skel" style={{ height: 92, borderRadius: 18 }} />)}</div>
          : <ol className={`ptl-list${focus ? ' dim' : ''}`} ref={listRef}>{days.map(d => <DayRow key={d.date} d={d} onOpen={onPickDate} total={team.length} style={style} focus={focus} />)}</ol>}
      </section>

      {docs !== null && (
        <p className="au-xs au-muted" style={{ margin: '0 4px' }}>
          {missingDays ? `${missingDays} hari kerja masih ada yang belum isi.` : 'Semua hari kerja sampai hari ini sudah terisi lengkap.'} “Belum isi” hanya dihitung untuk hari kerja sampai hari ini, di luar hari libur. Ketuk tanggal untuk detail.
        </p>
      )}
    </div>
  )
}
