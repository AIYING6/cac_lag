import { Outlet, Link, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import {
  User,
  Menu,
  X,
  Plane,
  Users,
  Target,
} from 'lucide-react'
import { useState } from 'react'
import UserMenu from '@/components/layouts/UserMenu'

export default function DashboardLayout() {
  const location = useLocation()
  const { user } = useAuthStore()
  const isFullscreenRoute =
    location.pathname.startsWith('/battlefield') || location.pathname.startsWith('/map-dynamic-plot')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const navigation = [
    { name: '集群控制', href: '/battlefield?mode=cluster', icon: Target },
  ]

  const userMenuItems = [
    { name: '个人资料', href: '/profile', icon: User },
    ...(user?.role === 'admin' ? [{ name: '用户管理', href: '/users', icon: Users }] : []),
  ]

  const isActive = (path: string) => {
    if (path.startsWith('/battlefield')) {
      return location.pathname.startsWith('/battlefield');
    }
    return location.pathname.startsWith(path)
  }

  return (
    <div className={`flex flex-col bg-slate-900 ${isFullscreenRoute ? 'h-[100dvh]' : 'min-h-screen'}`}>
      {!isFullscreenRoute && (
        <header className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur-sm border-b border-slate-700/50 shadow-lg shadow-cyan-500/5">
        <div className="px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <Link to="/battlefield?mode=cluster" className="flex flex-shrink-0 items-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-cyan-600 shadow-lg shadow-cyan-500/20">
                <Plane className="h-6 w-6 text-white" />
              </div>
              <span className="ml-3 text-xl font-bold text-slate-100">
                异构无人机群仿真验证平台
              </span>
            </Link>

            <nav className="hidden items-center space-x-1 md:flex">
              {navigation.map((item) => {
                const Icon = item.icon
                const active = isActive(item.href)
                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    className={`flex items-center space-x-2 rounded-lg px-4 py-2 transition-all ${
                      active
                        ? 'font-medium text-cyan-400 drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-cyan-400' : 'text-slate-500'}`} />
                    <span className="text-sm">{item.name}</span>
                  </Link>
                )
              })}
            </nav>

            <div className="flex items-center space-x-3">
              <UserMenu />

              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="rounded-lg p-2 hover:bg-slate-800/50 text-slate-400 md:hidden"
              >
                {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <nav className="border-t border-slate-700/50 py-4 md:hidden">
              <div className="space-y-1">
                {navigation.map((item) => {
                  const Icon = item.icon
                  const active = isActive(item.href)
                  return (
                    <Link
                      key={item.name}
                      to={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center space-x-3 rounded-lg px-4 py-3 transition-colors ${
                        active
                          ? 'font-medium text-cyan-400 drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                          : 'text-slate-400 hover:bg-slate-800/50'
                      }`}
                    >
                      <Icon className={`h-5 w-5 ${active ? 'text-cyan-400' : 'text-slate-500'}`} />
                      <span>{item.name}</span>
                    </Link>
                  )
                })}

                <div className="mt-2 border-t border-slate-700/50 pt-2">
                  {userMenuItems.map((item) => {
                    const Icon = item.icon
                    const active = isActive(item.href)
                    return (
                      <Link
                        key={item.name}
                        to={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center space-x-3 rounded-lg px-4 py-3 transition-colors ${
                          active
                            ? 'bg-cyan-500/20 font-medium text-cyan-400'
                            : 'text-slate-400 hover:bg-slate-800/50'
                        }`}
                      >
                        <Icon className={`h-5 w-5 ${active ? 'text-cyan-400' : 'text-slate-500'}`} />
                        <span>{item.name}</span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            </nav>
          )}
        </div>
        </header>
      )}

      <main className={`flex-1 ${isFullscreenRoute ? 'min-h-0 overflow-hidden' : 'overflow-auto'}`}>
        <Outlet />
      </main>
    </div>
  )
}
