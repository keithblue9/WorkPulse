'use client'
import { useMemo } from 'react'
import { Icon } from '@/components/ui'
import { buildTeamMonth, memberInitials, shiftMonth, isHolidayType, type TDoc, type TMember, type TType } from '@/lib/teamMonth'

const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember']
const HARI = ['Sen','Sel','Rab','Kam','Jum','Sab','Min']
const HARI_PANJANG = ['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu']
const FALLBACK = '#8C89A6'

/** Teks hitam/putih yang terbaca di atas warna kategori (hex). */
function inkOn(hex?: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || '').trim())
  if (!m) return '#fff'
  let h = m[1]; if (h.length === 3) h = h.split('').map(c => c + c).join('')
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return L > 0.42 ? '#14121f' : '#fff'
}

export default function TeamMonthGrid({ month, setMonth, docs, team, attTypes, today, onPickDate, modeSwitch }: {
  month: string; setMonth: (m: string) => void; docs: TDoc[] | null; team: TMember[]; attTypes: TType[]
  today: string; onPickDate: (date: string) => void; modeSwitch: React.ReactNode
}) {
  const types = useMemo(() => attTypes.map(t => ({ key: t.key, label: t.label, textColor: t.textColor })), [attTypes])
  const cal = useMemo(() => buildTeamMonth({ month, docs, team, types, today }), [month, docs, team, types, today])
  const initials = useMemo(() => memberInitials(team), [team])
  const colorOf = (k: string) => types.find(t => t.key === k)?.textColor || FALLBACK
  const labelOf = (k: string) => types.find(t => t.key === k)?.label || k
  const legend = types.filter(t => !isHolidayType(t))
  const label = `${BULAN[Number(month.slice(5, 7)) - 1] || ''} ${month.slice(0, 4)}`
  const thisMonth = today.slice(0, 7)
  const dayName = (date: string) => { const c = cal.weeks.flat().find(x => x?.date === date); return c ? `${HARI_PANJANG[c.dow]}, ${c.day} ${BULAN[Number(month.slice(5, 7)) - 1]}` : date }

  return (
    <div className="au-col" style={{ gap: 14, maxWidth: 1100 }}>
      <section className="au-card" style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, padding: 14 }}>
        {modeSwitch}
        <div className="au-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className="btn btn-icon" aria-label="Bulan sebelumnya"><Icon name="left" size={18} /></button>
          <b style={{ minWidth: 132, textAlign: 'center', font: '700 16px var(--disp)', whiteSpace: 'nowrap' }} aria-live="polite">{label}</b>
          <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} className="btn btn-icon" aria-label="Bulan berikutnya"><Icon name="right" size={18} /></button>
        </div>
        <button type="button" onClick={() => setMonth(thisMonth)} className="btn" disabled={month === thisMonth}>Bulan ini</button>
        <ul className="tm-legend" aria-label="Keterangan warna">
          {legend.map(t => <li key={t.key}><i style={{ background: t.textColor || FALLBACK }} />{t.label}</li>)}
        </ul>
      </section>

      <section className="au-card tm-card" aria-busy={docs === null}>
        <div className="tm-head" aria-hidden="true">{HARI.map((d, i) => <span key={d} className={i >= 5 ? 'we' : undefined}>{d}</span>)}</div>
        {docs === null ? <div className="au-skel" style={{ height: 420, borderRadius: 16 }} /> : (
          <div className="tm-grid" aria-label={`Presensi tim ${label}`}>
            {cal.weeks.map((w, wi) => (
              <div key={wi} className="tm-row">
                {w.map((c, ci) => c === null ? <div key={ci} className="tm-cell tm-empty" aria-hidden="true" /> : (
                  <button key={c.date} type="button" onClick={() => onPickDate(c.date)}
                    className={`tm-cell${c.weekend ? ' we' : ''}${c.today ? ' today' : ''}${c.future ? ' future' : ''}${c.holiday ? ' hol' : ''}`}
                    aria-label={`${dayName(c.date)}. ${c.holiday ? c.holiday + '. ' : ''}${c.people.length} terisi${c.belum.length ? `, ${c.belum.length} belum isi (catatan ${c.footnote})` : ''}. Buka detail hari.`}>
                    <span className="tm-top">
                      <span className="tm-day">{c.day}</span>
                      {c.footnote !== null && <sup className="tm-fn" title={`${c.belum.length} belum isi`}>{c.footnote}</sup>}
                    </span>
                    {c.holiday && <span className="tm-hol" title={c.holiday}>{c.holiday}</span>}
                    {c.people.length > 0 && (
                      <span className="tm-dots" style={{ ["--cols" as string]: Math.ceil(c.people.length / 5) }}>
                        {c.people.map(p => {
                          const cols = p.types.map(colorOf)
                          const bg = cols.length > 1 ? `linear-gradient(90deg, ${cols[0]} 50%, ${cols[1]} 50%)` : cols[0]
                          return <span key={p.id} className="tm-dot" style={{ background: bg, color: inkOn(cols[0]) }}
                            title={`${p.name} · ${p.types.map(labelOf).join(' + ')}`}><span>{p.initials}</span></span>
                        })}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>

      {docs !== null && (
        <section className="au-card" style={{ borderStyle: 'dashed', gap: 10 }}>
          <div className="au-row au-between au-wrap" style={{ gap: 8 }}>
            <b>Catatan · belum isi presensi</b>
            <span className={`au-pill ${cal.footnotes.length ? 'p-warn' : 'p-ok'}`}>{cal.footnotes.length} hari kerja</span>
          </div>
          {cal.footnotes.length === 0
            ? <span className="au-small" style={{ color: 'var(--ok)', fontWeight: 600 }}>Semua hari kerja sampai hari ini sudah terisi lengkap.</span>
            : <ol className="tm-fns">
                {cal.footnotes.map(f => (
                  <li key={f.n}>
                    <button type="button" className="tm-fnrow" onClick={() => onPickDate(f.date)}>
                      <sup className="tm-fn">{f.n}</sup>
                      <b>{dayName(f.date)}</b>
                      <span className="au-muted">· {f.names.length} orang:</span>
                      <span className="tm-names">{f.names.join(', ')}</span>
                    </button>
                  </li>
                ))}
              </ol>}
          <span className="au-xs au-muted">Hanya hari kerja (Sen–Jum) sampai hari ini, di luar hari libur. Ketuk tanggal untuk melihat detail per hari.</span>
        </section>
      )}

      {team.length > 0 && (
        <details className="au-card tm-key">
          <summary className="lbl" style={{ cursor: 'pointer' }}>Inisial anggota ({team.length})</summary>
          <ul>{team.map(m => <li key={m.id}><span className="tm-dot k"><span>{initials.get(String(m.id))}</span></span>{m.name}</li>)}</ul>
        </details>
      )}
    </div>
  )
}
