import type { Metric, Settings } from '@/types'

export const metricInfo: Record<Metric, { label: string; unit: string; color: string; digits: number }> = {
  temperature_c: { label: 'Temperature', unit: '°C', color: 'var(--brand)', digits: 1 },
  vibration_rms_mm_s: { label: 'Vibration RMS', unit: 'mm/s', color: 'var(--info)', digits: 2 },
  current_a: { label: 'Current', unit: 'A', color: 'var(--ok)', digits: 1 },
  acoustic_db: { label: 'Acoustic', unit: 'dB', color: 'var(--brand)', digits: 1 },
  pressure_kpa: { label: 'Pressure', unit: 'kPa', color: 'var(--info)', digits: 1 },
  proximity_mm: { label: 'Proximity', unit: 'mm', color: 'var(--ok)', digits: 1 },
  strain_ue: { label: 'Strain', unit: 'µε', color: 'var(--brand)', digits: 1 },
}
export const iso = (ms = Date.now()) => new Date(ms).toISOString()
const clockFormatter = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const dateTimeFormatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
export const clock = (ts: string) => clockFormatter.format(new Date(ts))
export const dateTime = (ts: string) => dateTimeFormatter.format(new Date(ts))
export const percent = (ratio: number) => `${Math.round(ratio * 100)}%`
export const label = (value: string) => value.replaceAll('_', ' ').replace(/^./, (first) => first.toUpperCase())
export function convertMetric(metric: Metric, value: number, units: Settings['units'] = 'metric') {
  if (units !== 'imperial') return value
  if (metric === 'temperature_c') return value * 1.8 + 32
  if (metric === 'pressure_kpa') return value / 6.89476
  if (metric === 'vibration_rms_mm_s' || metric === 'proximity_mm') return value / 25.4
  return value
}
export function metricUnit(metric: Metric, units: Settings['units'] = 'metric') {
  if (units !== 'imperial') return metricInfo[metric].unit
  return { temperature_c: '°F', pressure_kpa: 'psi', vibration_rms_mm_s: 'in/s', proximity_mm: 'in' }[metric as 'temperature_c' | 'pressure_kpa' | 'vibration_rms_mm_s' | 'proximity_mm'] ?? metricInfo[metric].unit
}

