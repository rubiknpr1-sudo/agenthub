'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import api from '@/lib/api'
import { Bot, MessageSquare, Zap, TrendingUp, ArrowRight, Clock, DollarSign, BarChart3, PieChart } from 'lucide-react'

function timeAgo(d: string) {
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000)
  if (s < 60) return 'только что'
  if (s < 3600) return `${Math.floor(s/60)} мин`
  if (s < 86400) return `${Math.floor(s/3600)} ч`
  return `${Math.floor(s/86400)} д`
}

const MODEL_COLORS: Record<string, string> = {
  'claude': '#a78bfa',
  'gpt': '#34d399',
  'gemini': '#60a5fa',
  'grok': '#f97316',
}

function getModelColor(model: string): string {
  for (const [key, color] of Object.entries(MODEL_COLORS)) {
    if (model.toLowerCase().includes(key)) return color
  }
  return '#6b7280'
}

function shortModel(model: string): string {
  return model
    .replace(/-\d{8}$/, '')
    .replace('claude-', '')
    .replace('gpt-', 'GPT ')
    .replace('gemini-', 'Gem ')
    .replace('grok-', 'Grok ')
}

export default function DashboardPage() {
  const [stats, setStats] = useState<any>(null)
  const [costView, setCostView] = useState<'daily' | 'bots'>('daily')
  const router = useRouter()

  useEffect(() => {
    api.get('/dashboard/stats').then(r => setStats(r.data)).catch(() => {})
    const t = setInterval(() => {
      api.get('/dashboard/stats').then(r => setStats(r.data)).catch(() => {})
    }, 30000)
    return () => clearInterval(t)
  }, [])

  const cards = stats ? [
    { label: 'Всего ботов',    value: stats.bots_total,      sub: `${stats.bots_active} активных`,    icon: Bot,            color: 'indigo', glow: 'shadow-indigo-500/20' },
    { label: 'Работают',       value: stats.bots_running,    sub: 'прямо сейчас',                     icon: Zap,            color: 'green',  glow: 'shadow-green-500/20' },
    { label: 'Сегодня',        value: stats.messages_today,  sub: `${stats.messages_week} за неделю`,  icon: MessageSquare,  color: 'blue',   glow: 'shadow-blue-500/20' },
    { label: 'Всего сообщений',value: stats.messages_total,  sub: 'за всё время',                     icon: TrendingUp,     color: 'purple', glow: 'shadow-purple-500/20' },
    { label: 'Расход',         value: `$${(stats.cost_total_usd || 0).toFixed(2)}`, sub: `$${(stats.cost_today_usd || 0).toFixed(4)} сегодня`, icon: DollarSign, color: 'amber', glow: 'shadow-amber-500/20' },
  ] : []

  const colorMap: Record<string, string> = {
    indigo: 'from-indigo-500 to-indigo-700 text-indigo-400 bg-indigo-900/20',
    green:  'from-green-500 to-green-700 text-green-400 bg-green-900/20',
    blue:   'from-blue-500 to-blue-700 text-blue-400 bg-blue-900/20',
    purple: 'from-purple-500 to-purple-700 text-purple-400 bg-purple-900/20',
    amber:  'from-amber-500 to-amber-700 text-amber-400 bg-amber-900/20',
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-1">Обзор платформы в реальном времени</p>
      </div>

      {/* Stat cards */}
      {!stats ? (
        <div className="grid grid-cols-5 gap-4">
          {[...Array(5)].map((_,i) => (
            <div key={i} className="bg-gray-900 border border-gray-800 rounded-2xl p-5 animate-pulse">
              <div className="w-10 h-10 bg-gray-800 rounded-xl mb-4"/>
              <div className="h-8 bg-gray-800 rounded w-16 mb-2"/>
              <div className="h-3 bg-gray-800 rounded w-24"/>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-5 gap-4">
          {cards.map((c,i) => {
            const cols = colorMap[c.color].split(' ')
            return (
              <div key={i} className={`bg-gray-900 border border-gray-800 rounded-2xl p-5 hover:border-gray-700 transition-all hover:-translate-y-0.5 shadow-xl ${c.glow}`}>
                <div className={`w-10 h-10 ${cols[2]} ${cols[3]} rounded-xl flex items-center justify-center mb-4`}>
                  <c.icon size={18} className={cols[2]}/>
                </div>
                <p className="text-3xl font-bold text-white">{c.value}</p>
                <p className="text-white text-sm font-medium mt-1">{c.label}</p>
                <p className="text-gray-500 text-xs mt-0.5">{c.sub}</p>
              </div>
            )
          })}
        </div>
      )}

      <div className="grid grid-cols-3 gap-5">
        {/* Activity chart (messages + cost) */}
        <div className="col-span-2 bg-gray-900 border border-gray-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="text-white font-semibold">Активность</p>
              <p className="text-gray-500 text-xs mt-0.5">Сообщений за последние 7 дней</p>
            </div>
            <div className="flex items-center gap-3">
              {stats?.daily && (
                <span className="text-xs text-gray-500">
                  Расход: <span className="text-amber-400">${stats.daily.reduce((s: number, d: any) => s + Number(d.cost || 0), 0).toFixed(4)}</span>
                </span>
              )}
              <div className="flex items-center gap-1.5 text-xs text-green-400 bg-green-900/20 px-2.5 py-1 rounded-full">
                <TrendingUp size={11}/>Live
              </div>
            </div>
          </div>
          {!stats || stats.daily.length === 0 ? (
            <div className="h-36 flex items-center justify-center text-gray-700 text-sm">Нет данных пока</div>
          ) : (
            <div className="flex items-end gap-2 h-36">
              {stats.daily.map((d: any) => {
                const max = Math.max(...stats.daily.map((x:any) => x.messages), 1)
                const pct = (d.messages / max) * 100
                const cost = Number(d.cost || 0)
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 group">
                    <div className="text-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="text-xs text-gray-400 block">{d.messages} сообщ.</span>
                      {cost > 0 && <span className="text-[10px] text-amber-400 block">${cost.toFixed(4)}</span>}
                    </div>
                    <div className="w-full relative rounded-t-lg overflow-hidden" style={{height:'100px'}}>
                      <div className="absolute bottom-0 w-full bg-gradient-to-t from-indigo-600 to-indigo-400 rounded-t-lg transition-all duration-500"
                        style={{height:`${Math.max(pct,3)}%`, opacity: 0.8}}/>
                    </div>
                    <span className="text-xs text-gray-600">
                      {new Date(d.date).toLocaleDateString('ru',{day:'numeric',month:'short'})}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Top bots */}
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
          <p className="text-white font-semibold mb-4">Топ боты</p>
          {!stats || !stats.top_bots?.length ? (
            <div className="text-gray-700 text-sm text-center py-6">Нет активности</div>
          ) : (
            <div className="space-y-3">
              {stats.top_bots.map((b:any, i:number) => {
                const max = stats.top_bots[0].count
                return (
                  <div key={i}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-gray-300 truncate">{b.name}</span>
                      <span className="text-gray-500 shrink-0 ml-2">{b.count}</span>
                    </div>
                    <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full"
                        style={{width:`${(b.count/max)*100}%`}}/>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Analytics row: cost chart + model breakdown */}
      {stats && (
        <div className="grid grid-cols-3 gap-5">
          {/* Cost chart (30 days) */}
          <div className="col-span-2 bg-gray-900 border border-gray-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="text-white font-semibold flex items-center gap-2">
                  <BarChart3 size={16} className="text-amber-400" />Расходы
                </p>
                <p className="text-gray-500 text-xs mt-0.5">За 30 дней</p>
              </div>
              <div className="flex bg-white/[0.04] border border-white/10 rounded-lg overflow-hidden">
                <button onClick={() => setCostView('daily')}
                  className={`px-3 py-1 text-xs ${costView === 'daily' ? 'bg-amber-500/20 text-amber-300' : 'text-gray-500 hover:text-gray-300'}`}>
                  По дням
                </button>
                <button onClick={() => setCostView('bots')}
                  className={`px-3 py-1 text-xs ${costView === 'bots' ? 'bg-amber-500/20 text-amber-300' : 'text-gray-500 hover:text-gray-300'}`}>
                  По ботам
                </button>
              </div>
            </div>

            {costView === 'daily' ? (
              /* Daily cost bars */
              !stats.cost_daily?.length ? (
                <div className="h-32 flex items-center justify-center text-gray-700 text-sm">Нет данных</div>
              ) : (
                <div className="flex items-end gap-[2px] h-32">
                  {stats.cost_daily.map((d: any) => {
                    const max = Math.max(...stats.cost_daily.map((x: any) => Number(x.cost)), 0.001)
                    const pct = (Number(d.cost) / max) * 100
                    return (
                      <div key={d.date} className="flex-1 flex flex-col items-center group relative">
                        <div className="absolute -top-12 bg-gray-800 border border-gray-700 rounded-lg px-2 py-1 text-[10px] text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 pointer-events-none">
                          {new Date(d.date).toLocaleDateString('ru', { day: 'numeric', month: 'short' })}: ${Number(d.cost).toFixed(4)}
                        </div>
                        <div className="w-full relative rounded-t overflow-hidden" style={{ height: '100px' }}>
                          <div className="absolute bottom-0 w-full bg-gradient-to-t from-amber-600 to-amber-400 rounded-t transition-all duration-300"
                            style={{ height: `${Math.max(pct, 2)}%`, opacity: 0.8 }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            ) : (
              /* Cost per bot bars */
              !stats.cost_per_bot?.length ? (
                <div className="h-32 flex items-center justify-center text-gray-700 text-sm">Нет данных</div>
              ) : (
                <div className="space-y-3">
                  {stats.cost_per_bot.map((b: any, i: number) => {
                    const max = stats.cost_per_bot[0]?.cost || 0.001
                    return (
                      <div key={i}>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="text-gray-300">{b.name}</span>
                          <span className="text-gray-400">
                            <span className="text-amber-400">${b.cost.toFixed(4)}</span>
                            <span className="text-gray-600 ml-2">{b.messages} msg</span>
                            <span className="text-gray-600 ml-2">{(b.tokens / 1000).toFixed(0)}K tok</span>
                          </span>
                        </div>
                        <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full"
                            style={{ width: `${Math.max((b.cost / max) * 100, 2)}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            )}
          </div>

          {/* Model usage breakdown */}
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
            <p className="text-white font-semibold flex items-center gap-2 mb-4">
              <PieChart size={16} className="text-violet-400" />Модели (30д)
            </p>
            {!stats.model_usage?.length ? (
              <div className="text-gray-700 text-sm text-center py-6">Нет данных</div>
            ) : (
              <div className="space-y-3">
                {stats.model_usage.map((m: any, i: number) => {
                  const total = stats.model_usage.reduce((s: number, x: any) => s + x.count, 0)
                  const pct = total > 0 ? ((m.count / total) * 100) : 0
                  const color = getModelColor(m.model_used)
                  return (
                    <div key={i}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                          <span className="text-gray-300">{shortModel(m.model_used)}</span>
                        </div>
                        <span className="text-gray-500">{m.count} <span className="text-gray-600">({pct.toFixed(0)}%)</span></span>
                      </div>
                      <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: color }} />
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-[10px] text-gray-600">
                        <span>${Number(m.cost).toFixed(4)}</span>
                        <span>{((Number(m.input_tokens) + Number(m.output_tokens)) / 1000).toFixed(0)}K tokens</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Recent dialogs */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <p className="text-white font-semibold">Последние диалоги</p>
          <button onClick={() => router.push('/dashboard/logs')}
            className="flex items-center gap-1 text-indigo-400 hover:text-indigo-300 text-xs transition-colors">
            Все логи<ArrowRight size={12}/>
          </button>
        </div>
        {!stats || !stats.recent?.length ? (
          <div className="text-center py-8 text-gray-700 text-sm">Диалогов пока нет</div>
        ) : (
          <div className="space-y-2">
            {stats.recent.map((log:any) => (
              <div key={log.id} className="flex items-start gap-3 px-4 py-3 bg-gray-800/50 rounded-xl hover:bg-gray-800 transition-colors group">
                <div className="w-7 h-7 bg-indigo-900/60 rounded-full flex items-center justify-center shrink-0 mt-0.5">
                  <Bot size={12} className="text-indigo-400"/>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-white text-xs font-medium">{log.bot?.name || '—'}</span>
                    <span className="text-gray-600 text-xs">·</span>
                    <span className="text-gray-500 text-xs">@{log.telegram_username || 'user'}</span>
                  </div>
                  <p className="text-gray-400 text-xs truncate">{log.user_message}</p>
                </div>
                <div className="flex items-center gap-1 text-gray-600 text-xs shrink-0">
                  <Clock size={10}/>{timeAgo(log.created_at)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
