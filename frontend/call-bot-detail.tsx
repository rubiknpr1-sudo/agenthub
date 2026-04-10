'use client'
import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import api from '@/lib/api'
import {
  ArrowLeft, Settings, FileText, Phone, PhoneCall, PhoneOff, Users,
  Play, Pause, Plus, Loader2, CheckCircle, Save,
  X, ScrollText, Clock
} from 'lucide-react'

const GlassCard = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-gradient-to-br from-white/[0.07] to-white/[0.02] border border-white/[0.08] backdrop-blur-xl rounded-2xl ${className}`}>
    {children}
  </div>
)

const TABS = [
  { id: 'settings', label: 'Настройки', icon: Settings },
  { id: 'script',   label: 'Скрипт',    icon: FileText },
  { id: 'calls',    label: 'Звонки',    icon: Phone },
  { id: 'campaigns',label: 'Кампании',  icon: Users },
] as const
type Tab = typeof TABS[number]['id']

const LLM_PROVIDERS = [
  { id: 'anthropic', name: 'Anthropic',  models: ['claude-sonnet-4-6','claude-haiku-4-5-20251001'] },
  { id: 'openai',    name: 'OpenAI',     models: ['gpt-4o','gpt-4o-mini'] },
  { id: 'google',    name: 'Google',     models: ['gemini-2.0-flash','gemini-2.5-pro-preview-05-06'] },
  { id: 'grok',      name: 'Grok',       models: ['grok-3-mini-fast','grok-3-mini'] },
]

interface CallBot {
  id: number; name: string; is_active: boolean; calls_count: number
  linked_bot_id: number|null; linked_bot_name: string|null
  llm_provider: string; llm_api_key: string; llm_model: string
  system_prompt: string; greeting_text: string
  zadarma_key: string; zadarma_secret: string; zadarma_sip: string; zadarma_caller_id: string
  elevenlabs_api_key: string; elevenlabs_voice_id: string
}

interface CallItem {
  id: number; phone: string; contact_name: string|null; status: string
  duration_seconds: number; transcript: any[]; started_at: string; ended_at: string
}

interface Campaign {
  id: number; name: string; status: string; max_concurrent: number
  total_contacts: number; completed_calls: number; successful_calls: number; failed_calls: number
  started_at: string; completed_at: string
}

interface AvailableBot {
  id: number; name: string; is_active: boolean
}

export default function CallBotDetailPage() {
  const { id } = useParams()
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('settings')
  const [bot, setBot] = useState<CallBot | null>(null)
  const [loading, setLoading] = useState(true)

  // Settings form
  const [form, setForm]           = useState<Partial<CallBot>>({})
  const [saving, setSaving]       = useState(false)
  const [saved, setSaved]         = useState(false)
  const [availableBots, setAvailableBots] = useState<AvailableBot[]>([])

  // Calls
  const [calls, setCalls]         = useState<CallItem[]>([])
  const [callStats, setCallStats] = useState<any>(null)
  const [testPhone, setTestPhone] = useState('')
  const [testCalling, setTestCalling] = useState(false)
  const [selectedCall, setSelectedCall] = useState<CallItem | null>(null)

  // Campaigns
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [showCampaignForm, setShowCampaignForm] = useState(false)
  const [campaignName, setCampaignName]       = useState('')
  const [campaignContacts, setCampaignContacts] = useState('')
  const [campaignMax, setCampaignMax]           = useState(3)
  const [campaignCreating, setCampaignCreating] = useState(false)

  // Load bot
  useEffect(() => {
    api.get(`/call-bots/${id}`).then(r => {
      setBot(r.data)
      setForm(r.data)
      setLoading(false)
    }).catch(() => { setLoading(false); router.push('/dashboard/calls') })
  }, [id, router])

  // Load available bots for linking
  useEffect(() => {
    api.get('/call-bots-available-bots').then(r => setAvailableBots(r.data)).catch(() => {})
  }, [])

  // Load tab data
  useEffect(() => {
    if (!bot) return
    if (tab === 'calls') {
      api.get(`/call-bots/${id}/calls`).then(r => setCalls(r.data.data || r.data)).catch(() => {})
      api.get(`/call-bots/${id}/calls/stats`).then(r => setCallStats(r.data)).catch(() => {})
    }
    if (tab === 'campaigns') {
      api.get(`/call-bots/${id}/campaigns`).then(r => setCampaigns(r.data)).catch(() => {})
    }
  }, [tab, bot, id])

  const saveSettings = async () => {
    setSaving(true)
    try {
      const r = await api.put(`/call-bots/${id}`, form)
      setBot(r.data)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } finally { setSaving(false) }
  }

  const makeTestCall = async () => {
    if (!testPhone.trim()) return
    setTestCalling(true)
    try {
      await api.post(`/call-bots/${id}/calls/test`, { phone: testPhone })
      setTestPhone('')
      // Reload calls
      api.get(`/call-bots/${id}/calls`).then(r => setCalls(r.data.data || r.data))
    } catch (e: any) {
      alert(e.response?.data?.error || 'Ошибка')
    } finally { setTestCalling(false) }
  }

  const createCampaign = async () => {
    setCampaignCreating(true)
    try {
      const lines = campaignContacts.trim().split('\n').filter(Boolean)
      const contacts = lines.map(line => {
        const [phone, name] = line.split(';')
        return { phone: phone.trim(), name: name?.trim() || null }
      })
      await api.post(`/call-bots/${id}/campaigns`, {
        name: campaignName, contacts, max_concurrent: campaignMax
      })
      setCampaignName(''); setCampaignContacts(''); setShowCampaignForm(false)
      api.get(`/call-bots/${id}/campaigns`).then(r => setCampaigns(r.data))
    } finally { setCampaignCreating(false) }
  }

  const startCampaign = async (cid: number) => {
    await api.post(`/call-bots/${id}/campaigns/${cid}/start`)
    api.get(`/call-bots/${id}/campaigns`).then(r => setCampaigns(r.data))
  }

  const pauseCampaign = async (cid: number) => {
    await api.post(`/call-bots/${id}/campaigns/${cid}/pause`)
    api.get(`/call-bots/${id}/campaigns`).then(r => setCampaigns(r.data))
  }

  const callStatusLabel = (s: string) => {
    const m: Record<string, { text: string; color: string }> = {
      pending:     { text: 'Ожидает',    color: 'text-gray-400' },
      calling:     { text: 'Вызов...',   color: 'text-yellow-400' },
      in_progress: { text: 'Разговор',   color: 'text-blue-400' },
      completed:   { text: 'Завершён',   color: 'text-green-400' },
      failed:      { text: 'Ошибка',     color: 'text-red-400' },
      no_answer:   { text: 'Нет ответа', color: 'text-orange-400' },
      busy:        { text: 'Занято',     color: 'text-orange-400' },
    }
    return m[s] || { text: s, color: 'text-gray-400' }
  }

  const campaignStatusLabel = (s: string) => {
    const m: Record<string, { text: string; color: string }> = {
      draft:     { text: 'Черновик',   color: 'text-gray-400' },
      running:   { text: 'Запущена',   color: 'text-green-400' },
      paused:    { text: 'На паузе',   color: 'text-yellow-400' },
      completed: { text: 'Завершена',  color: 'text-blue-400' },
    }
    return m[s] || { text: s, color: 'text-gray-400' }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="relative">
          <div className="absolute inset-0 blur-xl bg-violet-500/30 rounded-full animate-pulse" />
          <Loader2 className="w-8 h-8 animate-spin text-violet-300 relative" />
        </div>
      </div>
    )
  }

  if (!bot) return null

  const currentProvider = LLM_PROVIDERS.find(p => p.id === form.llm_provider) || LLM_PROVIDERS[0]

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button onClick={() => router.push('/dashboard/calls')}
          className="p-2 rounded-xl hover:bg-white/5 transition-colors">
          <ArrowLeft className="w-5 h-5 text-gray-400" />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/30 to-cyan-600/20 flex items-center justify-center">
              <Phone className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold">{bot.name}</h1>
              <p className="text-xs text-gray-500">
                ID: {bot.id}
                {bot.linked_bot_name && <span className="ml-2 text-cyan-400">→ {bot.linked_bot_name}</span>}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-white/[0.03] rounded-2xl p-1.5 border border-white/[0.06]">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all flex-1 justify-center ${
              tab === t.id
                ? 'bg-violet-500/20 text-violet-300 shadow-lg shadow-violet-500/10 border border-violet-500/20'
                : 'text-gray-500 hover:text-gray-300 hover:bg-white/[0.04] border border-transparent'
            }`}>
            <t.icon className="w-4 h-4" />{t.label}
          </button>
        ))}
      </div>

      {/* ────── TAB: SETTINGS ────── */}
      {tab === 'settings' && (
        <div className="space-y-5">
          {/* Основные */}
          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <Settings className="w-4 h-4 text-violet-400" />Основные настройки
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Название</label>
                <input value={form.name || ''} onChange={e => setForm(f => ({...f, name: e.target.value}))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Привязка к Telegram-боту</label>
                <select value={form.linked_bot_id || ''}
                  onChange={e => setForm(f => ({...f, linked_bot_id: e.target.value ? Number(e.target.value) : null}))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none">
                  <option value="">Нет привязки (свои настройки LLM)</option>
                  {availableBots.map(b => (
                    <option key={b.id} value={b.id}>{b.name} #{b.id}</option>
                  ))}
                </select>
                <p className="text-[10px] text-gray-600 mt-1">При привязке используется промпт и LLM привязанного бота</p>
              </div>
            </div>
          </GlassCard>

          {/* LLM (если нет привязки) */}
          {!form.linked_bot_id && (
            <GlassCard className="p-5">
              <h3 className="text-sm font-semibold mb-4">LLM (свои настройки)</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Провайдер</label>
                  <select value={form.llm_provider || 'openai'}
                    onChange={e => setForm(f => ({...f, llm_provider: e.target.value, llm_model: LLM_PROVIDERS.find(p=>p.id===e.target.value)?.models[0] || ''}))}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none">
                    {LLM_PROVIDERS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Модель</label>
                  <select value={form.llm_model || ''}
                    onChange={e => setForm(f => ({...f, llm_model: e.target.value}))}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none">
                    {currentProvider.models.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs text-gray-500 mb-1">API Key</label>
                  <input type="password" value={form.llm_api_key || ''}
                    onChange={e => setForm(f => ({...f, llm_api_key: e.target.value}))}
                    placeholder="sk-..."
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none" />
                </div>
              </div>
            </GlassCard>
          )}

          {/* Novofon */}
          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold mb-1 flex items-center gap-2">
              <Phone className="w-4 h-4 text-emerald-400" />Novofon
            </h3>
            <p className="text-xs text-gray-500 mb-4">Телефония для исходящих звонков</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1">API Key</label>
                <input type="password" value={form.zadarma_key || ''}
                  onChange={e => setForm(f => ({...f, zadarma_key: e.target.value}))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">API Secret</label>
                <input type="password" value={form.zadarma_secret || ''}
                  onChange={e => setForm(f => ({...f, zadarma_secret: e.target.value}))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">SIP номер</label>
                <input value={form.zadarma_sip || ''}
                  onChange={e => setForm(f => ({...f, zadarma_sip: e.target.value}))}
                  placeholder="100"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">CallerID (номер)</label>
                <input value={form.zadarma_caller_id || ''}
                  onChange={e => setForm(f => ({...f, zadarma_caller_id: e.target.value}))}
                  placeholder="+7XXXXXXXXXX"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none" />
              </div>
            </div>
          </GlassCard>

          {/* ElevenLabs */}
          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold mb-1">ElevenLabs (TTS)</h3>
            <p className="text-xs text-gray-500 mb-4">Голос для ответов AI</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1">API Key</label>
                <input type="password" value={form.elevenlabs_api_key || ''}
                  onChange={e => setForm(f => ({...f, elevenlabs_api_key: e.target.value}))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Voice ID</label>
                <input value={form.elevenlabs_voice_id || ''}
                  onChange={e => setForm(f => ({...f, elevenlabs_voice_id: e.target.value}))}
                  placeholder="EXAVITQu4vr4xnSDxMaL"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none" />
              </div>
            </div>
          </GlassCard>

          {/* Save button */}
          <button onClick={saveSettings} disabled={saving}
            className="px-6 py-3 bg-gradient-to-r from-violet-600 to-cyan-500 rounded-xl text-sm font-medium disabled:opacity-50 hover:opacity-90 transition-opacity flex items-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {saving ? 'Сохраняем...' : saved ? 'Сохранено!' : 'Сохранить'}
          </button>
        </div>
      )}

      {/* ────── TAB: SCRIPT ────── */}
      {tab === 'script' && (
        <div className="space-y-5">
          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold mb-1">Скрипт звонка</h3>
            <p className="text-xs text-gray-500 mb-4">
              {form.linked_bot_id
                ? 'Свой скрипт (дополнительно к промпту привязанного бота)'
                : 'Системный промпт для AI во время звонка'}
            </p>
            <textarea value={form.system_prompt || ''}
              onChange={e => setForm(f => ({...f, system_prompt: e.target.value}))}
              placeholder="Ты — менеджер компании. Твоя задача — узнать потребности клиента и предложить решение..."
              rows={12}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:border-violet-500/50 focus:outline-none resize-none font-mono leading-relaxed" />
          </GlassCard>

          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold mb-1">Текст приветствия</h3>
            <p className="text-xs text-gray-500 mb-4">Первая фраза при ответе абонента (TTS → ElevenLabs)</p>
            <textarea value={form.greeting_text || ''}
              onChange={e => setForm(f => ({...f, greeting_text: e.target.value}))}
              placeholder="Здравствуйте! Меня зовут Алиса, я виртуальный ассистент компании..."
              rows={3}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:border-violet-500/50 focus:outline-none resize-none" />
          </GlassCard>

          <button onClick={saveSettings} disabled={saving}
            className="px-6 py-3 bg-gradient-to-r from-violet-600 to-cyan-500 rounded-xl text-sm font-medium disabled:opacity-50 hover:opacity-90 transition-opacity flex items-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {saving ? 'Сохраняем...' : saved ? 'Сохранено!' : 'Сохранить'}
          </button>
        </div>
      )}

      {/* ────── TAB: CALLS ────── */}
      {tab === 'calls' && (
        <div className="space-y-5">
          {/* Статистика */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Всего',      value: callStats?.total_calls ?? 0,     icon: Phone,     color: 'text-violet-400' },
              { label: 'Успешных',   value: callStats?.completed_calls ?? 0, icon: PhoneCall,  color: 'text-green-400' },
              { label: 'Неудачных',  value: callStats?.failed_calls ?? 0,    icon: PhoneOff,   color: 'text-red-400' },
              { label: 'Ср. длит.',  value: `${callStats?.avg_duration ?? 0}с`, icon: Clock, color: 'text-sky-400' },
            ].map(s => (
              <GlassCard key={s.label} className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <s.icon className={`w-4 h-4 ${s.color}`} />
                  <span className="text-xs text-gray-500">{s.label}</span>
                </div>
                <span className="text-xl font-bold">{s.value}</span>
              </GlassCard>
            ))}
          </div>

          {/* Тестовый звонок */}
          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-emerald-400" />Тестовый звонок
            </h3>
            {!bot.zadarma_key ? (
              <p className="text-sm text-gray-500">Сначала настройте Novofon в «Настройках»</p>
            ) : (
              <div className="flex gap-3">
                <input value={testPhone} onChange={e => setTestPhone(e.target.value)}
                  placeholder="+7XXXXXXXXXX"
                  className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none"
                  onKeyDown={e => e.key === 'Enter' && makeTestCall()} />
                <button onClick={makeTestCall} disabled={testCalling || !testPhone.trim()}
                  className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-cyan-500 rounded-xl text-sm font-medium disabled:opacity-40 hover:opacity-90 transition-opacity flex items-center gap-2">
                  {testCalling ? <Loader2 className="w-4 h-4 animate-spin" /> : <Phone className="w-4 h-4" />}
                  {testCalling ? 'Звоним...' : 'Позвонить'}
                </button>
              </div>
            )}
          </GlassCard>

          {/* Список звонков */}
          <GlassCard className="p-5">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-violet-400" />История звонков
            </h3>
            {calls.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-6">Звонков пока нет</p>
            ) : (
              <div className="space-y-2">
                {calls.map(c => {
                  const st = callStatusLabel(c.status)
                  return (
                    <div key={c.id} className="flex items-center justify-between bg-white/[0.03] rounded-xl px-4 py-3 hover:bg-white/[0.05] transition-colors">
                      <div className="flex items-center gap-3">
                        <Phone className="w-4 h-4 text-gray-500" />
                        <div>
                          <span className="text-sm font-medium">{c.phone}</span>
                          {c.contact_name && <span className="text-xs text-gray-500 ml-2">{c.contact_name}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className={`text-xs font-medium ${st.color}`}>{st.text}</span>
                        {c.duration_seconds > 0 && <span className="text-xs text-gray-500">{c.duration_seconds}с</span>}
                        {c.transcript && c.transcript.length > 0 && (
                          <button onClick={() => setSelectedCall(c)}
                            className="text-xs text-violet-400 hover:text-violet-300 transition-colors">
                            Транскрипт
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </GlassCard>
        </div>
      )}

      {/* ────── TAB: CAMPAIGNS ────── */}
      {tab === 'campaigns' && (
        <div className="space-y-5">
          {!showCampaignForm ? (
            <button onClick={() => setShowCampaignForm(true)}
              disabled={!bot.zadarma_key}
              className="flex items-center gap-2 px-4 py-2.5 bg-violet-600 hover:bg-violet-500 rounded-xl text-sm font-medium transition-colors disabled:opacity-40">
              <Plus className="w-4 h-4" />Создать кампанию
            </button>
          ) : (
            <GlassCard className="p-5">
              <h3 className="text-sm font-semibold mb-3">Новая кампания обзвона</h3>
              <div className="space-y-3">
                <input value={campaignName} onChange={e => setCampaignName(e.target.value)}
                  placeholder="Название кампании"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none" />
                <div>
                  <label className="block text-xs text-gray-500 mb-1">
                    Контакты (по одному на строку: <span className="text-violet-400">номер;имя</span>)
                  </label>
                  <textarea value={campaignContacts} onChange={e => setCampaignContacts(e.target.value)}
                    placeholder={"+79001234567;Иван Петров\n+79007654321;Анна Сидорова\n+79001112233"}
                    rows={5}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none resize-none font-mono" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Макс. одновременных</label>
                  <input type="number" value={campaignMax} min={1} max={10}
                    onChange={e => setCampaignMax(Number(e.target.value))}
                    className="w-24 bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-violet-500/50 focus:outline-none" />
                </div>
                <div className="flex gap-3">
                  <button onClick={createCampaign} disabled={campaignCreating || !campaignName.trim() || !campaignContacts.trim()}
                    className="px-5 py-2.5 bg-gradient-to-r from-violet-600 to-cyan-500 rounded-xl text-sm font-medium disabled:opacity-40 hover:opacity-90 transition-opacity flex items-center gap-2">
                    {campaignCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    {campaignCreating ? 'Создаём...' : 'Создать'}
                  </button>
                  <button onClick={() => setShowCampaignForm(false)}
                    className="px-4 py-2.5 text-gray-400 hover:text-white text-sm transition-colors">
                    Отмена
                  </button>
                </div>
              </div>
            </GlassCard>
          )}

          {campaigns.length === 0 ? (
            <div className="text-center py-10 text-gray-500">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">Кампаний пока нет</p>
            </div>
          ) : (
            <div className="space-y-3">
              {campaigns.map(cp => {
                const cst = campaignStatusLabel(cp.status)
                const pct = cp.total_contacts > 0 ? Math.round(cp.completed_calls / cp.total_contacts * 100) : 0
                return (
                  <GlassCard key={cp.id} className="p-5">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h4 className="text-sm font-semibold">{cp.name}</h4>
                        <span className={`text-xs font-medium ${cst.color}`}>{cst.text}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {(cp.status === 'draft' || cp.status === 'paused') && (
                          <button onClick={() => startCampaign(cp.id)}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500/20 text-green-400 rounded-lg text-xs font-medium hover:bg-green-500/30 transition-colors">
                            <Play className="w-3.5 h-3.5" />Запустить
                          </button>
                        )}
                        {cp.status === 'running' && (
                          <button onClick={() => pauseCampaign(cp.id)}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-yellow-500/20 text-yellow-400 rounded-lg text-xs font-medium hover:bg-yellow-500/30 transition-colors">
                            <Pause className="w-3.5 h-3.5" />Пауза
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-gray-500 mb-2">
                      <span>Контактов: {cp.total_contacts}</span>
                      <span className="text-green-400">Успешно: {cp.successful_calls}</span>
                      <span className="text-red-400">Неудачно: {cp.failed_calls}</span>
                    </div>
                    <div className="w-full bg-white/5 rounded-full h-2 overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 rounded-full transition-all"
                        style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs text-gray-500 mt-1 block">{cp.completed_calls}/{cp.total_contacts} ({pct}%)</span>
                  </GlassCard>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Модалка транскрипта */}
      {selectedCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setSelectedCall(null)}>
          <div className="bg-[#1a1a2e] border border-white/10 rounded-2xl w-full max-w-lg max-h-[80vh] overflow-hidden"
            onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-white/10">
              <div>
                <h3 className="text-sm font-semibold">Транскрипт звонка</h3>
                <p className="text-xs text-gray-500">{selectedCall.phone} {selectedCall.contact_name ? `• ${selectedCall.contact_name}` : ''}</p>
              </div>
              <button onClick={() => setSelectedCall(null)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto max-h-[60vh] space-y-3">
              {(!selectedCall.transcript || selectedCall.transcript.length === 0) ? (
                <p className="text-sm text-gray-500 text-center py-6">Транскрипт пуст</p>
              ) : (
                selectedCall.transcript.map((t: any, i: number) => (
                  <div key={i} className={`flex ${t.role === 'assistant' ? 'justify-start' : 'justify-end'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                      t.role === 'assistant'
                        ? 'bg-violet-500/15 text-violet-100 rounded-bl-md'
                        : 'bg-white/10 text-gray-200 rounded-br-md'
                    }`}>
                      <span className="text-[10px] text-gray-500 block mb-0.5">
                        {t.role === 'assistant' ? 'Бот' : 'Абонент'}
                      </span>
                      {t.text}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
