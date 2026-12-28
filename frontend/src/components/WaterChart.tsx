
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts'

import { ChartNoAxesCombined } from 'lucide-react'
import { useId } from 'react'
import type { WaterReading } from '../types'

interface WaterChartProps {
  readings: WaterReading[]
  tankName: string
  lowThreshold?: number
  loading?: boolean
}

export default function WaterChart({
  readings,
  tankName,
  lowThreshold = 20,
  loading = false,
}: WaterChartProps) {
  const gradientId = useId()

  const data = readings.map((reading) => ({
    timestamp: new Date(reading.recorded_at).getTime(),
    level: reading.water_level_percent,
  }))

  return (
    <section className="min-w-0 rounded-2xl border
      border-slate-200 bg-white p-5 shadow-sm">

      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-xl bg-teal-50 p-3
          text-teal-600">
          <ChartNoAxesCombined size={21} />
        </div>

        <div>
          <h2 className="font-bold text-slate-900">
            Water Level History
          </h2>
          <p className="text-xs text-slate-500">
            {tankName} · Historical sensor readings
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex h-72 items-center justify-center
          text-sm text-slate-500">
          Loading water readings...
        </div>
      ) : data.length === 0 ? (
        <div className="flex h-72 items-center justify-center
          text-sm text-slate-500">
          No historical readings available.
        </div>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={data}
              margin={{ top: 10, right: 12, left: -15, bottom: 0 }}
            >
              <defs>
                <linearGradient
                  id={gradientId}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor="#14b8a6"
                    stopOpacity={0.35}
                  />
                  <stop
                    offset="100%"
                    stopColor="#14b8a6"
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />

              <XAxis
                dataKey="timestamp"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(value) =>
                  new Date(value).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                }
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={false}
                minTickGap={35}
              />

              <YAxis
                domain={[0, 100]}
                tickFormatter={(value) => `${value}%`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={false}
              />

              <Tooltip
                labelFormatter={(value) =>
                  new Date(Number(value)).toLocaleString()
                }
                formatter={(value) => [
                  `${Number(value).toFixed(2)}%`,
                  'Water level',
                ]}
                contentStyle={{
                  borderRadius: 12,
                  borderColor: '#e2e8f0',
                }}
              />

              <ReferenceLine
                y={lowThreshold}
                stroke="#f59e0b"
                strokeDasharray="5 5"
              />

              <ReferenceLine
                y={10}
                stroke="#ef4444"
                strokeDasharray="5 5"
              />

              <Area
                type="linear"
                dataKey="level"
                stroke="#0d9488"
                strokeWidth={2}
                fill={`url(#${gradientId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-5
        text-xs text-slate-500">
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-teal-500" />
          Water level
        </span>

        <span className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          Low threshold
        </span>

        <span className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-red-500" />
          Critical threshold
        </span>
      </div>
    </section>
  )
}
