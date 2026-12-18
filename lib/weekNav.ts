// Navigasi pekan untuk tampilan presensi di dashboard (widget & "Fokus saya").
// Fungsi murni: tanggal 'YYYY-MM-DD' (UTC), tanpa zona waktu.
import { addDaysIso, mondayOf } from '@/lib/teamMonth'

const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

/** Senin dari pekan ke-`offset` relatif terhadap pekan `todayIso` (0 = pekan ini, -1 = lalu, 1 = depan). */
export const weekMonday = (todayIso: string, offset: number) => addDaysIso(mondayOf(todayIso), 7 * Math.trunc(offset || 0))

/** Lima hari kerja Senin–Jumat. */
export const weekDays = (monday: string) => Array.from({ length: 5 }, (_, i) => addDaysIso(monday, i))

/** Bulan ('YYYY-MM') yang disentuh pekan Senin–Jumat itu (1 atau 2 bulan). */
export const weekMonths = (monday: string) => Array.from(new Set([monday.slice(0, 7), addDaysIso(monday, 4).slice(0, 7)]))

/** Bulan yang sudah dimuat dashboard saat buka: bulan Senin pekan ini + bulan hari ini. */
export const baseMonths = (todayIso: string) => Array.from(new Set([mondayOf(todayIso).slice(0, 7), todayIso.slice(0, 7)]))

/** Bulan yang masih perlu diambil untuk menampilkan pekan `monday`. */
export const missingMonths = (monday: string, loaded: string[]) => weekMonths(monday).filter(m => !loaded.includes(m))

/** Rentang singkat: "15–19 Des", atau "29 Des – 2 Jan" bila lintas bulan. */
export function weekRange(monday: string) {
  const fri = addDaysIso(monday, 4)
  const d = (iso: string) => Number(iso.slice(8)), m = (iso: string) => BLN[Number(iso.slice(5, 7)) - 1]
  return monday.slice(5, 7) === fri.slice(5, 7) ? `${d(monday)}–${d(fri)} ${m(fri)}` : `${d(monday)} ${m(monday)} – ${d(fri)} ${m(fri)}`
}

/** Judul pekan: "Pekan ini" / "Pekan lalu" / "Pekan depan", selebihnya rentang tanggalnya. */
export function weekTitle(offset: number) {
  return offset === 0 ? 'Pekan ini' : offset === -1 ? 'Pekan lalu' : offset === 1 ? 'Pekan depan' : null
}
