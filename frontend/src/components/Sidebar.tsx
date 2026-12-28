
import {
  Droplets,
  LayoutDashboard,
  Database,
  ChartNoAxesCombined,
  MapPin,
  Bell,
  Radio,
  X,
} from 'lucide-react'

export type DashboardPage =
  | 'overview'
  | 'tanks'
  | 'analytics'
  | 'communities'
  | 'alerts'

interface SidebarProps {
  activePage: DashboardPage
  onNavigate: (page: DashboardPage) => void
  mobileOpen: boolean
  onClose: () => void
  alertCount: number
}

const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tanks', label: 'Water Tanks', icon: Database },
  { id: 'analytics', label: 'Analytics', icon: ChartNoAxesCombined },
  { id: 'communities', label: 'Communities', icon: MapPin },
  { id: 'alerts', label: 'Alert Centre', icon: Bell },
] as const

export default function Sidebar({
  activePage,
  onNavigate,
  mobileOpen,
  onClose,
  alertCount,
}: SidebarProps) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64
          flex-col bg-slate-950 text-white transition-transform
          lg:translate-x-0
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex items-center gap-3 px-6 py-8">
          <div className="rounded-xl bg-teal-500 p-3">
            <Droplets size={26} />
          </div>

          <div>
            <h1 className="text-xl font-bold">
              AmanziWatch
            </h1>
            <p className="text-xs text-slate-400">
              Water Intelligence
            </p>
          </div>

          <button
            onClick={onClose}
            aria-label="Close navigation"
            className="ml-auto lg:hidden"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-6 pb-3 text-xs font-semibold
          uppercase tracking-widest text-slate-500">
          Monitoring
        </div>

        <nav className="space-y-2 px-3">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => {
                onNavigate(id)
                onClose()
              }}
              aria-current={activePage === id ? 'page' : undefined}
              className={`flex w-full items-center gap-3
                rounded-xl px-4 py-3 text-left text-sm
                font-medium transition-colors
                ${activePage === id
                  ? 'bg-teal-500/15 text-teal-300'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
            >
              <Icon size={20} />
              <span>{label}</span>

              {id === 'alerts' && alertCount > 0 && (
                <span className="ml-auto rounded-full
                  bg-red-500/20 px-2 py-0.5 text-xs text-red-300">
                  {alertCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="mt-auto p-5">
          <div className="rounded-xl border border-slate-800
            bg-slate-900 p-4">
            <div className="flex items-center gap-2
              text-sm font-medium text-teal-400">
              <Radio size={17} />
              IoT Monitoring
            </div>

            <p className="mt-2 text-xs leading-relaxed
              text-slate-400">
              Water monitoring and early-warning platform.
            </p>

            <p className="mt-3 text-xs text-slate-500">
              Simulation environment
            </p>
          </div>

          <p className="mt-5 text-center text-xs text-slate-500">
            AmanziWatch v1.0
          </p>
        </div>
      </aside>
    </>
  )
}
