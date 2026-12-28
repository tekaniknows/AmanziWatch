import RefillManager from './RefillManager'

import {
  Droplets,
  MapPin,
  Radio,
  Clock3,
  ArrowUpRight,
} from 'lucide-react'

import type { Tank, WaterStatus } from '../types'

interface TankCardProps {
  tank: Tank
  onSelect: (tankId: string) => void
}

const statusStyles: Record<
  WaterStatus,
  { label: string; badge: string; water: string }
> = {
  normal: {
    label: 'Normal',
    badge: 'bg-emerald-50 text-emerald-700',
    water: 'bg-teal-500',
  },
  low: {
    label: 'Low water',
    badge: 'bg-amber-50 text-amber-700',
    water: 'bg-amber-500',
  },
  critical: {
    label: 'Critical',
    badge: 'bg-red-50 text-red-700',
    water: 'bg-red-500',
  },
  stale: {
    label: 'Stale reading',
    badge: 'bg-slate-100 text-slate-600',
    water: 'bg-slate-400',
  },
  unknown: {
    label: 'Unknown',
    badge: 'bg-slate-100 text-slate-600',
    water: 'bg-slate-300',
  },
}

export default function TankCard({
  tank,
  onSelect,
}: TankCardProps) {
  const status = statusStyles[tank.water_status]

  const level = Math.max(
    0,
    Math.min(100, tank.water_level_percent ?? 0),
  )

  const hours = tank.prediction_is_fresh
    ? tank.latest_prediction?.estimated_hours_remaining
    : null

  return (
    <article className="rounded-2xl border border-slate-200
      bg-white p-5 shadow-sm transition-shadow hover:shadow-md">

      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-900">
            {tank.name}
          </h3>

          <p className="mt-1 flex items-center gap-1
            text-xs text-slate-500">
            <MapPin size={13} />
            {tank.community_name ?? 'Unknown community'}
          </p>
        </div>

        <span className={`rounded-full px-3 py-1
          text-xs font-semibold ${status.badge}`}>
          {status.label}
        </span>
      </div>

      <div className="my-6 flex items-center gap-6">
        <div className="relative h-40 w-24 shrink-0
          overflow-hidden rounded-2xl border-4
          border-slate-200 bg-slate-50">

          <div
            className={`absolute inset-x-0 bottom-0
              transition-all duration-700 ${status.water}`}
            style={{ height: `${level}%` }}
          />

          <div className="absolute inset-0 flex flex-col
            items-center justify-center">
            <span className="rounded-lg bg-white/90
              px-2 py-1 text-lg font-bold text-slate-900">
              {tank.water_level_percent === null
                ? '—'
                : `${level.toFixed(1)}%`}
            </span>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div>
            <p className="text-xs text-slate-500">
              {tank.reading_is_fresh
                ? 'Available water'
                : 'Last known water volume'}
            </p>

            <p className="mt-1 text-xl font-bold
              text-slate-900">
              {tank.remaining_litres === null
                ? '—'
                : `${tank.remaining_litres.toLocaleString()} L`}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              Total capacity
            </p>
            <p className="font-semibold text-slate-700">
              {tank.capacity_litres.toLocaleString()} L
            </p>
          </div>

          <div className="flex items-center gap-2
            text-xs text-slate-500">
            <Droplets size={15} />
            Low threshold: {tank.low_level_threshold}%
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3
        border-t border-slate-100 pt-4">

        <div>
          <p className="flex items-center gap-1
            text-xs text-slate-500">
            <Radio size={14} />
            Sensors online
          </p>
          <p className="mt-1 font-semibold text-slate-800">
            {tank.online_sensors}/{tank.total_sensors}
          </p>
        </div>

        <div>
          <p className="flex items-center gap-1
            text-xs text-slate-500">
            <Clock3 size={14} />
            Estimated time left
          </p>
          <p className="mt-1 font-semibold text-slate-800">
            {hours == null
              ? 'Unavailable'
              : hours === 0
                ? 'Empty'
                : `${hours.toFixed(2)} hrs`}
          </p>
        </div>
      </div>

      <button
        onClick={() => onSelect(tank.id)}
        className="mt-5 flex w-full items-center
          justify-center gap-2 rounded-xl bg-slate-50
          px-4 py-3 text-sm font-semibold text-teal-700
          hover:bg-teal-50"
      >
        View tank details
        <ArrowUpRight size={16} />
      </button>
      <RefillManager tank={tank} />
    </article>
  )
}
