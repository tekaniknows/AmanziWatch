
export type WaterStatus =
  | 'normal'
  | 'low'
  | 'critical'
  | 'stale'
  | 'unknown'

export type AlertSeverity = 'critical' | 'warning'

export type AlertStatus =
  | 'active'
  | 'acknowledged'
  | 'resolved'

export interface DashboardOverview {
  total_communities: number
  total_tanks: number
  total_capacity_litres: number
  total_sensors: number
  online_sensors: number
  offline_sensors: number
  other_sensor_statuses: number
  active_alerts: number
  critical_alerts: number
  warning_alerts: number
  updated_at: string
}

export interface Community {
  id: string
  name: string
  province: string | null
  location: string | null
  total_tanks: number
  total_capacity_litres: number
  created_at: string
}

export interface Prediction {
  id: number
  tank_id: string
  water_level_percent: number
  remaining_litres: number
  consumption_litres_per_hour: number | null
  estimated_hours_remaining: number | null
  predicted_empty_at: string | null
  model_version: string
  created_at: string
}

export interface Tank {
  id: string
  community_id: string
  community_name: string | null
  province: string | null
  name: string
  location: string | null
  capacity_litres: number
  low_level_threshold: number
  water_level_percent: number | null
  remaining_litres: number | null
  water_status: WaterStatus
  last_reading_at: string | null
  reading_is_fresh: boolean
  total_sensors: number
  online_sensors: number
  offline_sensors: number
  prediction_is_fresh: boolean
  latest_prediction: Prediction | null
  active_alerts: number
  critical_alerts: number
  warning_alerts: number
  created_at: string
  updated_at: string
}

export interface WaterReading {
  id: number
  sensor_id: string
  tank_id: string
  water_level_percent: number
  remaining_litres: number
  recorded_at: string
}

export interface Alert {
  id: string
  tank_id: string
  tank_name: string
  community_id: string
  community_name: string | null
  province: string | null
  alert_type:
    | 'low_water'
    | 'critical_water'
    | 'predicted_shortage'
    | 'potential_leak'
    | 'sensor_offline'
  severity: AlertSeverity
  message: string
  status: AlertStatus
  acknowledged_by: string | null
  acknowledged_at: string | null
  resolved_at: string | null
  created_at: string
}


export interface AlertAcknowledgementResponse {
  success: boolean
  already_acknowledged: boolean
  alert_id: string
  status: 'acknowledged'
  acknowledged_by: string
  acknowledged_at: string
}


export interface RefillRequest {
  previous_level_percent: number
  new_level_percent: number
  notes?: string
}

export interface RefillSummary {
  id: string
  tank_id: string
  tank_name: string
  previous_level_percent: number
  new_level_percent: number
  estimated_litres_added: number
  detection_method: 'automatic' | 'manual'
  recorded_by: string | null
  notes: string | null
  refilled_at: string
  created_at: string
}

export interface RefillHistory extends RefillSummary {
  community_id: string
  community_name: string | null
  province: string | null
}

export interface RefillResponse extends RefillSummary {
  success: boolean
}
