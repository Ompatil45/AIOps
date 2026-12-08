import type { Metric, Scenario } from '@/types'

export const scenarios: Record<
  Scenario,
  {
    title: string
    metric: Metric
    magnitude: number
    source: string
    signal: string
    event: string
    alternative: string
    recommendation: string
    steps: string[]
  }
> = {
  bearing_wear: {
    title: 'Bearing wear',
    metric: 'vibration_rms_mm_s',
    magnitude: 5.8,
    source: 'plc',
    signal: 'Vibration RMS rose above its baseline.',
    event: 'Drive controller reported repeated bearing-frequency harmonics.',
    alternative: 'Misalignment at the drive coupling',
    recommendation:
      'Inspect the drive-end bearing during the next planned stop.',
    steps: [
      'Compare vibration spectra against the baseline.',
      'Check lubrication and bearing play.',
      'Run a supervised verification cycle after maintenance.',
    ],
  },
  motor_overload: {
    title: 'Motor overload',
    metric: 'current_a',
    magnitude: 19,
    source: 'plc',
    signal: 'Motor current increased under steady line demand.',
    event: 'Drive protection reported sustained overload.',
    alternative: 'Incorrect load configuration',
    recommendation: 'Schedule an inspection of the drive and downstream load.',
    steps: [
      'Review the load profile.',
      'Inspect the driven equipment.',
      'Verify current after maintenance.',
    ],
  },
  network_degradation: {
    title: 'Network degradation',
    metric: 'vibration_rms_mm_s',
    magnitude: 2.3,
    source: 'network',
    signal: 'Telemetry arrived late or was missing.',
    event: 'Gateway reported retransmits and a sharp RSSI drop.',
    alternative: 'Intermittent gateway power',
    recommendation: 'Inspect gateway connectivity and signal quality.',
    steps: [
      'Review broker and gateway timestamps.',
      'Inspect the gateway link and antenna.',
      'Confirm packet delivery has recovered.',
    ],
  },
  bad_deployment: {
    title: 'Bad deployment',
    metric: 'current_a',
    magnitude: 17,
    source: 'deployment',
    signal: 'Current oscillation began after a software release.',
    event: 'New controller profile applied; SCADA retries exceeded policy.',
    alternative: 'Controller configuration mismatch',
    recommendation:
      'Review the deployment and validate a rollback in the test environment.',
    steps: [
      'Compare the current and prior controller profiles.',
      'Audit the release logs.',
      'Verify stable behavior on the validated profile.',
    ],
  },
  sensor_fault: {
    title: 'Sensor fault',
    metric: 'temperature_c',
    magnitude: 72,
    source: 'stm32',
    signal: 'Temperature samples flatlined at an implausible value.',
    event: 'The edge device flagged an out-of-range sensor channel.',
    alternative: 'Loose sensor connection',
    recommendation:
      'Confirm the readings with a calibrated instrument and inspect the channel.',
    steps: [
      'Compare against a second sensor.',
      'Inspect cabling and calibration.',
      'Validate normal readings after service.',
    ],
  },
  abnormal_noise: {
    title: 'Abnormal machine noise',
    metric: 'acoustic_db',
    magnitude: 30,
    source: 'plc',
    signal: 'Machine noise rose above the acoustic limit.',
    event: 'The PLC reported repeated drive resonance during the cycle.',
    alternative: 'Loose housing near the drive',
    recommendation:
      'Compare the sound with the healthy baseline and inspect the drive housing during a scheduled stop.',
    steps: [
      'Review the sound trend for repeated peaks.',
      'Inspect drive mounts and housing for loose parts.',
      'Verify the sound level after service.',
    ],
  },
  pressure_surge: {
    title: 'Pressure surge',
    metric: 'pressure_kpa',
    magnitude: 200,
    source: 'scada',
    signal: 'Hydraulic pressure rose above the configured limit.',
    event: 'SCADA reported an abnormal pressure regulator response.',
    alternative: 'Restriction in the hydraulic circuit',
    recommendation:
      'Schedule inspection of the hydraulic regulator and pressure sensor.',
    steps: [
      'Review the pressure trend and controller timestamps.',
      'Inspect the regulator and hydraulic circuit.',
      'Verify the pressure trend after service.',
    ],
  },
  proximity_obstruction: {
    title: 'Proximity obstruction',
    metric: 'proximity_mm',
    magnitude: -16,
    source: 'plc',
    signal: 'The measured clearance fell below the minimum.',
    event: 'The PLC reported an unexpected object in the monitored clearance.',
    alternative: 'Position sensor alignment error',
    recommendation:
      'Inspect the monitored area and confirm the proximity sensor alignment.',
    steps: [
      'Compare the distance readings with the expected machine cycle.',
      'Inspect the monitored clearance.',
      'Verify the reading after the area is cleared.',
    ],
  },
  excessive_strain: {
    title: 'Excessive strain',
    metric: 'strain_ue',
    magnitude: 170,
    source: 'stm32',
    signal: 'Measured deformation rose above the configured limit.',
    event:
      'The edge monitor reported elevated strain during successive load cycles.',
    alternative: 'Strain gauge calibration drift',
    recommendation:
      'Review recent load cycles and inspect the monitored frame during planned maintenance.',
    steps: [
      'Compare strain with the operating load.',
      'Inspect the structure and gauge attachment.',
      'Verify the gauge baseline after inspection.',
    ],
  },
  cooling_failure: {
    title: 'Cooling failure',
    metric: 'temperature_c',
    magnitude: 34,
    source: 'scada',
    signal: 'Temperature climbed despite steady motor current.',
    event: 'Cooling controller reported low flow and missed response.',
    alternative: 'Blocked airflow around the enclosure',
    recommendation: 'Inspect coolant flow before the next production shift.',
    steps: [
      'Check coolant flow and controller alarms.',
      'Inspect the filter and fan.',
      'Confirm temperatures stabilize after service.',
    ],
  },
}
