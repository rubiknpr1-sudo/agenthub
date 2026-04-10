'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import api from '@/lib/api'
import { useAuthStore } from '@/lib/store'
import { Plus, Phone, PhoneCall, ToggleLeft, ToggleRight, Trash2, Link2 } from 'lucide-react'

interface CallBotItem {
  id: number; name: string; is_active: boolean; calls_count: number
  linked_bot_id: number | null; linked_bot_name: string | null
  zadarma_key: string | null; elevenlabs_api_key: string | null
}

export default function CallsPage() {
  const router = useRouter()
  const role = useAuthStore(s => s.role)
  const isViewer = role === 'viewer'
  const [callBots, setCallBots] = useState<CallBotItem[]>([])
  const [loading, setLoading]   = useState(true)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    api.get('/call-bots').then(r => { setCallBots(r.data); setLoading(false) }).catch(() => setLoading(false))
  }, [])

  const createCallBot = async () => {
    setCreating(true)
    try {
      const r = await api.post('/call-bots', { name: 'Новый звонковый бот' })
      router.push(`/dashboard/calls/${r.data.id}`)
    } finally { setCreating(false) }
  }

  const toggleActive = async (bot: CallBotItem, e: React.MouseEvent) => {
    e.stopPropagation()
    const updated = { ...bot, is_active: !bot.is_active }
    setCallBots(p => p.map(b => b.id === bot.id ? updated : b))
    await api.put(`/call-bots/${bot.id}`, { is_active: !bot.is_active })
  }

  const deleteCallBot = async (bot: CallBotItem, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm(`Удалить звонкового бота "${bot.name}"? Все звонки и кампании будут удалены.`)) return
    setCallBots(p => p.filter(b => b.id !== bot.id))
    await api.delete(`/call-bots/${bot.id}`)
  }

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
          <h1 className="text-2xl font-bold">Звонки</h1>
          <p className="text-gray-400 text-sm mt-1">AI-боты для телефонных звонков (Novofon + ElevenLabs)</p>
        </div>
        {!isViewer && (
          <button onClick={createCallBot} disabled={creating}
            className="flex items-center gap-2 px-4 py-2.5 bg-violet-600 hover:bg-violet-500 rounded-xl font-medium transition-colors disabled:opacity-50">
            <Plus className="w-4 h-4" /> {creating ? 'Создаём...' : 'Создать бота'}
          </button>
        )}
      </div>

      {loading && <div className="text-center text-gray-500 py-16">Загрузка...</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {callBots.map(bot => (
          <div
            key={bot.id}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={() => router.push(`/dashboard/calls/${bot.id}`)}
            className="relative bg-gradient-to-br from-white/8 to-white/3 border border-white/10 rounded-2xl p-5 cursor-pointer transition-all duration-200 hover:border-violet-500/40 hover:shadow-xl hover:shadow-violet-500/10"
            style={{ transformStyle: 'preserve-3d', transition: 'transform 0.2s ease' }}
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/30 to-cyan-600/20 flex items-center justify-center">
                  <Phone className="w-5 h-5 text-emerald-400" />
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
                  {bot.linked_bot_name && (
                    <p className="text-xs text-cyan-400 flex items-center gap-1 mt-0.5">
                      <Link2 className="w-3 h-3" />{bot.linked_bot_name}
                    </p>
                  )}
                </div>
              </div>
              {!isViewer && (
                <div className="flex items-center gap-1">
                  <button onClick={e => deleteCallBot(bot, e)} className="text-gray-600 hover:text-red-400 transition-colors p-1" title="Удалить">
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button onClick={e => toggleActive(bot, e)} className={`transition-colors ${bot.is_active ? 'text-emerald-400' : 'text-gray-600'}`}>
                    {bot.is_active ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6" />}
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-gray-500">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <PhoneCall className="w-3.5 h-3.5" />
                  {bot.calls_count || 0} звонков
                </div>
                {bot.zadarma_key && (
                  <span className="text-green-400 text-[10px]">Novofon</span>
                )}
                {bot.elevenlabs_api_key && (
                  <span className="text-purple-400 text-[10px]">ElevenLabs</span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <div className={`w-1.5 h-1.5 rounded-full ${bot.is_active ? 'bg-green-400 animate-pulse' : 'bg-gray-600'}`} />
                {bot.is_active ? 'Активен' : 'Неактивен'}
              </div>
            </div>
          </div>
        ))}
      </div>

      {!loading && callBots.length === 0 && (
        <div className="text-center py-20 text-gray-600">
          <Phone className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Звонковых ботов пока нет. Создайте первого!</p>
        </div>
      )}
    </div>
  )
}
