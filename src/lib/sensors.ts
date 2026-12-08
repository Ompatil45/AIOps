export const metricNames = [
  'temperature_c',
  'vibration_rms_mm_s',
  'current_a',
  'acoustic_db',
  'pressure_kpa',
  'proximity_mm',
  'strain_ue',
] as const

type SensorMetric = (typeof metricNames)[number]

export const defaultThresholds: Record<SensorMetric, number> = {
  temperature_c: 82,
  vibration_rms_mm_s: 4.5,
  current_a: 25,
  acoustic_db: 85,
  pressure_kpa: 520,
  proximity_mm: 8,
  strain_ue: 175,
}

export const sensorDescriptions: Record<SensorMetric, string> = {
  temperature_c: 'Machine temperature',
  vibration_rms_mm_s: 'Machine vibration',
  current_a: 'Motor and electrical current',
  acoustic_db: 'Machine sound level',
  pressure_kpa: 'Fluid or air pressure',
  proximity_mm: 'Distance to a nearby object',
  strain_ue: 'Mechanical deformation',
}

export const isMinimumThreshold = (metric: SensorMetric) =>
  metric === 'proximity_mm'

export function crossesThreshold(
  metric: SensorMetric,
  reading: number | null,
  threshold: number,
) {
  if (reading === null) return false
  return isMinimumThreshold(metric)
    ? reading <= threshold
    : reading >= threshold
}
