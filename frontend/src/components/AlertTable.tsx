
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
} from 'lucide-react'

import type { Alert } from '../types'

interface AlertTableProps {
  alerts: Alert[]
  title?: string
  onAcknowledge?: (alertId: string) => Promise<void>
  acknowledgingId?: string | null
}

const alertLabels: Record<Alert['alert_type'], string> = {
  low_water: 'Low water',
  critical_water: 'Critical water level',
  predicted_shortage: 'Predicted shortage',
  potential_leak: 'Potential leakage',
  sensor_offline: 'Sensor offline',
}

export default function AlertTable({
  alerts,
  title = 'Recent Alerts',
  onAcknowledge,
  acknowledgingId,
}: AlertTableProps) {
  return (
    <section className="min-w-0 rounded-2xl border
      border-slate-200 bg-white shadow-sm">

      <div className="flex items-center gap-3
        border-b border-slate-100 p-5">
        <div className="rounded-xl bg-amber-50 p-3
          text-amber-600">
          <Bell size={20} />
        </div>

        <div>
          <h2 className="font-bold text-slate-900">
            {title}
          </h2>
          <p className="text-xs text-slate-500">
            Water and sensor monitoring events
          </p>
        </div>
      </div>

      {alerts.length === 0 ? (
        <div className="flex flex-col items-center
          justify-center gap-3 p-12 text-slate-500">
          <CheckCircle2 size={32} className="text-teal-500" />
          <p className="text-sm">No matching alerts.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px]
            text-left text-sm">

            <thead className="bg-slate-50 text-xs
              uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-4">Alert</th>
                <th className="px-5 py-4">Tank</th>
                <th className="px-5 py-4">Severity</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4">Time</th>
                {onAcknowledge && (
                  <th className="px-5 py-4">Action</th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {alerts.map((alert) => (
                <tr key={alert.id} className="hover:bg-slate-50">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2
                      font-semibold text-slate-800">

                      <AlertTriangle
                        size={16}
                        className={
                          alert.severity === 'critical'
                            ? 'shrink-0 text-red-500'
                            : 'shrink-0 text-amber-500'
                        }
                      />

                      {alertLabels[alert.alert_type]}
                    </div>

                    <p className="mt-1 max-w-xs text-xs
                      leading-relaxed text-slate-500">
                      {alert.message}
                    </p>
                  </td>

                  <td className="px-5 py-4">
                    <p className="font-medium text-slate-700">
                      {alert.tank_name}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {alert.community_name}
                    </p>
                  </td>

                  <td className="px-5 py-4">
                    <span className={`rounded-full px-3 py-1
                      text-xs font-semibold capitalize
                      ${alert.severity === 'critical'
                        ? 'bg-red-50 text-red-700'
                        : 'bg-amber-50 text-amber-700'
                      }`}>
                      {alert.severity}
                    </span>
                  </td>

                  <td className="px-5 py-4">
                    <span className={`rounded-full px-3 py-1
                      text-xs font-semibold capitalize
                      ${alert.status === 'resolved'
                        ? 'bg-emerald-50 text-emerald-700'
                        : alert.status === 'acknowledged'
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-orange-50 text-orange-700'
                      }`}>
                      {alert.status}
                    </span>

                    {alert.acknowledged_at && (
                      <p className="mt-2 text-xs text-slate-500">
                        Acknowledged:{' '}
                        {new Date(
                          alert.acknowledged_at,
                        ).toLocaleString()}
                      </p>
                    )}
                  </td>

                  <td className="whitespace-nowrap
                    px-5 py-4 text-xs text-slate-500">
                    {new Date(alert.created_at).toLocaleString()}
                  </td>

                  {onAcknowledge && (
                    <td className="px-5 py-4">
                      {alert.status === 'active' ? (
                        <button
                          type="button"
                          disabled={Boolean(acknowledgingId)}
                          onClick={() => {
                            void onAcknowledge(alert.id)
                          }}
                          className="inline-flex items-center
                            gap-2 rounded-lg bg-teal-600
                            px-3 py-2 text-xs font-semibold
                            text-white hover:bg-teal-700
                            disabled:cursor-not-allowed
                            disabled:opacity-50"
                        >
                          <CheckCircle2 size={15} />
                          {acknowledgingId === alert.id
                            ? 'Processing...'
                            : 'Acknowledge'}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          No action required
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
