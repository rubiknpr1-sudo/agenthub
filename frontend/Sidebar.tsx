'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuthStore } from '@/lib/store'
import { Bot, LayoutDashboard, LogOut, Zap, ScrollText, Phone, Eye, Settings2 } from 'lucide-react'

const nav = [
  { href: '/dashboard',       label: 'Dashboard',         icon: LayoutDashboard, adminOnly: false },
  { href: '/dashboard/bots',  label: 'Боты',              icon: Bot,             adminOnly: false },
  { href: '/dashboard/calls', label: 'Звонки',            icon: Phone,           adminOnly: false },
  { href: '/dashboard/logs',  label: 'Логи',              icon: ScrollText,      adminOnly: false },
  { href: '/dashboard/admin', label: 'Администрирование', icon: Settings2,       adminOnly: true  },
]

export default function Sidebar() {
  const path = usePathname()
  const router = useRouter()
  const role = useAuthStore(s => s.role)
  const isViewer = role === 'viewer'
  const logout = () => { if (typeof window !== 'undefined') { localStorage.removeItem('token'); localStorage.removeItem('role') }; router.push('/login') }

  return (
    <aside className="w-60 shrink-0 flex flex-col h-screen bg-gray-950 border-r border-gray-800/60">
      {/* Лого */}
      <div className="px-5 py-6 border-b border-gray-800/60">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/30">
            <Zap size={16} className="text-white"/>
          </div>
          <div>
            <span className="text-white font-bold text-base">AgentHub</span>
            <p className="text-gray-600 text-xs">AI Bot Platform</p>
          </div>
        </div>
      </div>

      {/* Навигация */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {nav.filter(item => !item.adminOnly || role === 'admin').map(item => {
          const active = item.href === '/dashboard' ? path === item.href : path.startsWith(item.href)
          return (
            <Link key={item.href} href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all group relative ${
                active
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
              }`}>
              {active && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-indigo-300 rounded-full -ml-3"/>}
              <item.icon size={16} className={active ? 'text-white' : 'text-gray-500 group-hover:text-gray-300'}/>
              {item.label}
            </Link>
          )
        })}
      </nav>

      {/* Демо-режим */}
      {isViewer && (
        <div className="mx-3 mb-2 px-3 py-2 bg-amber-900/20 border border-amber-700/30 rounded-xl">
          <div className="flex items-center gap-2 text-amber-400 text-xs font-medium">
            <Eye size={14} />
            Демо-режим
          </div>
          <p className="text-amber-500/70 text-[10px] mt-0.5">Только просмотр</p>
        </div>
      )}

      {/* Выход */}
      <div className="px-3 py-4 border-t border-gray-800/60">
        <button onClick={logout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-gray-500 hover:text-red-400 hover:bg-red-900/20 text-sm transition-all">
          <LogOut size={16}/>Выйти
        </button>
      </div>
    </aside>
  )
}
