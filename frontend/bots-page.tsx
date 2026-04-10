'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import api from '@/lib/api'
import { useAuthStore } from '@/lib/store'
import { Plus, Bot, ToggleLeft, ToggleRight, MessageSquare, Trash2, DollarSign, Copy, Loader2, X, Sparkles, ShoppingCart, Headphones, Users, BookOpen, Shield } from 'lucide-react'

const PROVIDERS = [
  { id: 'anthropic', emoji: '🟣', name: 'Anthropic' },
  { id: 'openai',    emoji: '🟢', name: 'OpenAI'    },
  { id: 'google',    emoji: '🔵', name: 'Google'    },
  { id: 'grok',      emoji: '⚫', name: 'Grok'      },
]

interface BotItem {
  id: number; name: string; is_active: boolean; llm_provider: string
  llm_model: string; messages_used: number; telegram_token: string
  cost_total_usd: number
}

export default function BotsPage() {
  const router = useRouter()
  const role = useAuthStore(s => s.role)
  const isViewer = role === 'viewer'
  const [bots, setBots]       = useState<BotItem[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating]= useState(false)
  const [cloning, setCloning]  = useState<number|null>(null)
  const [showTemplates, setShowTemplates] = useState(false)
  const [templates, setTemplates] = useState<any[]>([])

  const TEMPLATE_ICONS: Record<string, any> = {
    ShoppingCart, Headphones, Users, Sparkles, BookOpen, Shield,
  }

  useEffect(() => {
    api.get('/bots').then(r => { setBots(r.data); setLoading(false) }).catch(() => setLoading(false))
  }, [])

  const openCreateModal = () => {
    setShowTemplates(true)
    if (templates.length === 0) {
      api.get('/bot-templates').then((r: any) => setTemplates(r.data)).catch(() => {})
    }
  }

  const createBot = async (template?: any) => {
    setCreating(true)
    setShowTemplates(false)
    try {
      const payload = template
        ? { name: template.name, llm_provider: template.llm_provider, llm_model: template.llm_model, system_prompt: template.system_prompt }
        : { name: 'Новый бот', llm_provider: 'anthropic', llm_model: 'claude-sonnet-4-6' }
      const r = await api.post('/bots', payload)
      router.push(`/dashboard/bots/${r.data.id}`)
    } finally { setCreating(false) }
  }

  const toggleActive = async (bot: BotItem, e: React.MouseEvent) => {
    e.stopPropagation()
    const updated = { ...bot, is_active: !bot.is_active }
    setBots(p => p.map(b => b.id === bot.id ? updated : b))
    await api.put(`/bots/${bot.id}`, { is_active: !bot.is_active })
  }

  const deleteBot = async (bot: BotItem, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm(`Удалить бота "${bot.name}"? Все логи и данные будут удалены.`)) return
    setBots(p => p.filter(b => b.id !== bot.id))
    await api.delete(`/bots/${bot.id}`)
  }

  const cloneBot = async (bot: BotItem, e: React.MouseEvent) => {
    e.stopPropagation()
    setCloning(bot.id)
    try {
      const r = await api.post(`/bots/${bot.id}/clone`)
      setBots(p => [...p, r.data])
      router.push(`/dashboard/bots/${r.data.id}`)
    } finally { setCloning(null) }
  }

  // 3D tilt effect
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const card = e.currentTarget
    const rect = card.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const cx = rect.width  / 2
    const cy = rect.height / 2
    const rx = (y - cy) / cy * -8
    const ry = (x - cx) / cx *  8
    card.style.transform = `perspective(700px) rotateX(${rx}deg) rotateY(${ry}deg) scale(1.02)`
  }
  const handleMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    e.currentTarget.style.transform = 'perspective(700px) rotateX(0) rotateY(0) scale(1)'
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Боты</h1>
          <p className="text-gray-400 text-sm mt-1">Управление Telegram ботами с LLM</p>
        </div>
        {!isViewer && (
          <button onClick={openCreateModal} disabled={creating}
            className="flex items-center gap-2 px-4 py-2.5 bg-violet-600 hover:bg-violet-500 rounded-xl font-medium transition-colors disabled:opacity-50">
            <Plus className="w-4 h-4" /> {creating ? 'Создаём...' : 'Создать бота'}
          </button>
        )}
      </div>

      {loading && <div className="text-center text-gray-500 py-16">Загрузка...</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {bots.map(bot => {
          const prov = PROVIDERS.find(p => p.id === bot.llm_provider) || PROVIDERS[0]
          return (
            <div
              key={bot.id}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
              onClick={() => router.push(`/dashboard/bots/${bot.id}`)}
              className="relative bg-gradient-to-br from-white/8 to-white/3 border border-white/10 rounded-2xl p-5 cursor-pointer transition-all duration-200 hover:border-violet-500/40 hover:shadow-xl hover:shadow-violet-500/10"
              style={{ transformStyle: 'preserve-3d', transition: 'transform 0.2s ease' }}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500/30 to-purple-600/20 flex items-center justify-center text-xl">
                    {prov.emoji}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-sm">{bot.name}</h3>
                      <span
                        onClick={e => { e.stopPropagation(); navigator.clipboard.writeText(String(bot.id)) }}
                        title="Нажми чтобы скопировать ID"
                        className="text-[10px] text-gray-500 bg-white/5 border border-white/8 rounded px-1.5 py-0.5 cursor-pointer hover:bg-violet-500/20 hover:text-violet-300 hover:border-violet-500/30 transition-colors leading-none"
                      >#{bot.id}</span>
                    </div>
                    <p className="text-xs text-gray-500">{bot.llm_model || prov.name}</p>
                  </div>
                </div>
                {!isViewer && (
                  <div className="flex items-center gap-1">
                    <button onClick={e=>cloneBot(bot,e)} disabled={cloning===bot.id} className="text-gray-600 hover:text-violet-400 transition-colors p-1" title="Копировать">
                      {cloning===bot.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                    </button>
                    <button onClick={e=>deleteBot(bot,e)} className="text-gray-600 hover:text-red-400 transition-colors p-1" title="Удалить">
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button onClick={e=>toggleActive(bot,e)} className={`transition-colors ${bot.is_active?'text-violet-400':'text-gray-600'}`}>
                      {bot.is_active ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6" />}
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between text-xs text-gray-500">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    {bot.messages_used || 0}
                  </div>
                  <div className="flex items-center gap-1">
                    <DollarSign className="w-3 h-3" />
                    {Number(bot.cost_total_usd || 0).toFixed(4)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className={`w-1.5 h-1.5 rounded-full ${bot.is_active ? 'bg-green-400 animate-pulse' : 'bg-gray-600'}`} />
                  {bot.is_active ? 'Активен' : 'Неактивен'}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {!loading && bots.length === 0 && (
        <div className="text-center py-20 text-gray-600">
          <Bot className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Ботов пока нет. Создайте первого!</p>
        </div>
      )}

      {/* ═══ MODAL: TEMPLATES ═══ */}
      {showTemplates && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4" onClick={() => setShowTemplates(false)}>
          <div className="bg-gradient-to-b from-slate-900/95 to-slate-950/95 backdrop-blur-xl border border-white/10 rounded-2xl w-full max-w-2xl shadow-2xl shadow-violet-500/15" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-white/[0.08]">
              <div>
                <h3 className="font-semibold text-white/90">Создать бота</h3>
                <p className="text-xs text-white/40 mt-0.5">Выберите шаблон или начните с нуля</p>
              </div>
              <button onClick={() => setShowTemplates(false)} className="p-2 hover:bg-white/[0.08] rounded-xl transition-all text-white/40 hover:text-white/70">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
              {/* С нуля */}
              <button onClick={() => createBot()} className="w-full text-left p-4 rounded-xl border border-dashed border-white/15 hover:border-violet-400/40 hover:bg-violet-500/5 transition-all group">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/[0.06] flex items-center justify-center group-hover:bg-violet-500/20 transition-colors">
                    <Plus className="w-5 h-5 text-white/40 group-hover:text-violet-300" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white/80 group-hover:text-white">Пустой бот</p>
                    <p className="text-[11px] text-white/30">Начать с чистого листа и настроить вручную</p>
                  </div>
                </div>
              </button>

              {/* Шаблоны */}
              {templates.map((t: any) => {
                const Icon = TEMPLATE_ICONS[t.icon] || Sparkles
                return (
                  <button key={t.id} onClick={() => createBot(t)} className="w-full text-left p-4 rounded-xl border border-white/[0.08] hover:border-violet-400/30 hover:bg-violet-500/5 transition-all group">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500/20 to-cyan-500/10 flex items-center justify-center">
                        <Icon className="w-5 h-5 text-violet-300" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white/80 group-hover:text-white">{t.name}</p>
                        <p className="text-[11px] text-white/30 truncate">{t.description}</p>
                      </div>
                      <span className="text-[10px] text-white/20 bg-white/[0.05] px-2 py-0.5 rounded-full shrink-0">
                        {t.llm_provider === 'google' ? '🔵' : t.llm_provider === 'anthropic' ? '🟣' : '🟢'} {t.llm_model}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
