import { acknowledgeAlert } from './services/api'

import { useEffect, useState } from 'react'

import {
  Activity,
  AlertTriangle,
  Bell,
  Database,
  Droplets,
  MapPin,
  Menu,
  Radio,
  RefreshCw,
  Wifi,
  WifiOff,
  ArrowLeft,
  Clock3,
} from 'lucide-react'

import Sidebar from './components/Sidebar'
import type { DashboardPage } from './components/Sidebar'
import StatCard from './components/StatCard'
import TankCard from './components/TankCard'
import WaterChart from './components/WaterChart'
import AlertTable from './components/AlertTable'

import {
  getDashboardData,
  getTankDetails,
  getTankReadings,
  getAlerts,
} from './services/api'

import type {
  DashboardOverview,
  Community,
  Tank,
  WaterReading,
  Alert,
  AlertStatus,
  AlertSeverity,
} from './types'

import './App.css'

const REFRESH_INTERVAL = 15000

const pageTitles: Record<DashboardPage, string> = {
  overview: 'Dashboard Overview',
  tanks: 'Water Tanks',
  analytics: 'Water Analytics',
  communities: 'Communities',
  alerts: 'Alert Centre',
}

const pageDescriptions: Record<DashboardPage, string> = {
  overview: 'Monitor water resources and system health.',
  tanks: 'Track water levels and storage capacity.',
  analytics: 'Explore historical readings and depletion estimates.',
  communities: 'Monitor water resources across communities.',
  alerts: 'Review water shortages and sensor monitoring events.',
}

function App() {
  const [activePage, setActivePage] =
    useState<DashboardPage>('overview')

  const [mobileOpen, setMobileOpen] = useState(false)

  const [overview, setOverview] =
    useState<DashboardOverview | null>(null)

  const [communities, setCommunities] =
    useState<Community[]>([])

  const [tanks, setTanks] = useState<Tank[]>([])
  const [alerts, setAlerts] = useState<Alert[]>([])

  const [selectedTankId, setSelectedTankId] =
    useState('')

  const [tankDetails, setTankDetails] =
    useState<Tank | null>(null)

  const [readings, setReadings] =
    useState<WaterReading[]>([])

  const [communityFilter, setCommunityFilter] =
    useState('')

  const [statusFilter, setStatusFilter] =
    useState<AlertStatus | ''>('')

  const [severityFilter, setSeverityFilter] =
    useState<AlertSeverity | ''>('')

  const [filteredAlerts, setFilteredAlerts] =
    useState<Alert[]>([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [chartLoading, setChartLoading] = useState(true)
  const [alertsLoading, setAlertsLoading] = useState(true)

  const [error, setError] = useState('')
  const [chartError, setChartError] = useState('')
  const [alertsError, setAlertsError] = useState('')

  const [acknowledgingId, setAcknowledgingId] =
    useState<string | null>(null)

  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')

  const [refreshKey, setRefreshKey] = useState(0)

  const [lastUpdated, setLastUpdated] =
    useState<string | null>(null)

  // Main dashboard data and automatic refresh.
  useEffect(() => {
    const controller = new AbortController()
    let busy = false

    async function loadDashboard() {
      if (busy) return

      busy = true
      setRefreshing(true)

      try {
        const data = await getDashboardData(
          controller.signal,
        )

        if (controller.signal.aborted) return

        setOverview(data.overview)
        setCommunities(data.communities)
        setTanks(data.tanks)
        setAlerts(data.alerts)

        setSelectedTankId((current) =>
          data.tanks.some((tank) => tank.id === current)
            ? current
            : data.tanks[0]?.id ?? '',
        )

        setLastUpdated(data.overview.updated_at)
        setError('')
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to connect to the monitoring API.',
          )
        }
      } finally {
        busy = false

        if (!controller.signal.aborted) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }

    void loadDashboard()

    const interval = window.setInterval(
      loadDashboard,
      REFRESH_INTERVAL,
    )

    return () => {
      controller.abort()
      window.clearInterval(interval)
    }
  }, [refreshKey])

  // Individual tank details and historical readings.
  useEffect(() => {
    if (!selectedTankId) return

    const controller = new AbortController()
    let busy = false

    setTankDetails(null)
    setReadings([])
    setChartLoading(true)
    setChartError('')

    async function loadTankData() {
      if (busy) return
      busy = true

      try {
        const [details, history] = await Promise.all([
          getTankDetails(
            selectedTankId,
            controller.signal,
          ),
          getTankReadings(
            selectedTankId,
            200,
            controller.signal,
          ),
        ])

        if (controller.signal.aborted) return

        setTankDetails(details)
        setReadings(history)
        setChartError('')
      } catch {
        if (!controller.signal.aborted) {
          setChartError(
            'Unable to retrieve tank analytics.',
          )
        }
      } finally {
        busy = false

        if (!controller.signal.aborted) {
          setChartLoading(false)
        }
      }
    }

    void loadTankData()

    const interval = window.setInterval(
      loadTankData,
      REFRESH_INTERVAL,
    )

    return () => {
      controller.abort()
      window.clearInterval(interval)
    }
  }, [selectedTankId, refreshKey])

  // Alert centre filters and refresh.
  useEffect(() => {
    if (activePage !== 'alerts') return

    const controller = new AbortController()
    let busy = false

    setAlertsLoading(true)
    setFilteredAlerts([])
    setAlertsError('')

    async function loadAlerts() {
      if (busy) return
      busy = true

      try {
        const data = await getAlerts(
          {
            status: statusFilter || undefined,
            severity: severityFilter || undefined,
            communityId: communityFilter || undefined,
            limit: 200,
          },
          controller.signal,
        )

        if (controller.signal.aborted) return

        setFilteredAlerts(data)
        setAlertsError('')
      } catch {
        if (!controller.signal.aborted) {
          setAlertsError('Unable to retrieve alerts.')
        }
      } finally {
        busy = false

        if (!controller.signal.aborted) {
          setAlertsLoading(false)
        }
      }
    }

    void loadAlerts()

    const interval = window.setInterval(
      loadAlerts,
      REFRESH_INTERVAL,
    )

    return () => {
      controller.abort()
      window.clearInterval(interval)
    }
  }, [
    activePage,
    statusFilter,
    severityFilter,
    communityFilter,
    refreshKey,
  ])

  async function handleAcknowledge(alertId: string) {
    if (acknowledgingId) return

    setAcknowledgingId(alertId)
    setActionError('')
    setActionSuccess('')

    try {
      const result = await acknowledgeAlert(alertId)

      setActionSuccess(
        result.already_acknowledged
          ? 'This alert was already acknowledged.'
          : 'Alert acknowledged successfully.',
      )

      setRefreshKey((current) => current + 1)
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to acknowledge alert.',
      )

      setRefreshKey((current) => current + 1)
    } finally {
      setAcknowledgingId(null)
    }
  }

  function navigate(page: DashboardPage) {
    setActivePage(page)
    setCommunityFilter('')
    setMobileOpen(false)
    window.scrollTo(0, 0)
  }

  function selectTank(tankId: string) {
    setSelectedTankId(tankId)
    navigate('analytics')
  }

  const selectedTank = tanks.find(
    (tank) => tank.id === selectedTankId,
  )

  const currentTank =
    tankDetails?.id === selectedTankId
      ? tankDetails
      : selectedTank

  const visibleTanks = communityFilter
    ? tanks.filter(
        (tank) => tank.community_id === communityFilter,
      )
    : tanks

  const currentReadings = readings.filter(
    (reading) => reading.tank_id === selectedTankId,
  )

  const freshTanks = tanks.filter(
    (tank) => tank.reading_is_fresh,
  )

  const availableWater = freshTanks.reduce(
    (total, tank) => total + (tank.remaining_litres ?? 0),
    0,
  )

  const recentAlerts = alerts.slice(0, 5)

  function renderTankGrid(items: Tank[]) {
    if (items.length === 0) {
      return (
        <div className="empty-state">
          <Database size={32} />
          <p>No water tanks found.</p>
        </div>
      )
    }

    return (
      <div className="grid gap-5 md:grid-cols-2
        2xl:grid-cols-3">
        {items.map((tank) => (
          <TankCard
            key={tank.id}
            tank={tank}
            onSelect={selectTank}
          />
        ))}
      </div>
    )
  }

  function renderChart() {
    if (!currentTank) {
      return (
        <div className="empty-state">
          <Droplets size={32} />
          <p>No tank selected.</p>
        </div>
      )
    }

    return (
      <div className="space-y-3">
        {chartError && (
          <div className="error-banner">
            {chartError} Displayed readings may be outdated.
          </div>
        )}

        <WaterChart
          readings={currentReadings}
          tankName={currentTank.name}
          lowThreshold={currentTank.low_level_threshold}
          loading={chartLoading}
        />
      </div>
    )
  }

  function renderTankSelector() {
    return (
      <select
        aria-label="Select water tank"
        className="filter-control"
        value={selectedTankId}
        onChange={(event) =>
          setSelectedTankId(event.target.value)
        }
      >
        {tanks.length === 0 && (
          <option value="">No tanks available</option>
        )}

        {tanks.map((tank) => (
          <option key={tank.id} value={tank.id}>
            {tank.name} — {tank.community_name}
          </option>
        ))}
      </select>
    )
  }

  function renderCommunityFilter() {
    return (
      <select
        aria-label="Filter by community"
        className="filter-control"
        value={communityFilter}
        onChange={(event) =>
          setCommunityFilter(event.target.value)
        }
      >
        <option value="">All communities</option>

        {communities.map((community) => (
          <option
            key={community.id}
            value={community.id}
          >
            {community.name}
          </option>
        ))}
      </select>
    )
  }

  function renderOverview() {
    if (!overview) return null

    return (
      <div className="space-y-7">

        <section className="overflow-hidden rounded-2xl
          bg-gradient-to-r from-slate-950 to-teal-900
          p-6 text-white md:p-8">

          <div className="flex items-center gap-2
            text-sm text-teal-300">
            <Activity size={18} />
            Water Intelligence Platform
          </div>

          <h2 className="mt-4 text-2xl font-bold md:text-3xl">
            Community water monitoring
          </h2>

          <p className="mt-2 max-w-xl text-sm
            leading-relaxed text-slate-300">
            Monitor water availability, identify potential
            shortages and detect abnormal consumption
            across connected communities.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <span className="rounded-full bg-white/10
              px-4 py-2 text-xs">
              {overview.total_communities} communities
            </span>

            <span className="rounded-full bg-white/10
              px-4 py-2 text-xs">
              {overview.total_tanks} monitored tanks
            </span>

            <span className="rounded-full bg-white/10
              px-4 py-2 text-xs">
              Simulated IoT data
            </span>
          </div>
        </section>

        <div className="grid gap-4 sm:grid-cols-2
          xl:grid-cols-4">

          <StatCard
            title="Available Water"
            value={`${availableWater.toLocaleString(
              undefined,
              { maximumFractionDigits: 0 },
            )} L`}
            description={`Fresh readings from ${freshTanks.length}/${tanks.length} tanks`}
            icon={Droplets}
            color="teal"
          />

          <StatCard
            title="Storage Capacity"
            value={`${overview.total_capacity_litres.toLocaleString()} L`}
            description={`${overview.total_tanks} registered water tanks`}
            icon={Database}
            color="blue"
          />

          <StatCard
            title="Sensors Online"
            value={`${overview.online_sensors}/${overview.total_sensors}`}
            description={`${overview.offline_sensors} offline sensors`}
            icon={Radio}
            color="green"
          />

          <StatCard
            title="Open Alerts"
            value={overview.active_alerts}
            description={`${overview.critical_alerts} critical · ${overview.warning_alerts} warning`}
            icon={AlertTriangle}
            color={overview.critical_alerts > 0 ? 'red' : 'amber'}
          />
        </div>

        <section>
          <div className="section-heading">
            <div>
              <h2>Water Tank Monitoring</h2>
              <p>Latest available sensor readings</p>
            </div>

            <button
              className="text-link"
              onClick={() => navigate('tanks')}
            >
              View all tanks
            </button>
          </div>

          {renderTankGrid(tanks.slice(0, 3))}
        </section>

        <section>
          <div className="section-heading">
            <div>
              <h2>Water Level Trends</h2>
              <p>Historical sensor measurements</p>
            </div>

            {renderTankSelector()}
          </div>

          {renderChart()}
        </section>

        <AlertTable alerts={recentAlerts} />
      </div>
    )
  }

  function renderTanks() {
    return (
      <div className="space-y-5">
        <div className="section-heading">
          <div>
            <h2>Registered Water Tanks</h2>
            <p>{visibleTanks.length} tanks displayed</p>
          </div>

          {renderCommunityFilter()}
        </div>

        {renderTankGrid(visibleTanks)}
      </div>
    )
  }

  function renderAnalytics() {
    const prediction = currentTank?.prediction_is_fresh
      ? currentTank.latest_prediction
      : null

    const hours = prediction?.estimated_hours_remaining
    const consumption = prediction?.consumption_litres_per_hour

    return (
      <div className="space-y-6">
        <button
          className="text-link flex items-center gap-2"
          onClick={() => navigate('tanks')}
        >
          <ArrowLeft size={17} />
          Back to water tanks
        </button>

        <div className="section-heading">
          <div>
            <h2>Tank Analytics</h2>
            <p>Historical readings and baseline predictions</p>
          </div>

          {renderTankSelector()}
        </div>

        {currentTank && (
          <>
            <div className="grid gap-4 sm:grid-cols-2
              xl:grid-cols-4">

              <StatCard
                title={currentTank.reading_is_fresh
                  ? 'Current Water Level'
                  : 'Last Known Water Level'}
                value={currentTank.water_level_percent === null
                  ? 'Unavailable'
                  : `${currentTank.water_level_percent.toFixed(1)}%`}
                description={currentTank.name}
                icon={Droplets}
              />

              <StatCard
                title="Remaining Water"
                value={currentTank.remaining_litres === null
                  ? 'Unavailable'
                  : `${currentTank.remaining_litres.toLocaleString()} L`}
                description={currentTank.reading_is_fresh
                  ? 'Fresh sensor reading'
                  : 'Last known volume'}
                icon={Database}
                color="blue"
              />

              <StatCard
                title="Consumption Rate"
                value={consumption == null
                  ? 'Unavailable'
                  : `${consumption.toFixed(1)} L/h`}
                description="Estimated from recent readings"
                icon={Activity}
                color="amber"
              />

              <StatCard
                title="Estimated Time Left"
                value={hours == null
                  ? 'Unavailable'
                  : `${hours.toFixed(2)} hrs`}
                description="Baseline depletion estimate"
                icon={Clock3}
                color="teal"
              />
            </div>

            {!currentTank.reading_is_fresh && (
              <div className="warning-banner">
                <WifiOff size={19} />
                This tank has no fresh sensor reading.
                Last known values are displayed.
              </div>
            )}

            {renderChart()}

            <section className="panel">
              <h2 className="font-bold">
                Depletion Forecast
              </h2>

              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <div>
                  <p className="detail-label">
                    Estimated empty time
                  </p>

                  <p className="detail-value">
                    {prediction?.predicted_empty_at
                      ? new Date(
                          prediction.predicted_empty_at,
                        ).toLocaleString()
                      : 'Unavailable'}
                  </p>
                </div>

                <div>
                  <p className="detail-label">
                    Prediction model
                  </p>

                  <p className="detail-value">
                    {prediction?.model_version ?? 'Unavailable'}
                  </p>
                </div>

                <div>
                  <p className="detail-label">
                    Last sensor reading
                  </p>

                  <p className="detail-value">
                    {currentTank.last_reading_at
                      ? new Date(
                          currentTank.last_reading_at,
                        ).toLocaleString()
                      : 'Unavailable'}
                  </p>
                </div>

                <div>
                  <p className="detail-label">
                    Sensor connectivity
                  </p>

                  <p className="detail-value">
                    {currentTank.online_sensors}/
                    {currentTank.total_sensors} online
                  </p>
                </div>
              </div>

              <p className="mt-5 rounded-xl bg-slate-50
                p-4 text-xs leading-relaxed text-slate-500">
                Predictions are baseline estimates based on
                recent consumption. Simulated sensor readings
                are accelerated and are not calibrated for
                real-world operational decisions.
              </p>
            </section>
          </>
        )}
      </div>
    )
  }

  function renderCommunities() {
    return (
      <div className="space-y-5">
        <div className="section-heading">
          <div>
            <h2>Monitored Communities</h2>
            <p>{communities.length} registered communities</p>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {communities.map((community) => {
            const communityTanks = tanks.filter(
              (tank) => tank.community_id === community.id,
            )

            const openAlerts = communityTanks.reduce(
              (total, tank) => total + tank.active_alerts,
              0,
            )

            const onlineSensors = communityTanks.reduce(
              (total, tank) => total + tank.online_sensors,
              0,
            )

            return (
              <article
                key={community.id}
                className="panel"
              >
                <div className="flex items-start gap-4">
                  <div className="rounded-xl bg-teal-50
                    p-4 text-teal-600">
                    <MapPin size={26} />
                  </div>

                  <div>
                    <h3 className="font-bold">
                      {community.name}
                    </h3>

                    <p className="mt-1 text-sm text-slate-500">
                      {community.province ?? 'Unknown province'}
                    </p>

                    {community.location && (
                      <p className="mt-1 text-xs text-slate-500">
                        {community.location}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-5">
                  <div>
                    <p className="detail-label">Water tanks</p>
                    <p className="detail-value">
                      {community.total_tanks}
                    </p>
                  </div>

                  <div>
                    <p className="detail-label">Total capacity</p>
                    <p className="detail-value">
                      {community.total_capacity_litres.toLocaleString()} L
                    </p>
                  </div>

                  <div>
                    <p className="detail-label">Online sensors</p>
                    <p className="detail-value">
                      {onlineSensors}
                    </p>
                  </div>

                  <div>
                    <p className="detail-label">Open alerts</p>
                    <p className="detail-value">
                      {openAlerts}
                    </p>
                  </div>
                </div>

                <button
                  className="primary-button mt-6 w-full"
                  onClick={() => {
                    navigate('tanks')
                    setCommunityFilter(community.id)
                  }}
                >
                  View community tanks
                </button>
              </article>
            )
          })}
        </div>
      </div>
    )
  }

  function renderAlerts() {
    return (
      <div className="space-y-5">
        {overview && (
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Open Alerts"
              value={overview.active_alerts}
              description="Active and acknowledged"
              icon={Bell}
              color="blue"
            />

            <StatCard
              title="Critical Alerts"
              value={overview.critical_alerts}
              description="Open critical events"
              icon={AlertTriangle}
              color="red"
            />

            <StatCard
              title="Warnings"
              value={overview.warning_alerts}
              description="Open warning events"
              icon={Activity}
              color="amber"
            />
          </div>
        )}

        <div className="panel flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter alert status"
            className="filter-control"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(
                event.target.value as AlertStatus | '',
              )
            }
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="resolved">Resolved</option>
          </select>

          <select
            aria-label="Filter alert severity"
            className="filter-control"
            value={severityFilter}
            onChange={(event) =>
              setSeverityFilter(
                event.target.value as AlertSeverity | '',
              )
            }
          >
            <option value="">All severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
          </select>

          {renderCommunityFilter()}

          <button
            className="text-link"
            onClick={() => {
              setStatusFilter('')
              setSeverityFilter('')
              setCommunityFilter('')
            }}
          >
            Clear filters
          </button>
        </div>

        {actionSuccess && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200
              bg-emerald-50 p-4 text-sm text-emerald-700"
          >
            {actionSuccess}
          </div>
        )}

        {actionError && (
          <div role="alert" className="error-banner">
            {actionError}
          </div>
        )}

        {alertsError && (
          <div className="error-banner">
            {alertsError}
          </div>
        )}

        {alertsLoading ? (
          <div className="empty-state">
            <RefreshCw className="animate-spin" size={25} />
            <p>Loading alerts...</p>
          </div>
        ) : (
          <AlertTable
            alerts={filteredAlerts}
            title="Alert History"
            onAcknowledge={handleAcknowledge}
            acknowledgingId={acknowledgingId}
          />
        )}

        <p className="text-xs text-slate-500">
          Showing up to 200 matching alerts.
        </p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={navigate}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        alertCount={overview?.active_alerts ?? 0}
      />

      <div className="min-w-0 lg:ml-64">

        <header className="sticky top-0 z-30
          border-b border-slate-200 bg-white">

          <div className="flex items-center justify-between
            gap-3 px-4 py-4 md:px-8">

            <div className="flex min-w-0 items-center gap-3">
              <button
                aria-label="Open navigation"
                className="rounded-lg p-2
                  hover:bg-slate-100 lg:hidden"
                onClick={() => setMobileOpen(true)}
              >
                <Menu size={23} />
              </button>

              <div className="min-w-0">
                <h1 className="text-lg font-bold
                  text-slate-900 md:text-xl">
                  {pageTitles[activePage]}
                </h1>

                <p className="hidden text-xs
                  text-slate-500 sm:block">
                  {pageDescriptions[activePage]}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <span className={`hidden items-center gap-2
                rounded-full px-3 py-2 text-xs
                font-medium sm:flex
                ${error
                  ? 'bg-red-50 text-red-700'
                  : loading
                    ? 'bg-slate-100 text-slate-600'
                    : 'bg-emerald-50 text-emerald-700'
                }`}>

                {error
                  ? <WifiOff size={15} />
                  : <Wifi size={15} />}

                {error
                  ? 'Disconnected'
                  : loading
                    ? 'Connecting'
                    : 'API connected'}
              </span>

              <button
                aria-label="Refresh dashboard"
                title="Refresh dashboard"
                disabled={refreshing}
                onClick={() =>
                  setRefreshKey((current) => current + 1)
                }
                className="rounded-xl border border-slate-200
                  p-3 text-slate-600 hover:bg-slate-50
                  disabled:opacity-50"
              >
                <RefreshCw
                  size={18}
                  className={refreshing ? 'animate-spin' : ''}
                />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1700px]
          p-4 md:p-8">

          <div className="mb-5 flex flex-wrap
            justify-between gap-2 text-xs text-slate-500">

            <span className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full
                ${error
                  ? 'bg-red-500'
                  : loading
                    ? 'bg-slate-400'
                    : 'bg-emerald-500'
                }`}
              />
              Auto-refresh every 15 seconds
            </span>

            <span>
              Last updated:{' '}
              {lastUpdated
                ? new Date(lastUpdated).toLocaleTimeString()
                : 'Not yet connected'}
            </span>
          </div>

          {error && (
            <div className="error-banner mb-5">
              <AlertTriangle size={20} />
              <div>
                <p className="font-semibold">
                  Monitoring API connection failed
                </p>
                <p className="mt-1 text-xs">
                  {error} Previously loaded data may be outdated.
                </p>
              </div>
            </div>
          )}

          {loading ? (
            <div className="empty-state">
              <RefreshCw
                size={32}
                className="animate-spin text-teal-600"
              />
              <p>Connecting to AmanziWatch...</p>
            </div>
          ) : !overview ? (
            <div className="empty-state">
              <WifiOff size={32} />
              <p>Dashboard data is unavailable.</p>

              <button
                className="primary-button"
                onClick={() =>
                  setRefreshKey((current) => current + 1)
                }
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              {activePage === 'overview' && renderOverview()}
              {activePage === 'tanks' && renderTanks()}
              {activePage === 'analytics' && renderAnalytics()}
              {activePage === 'communities' && renderCommunities()}
              {activePage === 'alerts' && renderAlerts()}
            </>
          )}

          <footer className="mt-10 border-t border-slate-200
            py-5 text-center text-xs text-slate-500">
            AmanziWatch · IoT Water Monitoring and
            Early-Warning System · Simulation Environment
          </footer>
        </main>
      </div>
    </div>
  )
}

export default App
