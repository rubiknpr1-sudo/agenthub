'use client'
import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import api from '@/lib/api'
import {
  ArrowLeft, Send, Trash2, CheckCircle, XCircle, Loader2,
  ToggleLeft, ToggleRight, Calendar, FileText, Table2, HardDrive,
  CheckSquare, ExternalLink, Mail, MessageSquare, ScrollText, BarChart2,
  X, Upload, BookOpen, File, Plus, Globe, Settings, Sparkles, Link2, Volume2,
  Clock, Radio, Pause, Play, Sun, Zap, Moon, CloudSun, MapPin, Search,
  Lock, Unlock,
} from 'lucide-react'

/* ═══════════════════════════════════════════════════════════ */
/*                       CONSTANTS                            */
/* ═══════════════════════════════════════════════════════════ */

const PROVIDERS = [
  { id: 'anthropic', name: 'Anthropic', emoji: '🟣', models: ['claude-sonnet-4-6','claude-opus-4-6','claude-haiku-4-5-20251001','claude-sonnet-4-5','claude-opus-4-5'] },
  { id: 'openai',    name: 'OpenAI',    emoji: '🟢', models: ['gpt-4o','gpt-4o-mini','o3-mini','gpt-4-turbo'] },
  { id: 'google',    name: 'Google',    emoji: '🔵', models: ['gemini-2.5-flash','gemini-2.5-pro','gemini-2.0-flash','gemini-1.5-pro'] },
  { id: 'grok',      name: 'Grok',      emoji: '⚫', models: ['grok-2','grok-2-vision'] },
]

type ModelInfo = { label: string; desc: string; input: string; output: string; tier: 'cheap' | 'mid' | 'expensive' | 'premium' }

const MODEL_INFO: Record<string, ModelInfo> = {
  'claude-sonnet-4-6':         { label: 'Sonnet 4.6',   desc: 'Лучший баланс цены и качества. Быстрый, умный, идеален для большинства задач.',         input: '$3',   output: '$15',  tier: 'mid' },
  'claude-opus-4-6':           { label: 'Opus 4.6',     desc: 'Самая мощная модель Anthropic. Сложные рассуждения, кодинг, анализ.',                    input: '$15',  output: '$75',  tier: 'premium' },
  'claude-haiku-4-5-20251001': { label: 'Haiku 4.5',    desc: 'Самая быстрая и дешёвая. Для простых задач, быстрых ответов, чат-ботов.',                input: '$0.80', output: '$4',  tier: 'cheap' },
  'claude-sonnet-4-5':         { label: 'Sonnet 4.5',   desc: 'Предыдущее поколение Sonnet. Надёжный, проверенный.',                                   input: '$3',   output: '$15',  tier: 'mid' },
  'claude-opus-4-5':           { label: 'Opus 4.5',     desc: 'Предыдущее поколение Opus. Очень умная модель.',                                        input: '$15',  output: '$75',  tier: 'premium' },
  'gpt-4o':                    { label: 'GPT-4o',       desc: 'Флагман OpenAI. Мультимодальный, быстрый, универсальный.',                               input: '$2.50', output: '$10', tier: 'mid' },
  'gpt-4o-mini':               { label: 'GPT-4o Mini',  desc: 'Дешёвая и быстрая версия GPT-4o. Отлично для простых задач.',                            input: '$0.15', output: '$0.60', tier: 'cheap' },
  'o3-mini':                   { label: 'o3-mini',      desc: 'Модель с reasoning. Хороша для математики, логики, кода.',                               input: '$1.10', output: '$4.40', tier: 'mid' },
  'gpt-4-turbo':               { label: 'GPT-4 Turbo',  desc: 'Предыдущее поколение. Стабильная, проверенная модель.',                                  input: '$10',  output: '$30',  tier: 'expensive' },
  'gemini-2.5-flash':          { label: '2.5 Flash',    desc: 'Быстрая и дешёвая. Thinking mode, отлично для кодинга.',                                 input: '$0.15', output: '$0.60', tier: 'cheap' },
  'gemini-2.5-pro':            { label: '2.5 Pro',      desc: 'Лучшая модель Google. Reasoning, кодинг, анализ.',                                      input: '$1.25', output: '$10',  tier: 'mid' },
  'gemini-2.0-flash':          { label: '2.0 Flash',    desc: 'Предыдущая быстрая модель. Хороша для простых задач.',                                   input: '$0.10', output: '$0.40', tier: 'cheap' },
  'gemini-1.5-pro':            { label: '1.5 Pro',      desc: 'Огромный контекст (2M токенов). Для длинных документов.',                                input: '$1.25', output: '$5',   tier: 'mid' },
  'grok-2':                    { label: 'Grok 2',       desc: 'Модель от xAI. Хороша для дискуссий и анализа.',                                        input: '$2',   output: '$10',  tier: 'mid' },
  'grok-2-vision':             { label: 'Grok 2 Vision', desc: 'Мультимодальная Grok. Понимает изображения.',                                          input: '$2',   output: '$10',  tier: 'mid' },
}

const TIER_LABELS: Record<string, { text: string; color: string; bg: string }> = {
  cheap:     { text: 'Дешёвая',  color: 'text-emerald-300', bg: 'bg-emerald-500/20 border-emerald-400/30' },
  mid:       { text: 'Средняя',  color: 'text-sky-300',     bg: 'bg-sky-500/20 border-sky-400/30' },
  expensive: { text: 'Дорогая',  color: 'text-orange-300',  bg: 'bg-orange-500/20 border-orange-400/30' },
  premium:   { text: 'Премиум',  color: 'text-rose-300',    bg: 'bg-rose-500/20 border-rose-400/30' },
}

const GOOGLE_SERVICES = [
  { key: 'calendar', label: 'Google Calendar', desc: 'События и расписание',   icon: Calendar,    color: 'text-sky-300' },
  { key: 'tasks',    label: 'Google Tasks',    desc: 'Списки задач',           icon: CheckSquare, color: 'text-emerald-300' },
  { key: 'sheets',   label: 'Google Таблицы',  desc: 'Чтение и запись',        icon: Table2,      color: 'text-teal-300' },
  { key: 'docs',     label: 'Google Документы', desc: 'Создание документов',   icon: FileText,    color: 'text-amber-300' },
  { key: 'drive',    label: 'Google Диск',     desc: 'Доступ к файлам',        icon: HardDrive,   color: 'text-purple-300' },
  { key: 'gmail',    label: 'Gmail',           desc: 'Чтение и отправка почты', icon: Mail,       color: 'text-rose-300' },
]

const TABS = [
  { id: 'settings',    label: 'Настройки',    icon: Settings },
  { id: 'prompt',      label: 'Промпт',       icon: Sparkles },
  { id: 'integrations',label: 'Интеграции',   icon: Link2 },
  { id: 'broadcast',   label: 'Автоматизация', icon: Zap },
  { id: 'monitoring',  label: 'Парсинг',      icon: Radio },
  { id: 'analytics',   label: 'Аналитика',    icon: BarChart2 },
] as const

type Tab = typeof TABS[number]['id']
type Modal = null | 'chat' | 'logs'

interface BotData {
  id: number; name: string; is_active: boolean; telegram_token: string
  llm_provider: string; llm_model: string; llm_api_key: string; system_prompt: string
  messages_used: number
}
interface ChatMessage { role: 'user'|'bot'; text: string }
interface LogUser { telegram_user_id: string; telegram_username: string; msg_count: number; last_at: string }
interface Stats { messages_today: number; messages_week: number; messages_total: number; unique_users: number; tokens_input_total: number; tokens_output_total: number; cost_total_usd: number; cost_today_usd: number; daily: {date:string;messages:number;cost:number}[] }
interface GoogleStatus { connected: boolean; email: string; calendar: boolean; drive: boolean; docs: boolean; sheets: boolean; tasks: boolean; gmail: boolean }

/* ═══════════════════════════════════════════════════════════ */
/*                   SUBSCRIPTION BLOCK                       */
/* ═══════════════════════════════════════════════════════════ */

function SubscriptionBlock({ form, setForm }: { form: any; setForm: any }) {
  const rawEnd = form.subscription_end
  const endDateStr = rawEnd ? (() => { try { return new Date(rawEnd).toISOString().slice(0, 10) } catch { return '' } })() : ''
  const endDate = endDateStr ? new Date(endDateStr) : null
  const now = new Date()
  const expired = endDate ? endDate < now : false
  const daysLeft = endDate ? Math.ceil((endDate.getTime() - now.getTime()) / 86400000) : 0

  return (
    <div className="mt-4 space-y-3">
      <div className="space-y-1.5">
        <label className="text-xs text-white/50">Дата окончания подписки</label>
        <input
          type="date"
          value={endDateStr}
          onChange={e => setForm((p: any) => ({ ...p, subscription_end: e.target.value || null }))}
          className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400/50 focus:ring-1 focus:ring-violet-400/20 transition-all [color-scheme:dark]"
        />
      </div>
      {endDate && (
        <div className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium ${expired ? 'bg-red-950 border border-red-800 text-red-400' : 'bg-emerald-950 border border-emerald-800 text-emerald-400'}`}>
          <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${expired ? 'bg-red-400' : 'bg-emerald-400'}`} />
          {expired
            ? 'Подписка истекла — бот отправляет запрос на продление'
            : `Активна — осталось ${daysLeft} ${daysLeft === 1 ? 'день' : daysLeft < 5 ? 'дня' : 'дней'} (до ${endDate.toLocaleDateString('ru')})`}
        </div>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════ */
/*                      GLASS CARD                            */
/* ═══════════════════════════════════════════════════════════ */

function GlassCard({ children, className = '', hover = false, style }: { children: React.ReactNode; className?: string; hover?: boolean; style?: React.CSSProperties }) {
  return (
    <div style={style} className={`
      bg-white/[0.07] backdrop-blur-xl border border-white/[0.1] rounded-2xl
      transition-all duration-300
      ${hover ? 'hover:border-violet-400/25 hover:shadow-lg hover:shadow-violet-500/10 hover:-translate-y-0.5' : ''}
      ${className}
    `}>
      {children}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════ */
/*                      MAIN COMPONENT                        */
/* ═══════════════════════════════════════════════════════════ */

export default function BotDetail() {
  const { id } = useParams<{id:string}>()
  const router  = useRouter()
  const [tab, setTab] = useState<Tab>('settings')
  const [modal, setModal] = useState<Modal>(null)

  // -- Bot data
  const [bot, setBot]           = useState<BotData|null>(null)
  const [form, setForm]         = useState<Partial<BotData>>({})
  const [saving, setSaving]     = useState(false)
  const [saved, setSaved]       = useState(false)
  const [polling, setPolling]   = useState(false)
  const [isRunning, setRunning] = useState(false)
  const [webhookStatus, setWH]  = useState<any>(null)

  // -- LLM
  const [keyStatus, setKS]      = useState<{ok:boolean;msg:string}|null>(null)
  const [checking, setChecking] = useState(false)
  const [apiKeyTouched, setApiKeyTouched] = useState(false)
  const [fbKeyStatus, setFbKS]   = useState<{ok:boolean;msg:string}|null>(null)
  const [fbChecking, setFbChecking] = useState(false)
  const [elKeyStatus, setElKS]   = useState<{ok:boolean;msg:string}|null>(null)
  const [elChecking, setElChecking] = useState(false)
  const [modelDropOpen, setModelDropOpen] = useState(false)
  const [hoveredModel, setHoveredModel]   = useState<string|null>(null)
  const modelDropRef = useRef<HTMLDivElement>(null)

  // -- Chat modal
  const [msgs, setMsgs]   = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [sending, setSend]= useState(false)
  const chatEnd = useRef<HTMLDivElement>(null)

  // -- Logs modal
  const [users, setUsers]       = useState<LogUser[]>([])
  const [selUser, setSelUser]   = useState<string|null>(null)
  const [history, setHistory]   = useState<any[]>([])
  const [logSearch, setLogSearch]= useState('')

  // -- Stats
  const [stats, setStats] = useState<Stats|null>(null)

  // -- Google
  const [gStatus, setGStatus]       = useState<GoogleStatus|null>(null)
  const [gLoading, setGLoading]     = useState(false)
  const [gConnecting, setGConn]     = useState(false)
  const [gUpdating, setGUpdating]   = useState(false)

  // -- Knowledge Base
  const [kbDocs, setKbDocs]         = useState<any[]>([])
  const [kbStats, setKbStats]       = useState<any>(null)
  const [kbLoading, setKbLoading]   = useState(false)
  const [kbUploading, setKbUploading] = useState(false)
  const [kbTextName, setKbTextName] = useState('')
  const [kbTextContent, setKbTextContent] = useState('')
  const [kbShowForm, setKbShowForm] = useState(false)
  const kbFileRef = useRef<HTMLInputElement>(null)

  // -- Broadcast (Рассылки)
  const [broadcasts, setBroadcasts]     = useState<any[]>([])
  const [bcLoading, setBcLoading]       = useState(false)
  const [bcShowForm, setBcShowForm]     = useState(false)
  const [bcSaving, setBcSaving]         = useState(false)
  const [bcForm, setBcForm]             = useState({ message: '', schedule_type: 'once', scheduled_at: '', scheduled_time: '09:00', scheduled_days: [] as string[] })

  // -- Web Search
  const [webSearchEnabled, setWebSearchEnabled] = useState(false)

  // -- Mail
  const [mailStatus, setMailStatus]     = useState<{connected:boolean;provider:string;email:string}>({connected:false,provider:'',email:''})
  const [mailForm, setMailForm]         = useState({provider:'mail.ru',email:'',password:''})
  const [mailConnecting, setMailConn]   = useState(false)
  const [mailShowForm, setMailShowForm] = useState(false)

  // -- Fallback LLM (Быстрый LLM)
  const [fbEnabled, setFbEnabled]       = useState(false)
  const [fbProvider, setFbProvider]     = useState('google')
  const [fbModel, setFbModel]           = useState('gemini-2.0-flash')
  const [fbApiKey, setFbApiKey]         = useState('')
  const [fbKeyTouched, setFbKeyTouched] = useState(false)
  const [fbModelDropOpen, setFbModelDropOpen] = useState(false)
  const fbModelDropRef = useRef<HTMLDivElement>(null)

  // -- Memory
  const [memoryEnabled, setMemoryEnabled]         = useState(true)
  const [userMemories, setUserMemories]           = useState<string[]>([])
  const [memoryEditing, setMemoryEditing]         = useState(false)
  const [memoryEditLines, setMemoryEditLines]     = useState('')
  const [memorySaving, setMemorySaving]           = useState(false)

  // -- Whisper
  const [whisperKey, setWhisperKey]               = useState('')
  const [whisperKeyTouched, setWhisperKeyTouched] = useState(false)
  const [whisperLang, setWhisperLang]             = useState('ru')

  // -- Weather
  const [weatherQuery, setWeatherQuery]       = useState('')
  const [weatherResults, setWeatherResults]   = useState<any[]>([])
  const [weatherSearching, setWeatherSearching] = useState(false)

  // -- Reminders
  const [reminders, setReminders]           = useState<any[]>([])
  const [remindersLoading, setRemindersLoading] = useState(false)

  // -- Monitoring
  const [monitors, setMonitors]           = useState<any[]>([])
  const [monModal, setMonModal]           = useState<'add' | any | null>(null)
  const [monSaving, setMonSaving]         = useState(false)
  const [monRunning, setMonRunning]       = useState<number | null>(null)
  const [kwInput, setKwInput]             = useState('')
  const emptyMon = { name: '', type: 'telegram_channel', source: '', keywords: [] as string[], notify_chat_id: '', interval_minutes: 60, is_active: true }
  const [monForm, setMonForm]             = useState<any>(emptyMon)

  // -- ElevenLabs
  const [elApiKey, setElApiKey]     = useState('')
  const [elVoiceId, setElVoiceId]   = useState('')
  const [elSaving, setElSaving]     = useState(false)
  const [elSaved, setElSaved]       = useState(false)
  const [elKeyTouched, setElKeyTouched] = useState(false)

  // -- Tab fade animation
  const [tabVisible, setTabVisible] = useState(false)

  /* ─── Effects ─── */

  useEffect(() => {
    api.get(`/bots/${id}`).then(r => {
      setBot(r.data); setForm(r.data)
      setWebSearchEnabled(r.data.web_search_enabled || false)
      setMemoryEnabled(r.data.memory_enabled !== false)
      setWhisperLang(r.data.whisper_language || 'ru')
      setElVoiceId(r.data.elevenlabs_voice_id || '')
      if (r.data.fallback_llm_provider) {
        setFbEnabled(true)
        setFbProvider(r.data.fallback_llm_provider)
        setFbModel(r.data.fallback_llm_model || 'gemini-2.0-flash')
      }
      // Evening/weather data is loaded into form via setForm(r.data)
    })
    api.get(`/bots/${id}/polling/status`).then(r => setRunning(r.data.running)).catch(()=>{})
    api.get(`/bots/${id}/webhook`).then(r => setWH(r.data)).catch(()=>{})
    loadGoogleStatus()
    loadKnowledge()
    api.get(`/bots/${id}/mail/status`).then(r => setMailStatus(r.data)).catch(()=>{})
  }, [id])

  useEffect(() => { chatEnd.current?.scrollIntoView({behavior:'smooth'}) }, [msgs])

  useEffect(() => {
    if (!modelDropOpen) return
    const handler = (e: MouseEvent) => {
      if (modelDropRef.current && !modelDropRef.current.contains(e.target as Node)) setModelDropOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [modelDropOpen])

  useEffect(() => {
    if (!fbModelDropOpen) return
    const handler = (e: MouseEvent) => {
      if (fbModelDropRef.current && !fbModelDropRef.current.contains(e.target as Node)) setFbModelDropOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [fbModelDropOpen])

  useEffect(() => {
    const processing = ['pending', 'parsing', 'embedding', 'indexing']
    const hasProcessing = kbDocs.some(d => processing.includes(d.status))
    if (!hasProcessing) return
    const timer = setInterval(() => {
      api.get(`/bots/${id}/knowledge`)
        .then(r => { setKbDocs(r.data.documents || []); setKbStats(r.data.stats || null) })
    }, 2000)
    return () => clearInterval(timer)
  }, [kbDocs])

  useEffect(() => {
    if (modal === 'logs')  api.get(`/bots/${id}/logs`).then(r => setUsers(r.data.users || []))
    if (tab === 'analytics' && !stats) api.get(`/bots/${id}/stats`).then(r => setStats(r.data))
    if (tab === 'monitoring') api.get(`/bots/${id}/monitors`).then(r => setMonitors(r.data)).catch(() => {})
    if (tab === 'broadcast') {
      setBcLoading(true)
      api.get(`/bots/${id}/scheduled-messages`)
        .then(r => setBroadcasts(r.data))
        .finally(() => setBcLoading(false))
      setRemindersLoading(true)
      api.get(`/bots/${id}/reminders`)
        .then(r => setReminders(r.data))
        .finally(() => setRemindersLoading(false))
    }
  }, [modal, tab])

  // Tab fade-in animation
  useEffect(() => {
    setTabVisible(false)
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => setTabVisible(true))
    })
    return () => cancelAnimationFrame(raf)
  }, [tab])

  /* ─── Functions ─── */

  const loadKnowledge = () => {
    setKbLoading(true)
    api.get(`/bots/${id}/knowledge`)
      .then(r => { setKbDocs(r.data.documents || []); setKbStats(r.data.stats || null) })
      .finally(() => setKbLoading(false))
  }

  const uploadKbText = async () => {
    if (!kbTextName.trim() || !kbTextContent.trim()) return
    setKbUploading(true)
    try {
      await api.post(`/bots/${id}/knowledge/upload-text`, { name: kbTextName, text: kbTextContent })
      setKbTextName(''); setKbTextContent(''); setKbShowForm(false)
      loadKnowledge()
    } catch (e: any) { alert(e.response?.data?.message || 'Ошибка загрузки') }
    finally { setKbUploading(false) }
  }

  const uploadKbFile = async (file: File) => {
    setKbUploading(true)
    const fd = new FormData()
    fd.append('file', file)
    try {
      await api.post(`/bots/${id}/knowledge/upload-file`, fd)
      loadKnowledge()
    } catch (e: any) { alert(e.response?.data?.message || 'Ошибка загрузки') }
    finally { setKbUploading(false) }
  }

  const deleteKbDoc = async (doc: any) => {
    if (doc.is_permanent) {
      const ok = confirm(`⚠️ "${doc.name}" — защищённый документ.\n\nУдалить его навсегда? Это действие нельзя отменить.`)
      if (!ok) return
      await api.delete(`/bots/${id}/knowledge/documents/${doc.id}?force=true`)
    } else {
      if (!confirm('Удалить документ?')) return
      await api.delete(`/bots/${id}/knowledge/documents/${doc.id}`)
    }
    loadKnowledge()
  }

  const toggleKbPermanent = async (doc: any) => {
    // Оптимистичное обновление — меняем сразу
    setKbDocs(prev => prev.map((d: any) => d.id === doc.id ? { ...d, is_permanent: !d.is_permanent } : d))
    try {
      await api.patch(`/bots/${id}/knowledge/documents/${doc.id}/toggle-permanent`)
      loadKnowledge()
    } catch (e: any) {
      // Откатываем если ошибка
      setKbDocs(prev => prev.map((d: any) => d.id === doc.id ? { ...d, is_permanent: doc.is_permanent } : d))
      alert(e.response?.data?.message || 'Ошибка при изменении защиты')
    }
  }

  const loadGoogleStatus = () => {
    setGLoading(true)
    api.get(`/bots/${id}/google/status`)
      .then(r => setGStatus(r.data))
      .finally(() => setGLoading(false))
  }

  const loadUserHistory = (userId: string) => {
    setSelUser(userId)
    setMemoryEditing(false)
    api.get(`/bots/${id}/logs/${userId}`).then(r => setHistory(r.data))
    api.get(`/bots/${id}/memories/${userId}`).then(r => {
      setUserMemories(r.data.memories || [])
      setMemoryEditLines((r.data.memories || []).join('\n'))
    }).catch(() => setUserMemories([]))
  }

  const toggleMemory = async (val: boolean) => {
    setMemoryEnabled(val)
    try { await api.put(`/bots/${id}`, { memory_enabled: val }) }
    catch { setMemoryEnabled(!val) }
  }

  const saveMemory = async () => {
    if (!selUser) return
    setMemorySaving(true)
    try {
      const memories = memoryEditLines.split('\n').map(s => s.trim()).filter(Boolean)
      await api.put(`/bots/${id}/memories/${selUser}`, { memories })
      setUserMemories(memories)
      setMemoryEditing(false)
    } finally { setMemorySaving(false) }
  }

  const clearMemory = async (userId: string) => {
    if (!confirm('Очистить всю память о пользователе?')) return
    await api.delete(`/bots/${id}/memories/${userId}`)
    setUserMemories([])
    setMemoryEditLines('')
    setMemoryEditing(false)
  }

  const save = async () => {
    setSaving(true)
    try {
      const payload: any = { ...form }
      if (!apiKeyTouched) delete payload.llm_api_key
      // Fallback LLM
      if (fbEnabled) {
        payload.fallback_llm_provider = fbProvider
        payload.fallback_llm_model = fbModel
        if (fbKeyTouched) payload.fallback_llm_api_key = fbApiKey
      } else {
        payload.fallback_llm_provider = null
        payload.fallback_llm_model = null
        payload.fallback_llm_api_key = null
      }
      // Whisper
      if (whisperKeyTouched) payload.whisper_api_key = whisperKey || null
      payload.whisper_language = whisperLang
      await api.put(`/bots/${id}`, payload)
      setBot(prev => prev ? { ...prev, ...form } as BotData : null)
      setApiKeyTouched(false)
      setFbKeyTouched(false)
      setWhisperKeyTouched(false)
      setSaved(true); setTimeout(() => setSaved(false), 2000)
    } finally { setSaving(false) }
  }

  const checkKey = async () => {
    setChecking(true); setKS(null)
    try {
      const payload: any = { provider: form.llm_provider, model: form.llm_model }
      if (apiKeyTouched) payload.api_key = form.llm_api_key
      else payload.bot_id = id
      const r = await api.post('/llm/test-key', payload)
      setKS({ ok: r.data.valid, msg: r.data.message })
    } catch { setKS({ ok: false, msg: 'Ошибка запроса' }) }
    finally { setChecking(false) }
  }

  const checkFbKey = async () => {
    setFbChecking(true); setFbKS(null)
    try {
      const payload: any = { provider: fbProvider, model: fbModel }
      if (fbKeyTouched && fbApiKey) payload.api_key = fbApiKey
      else payload.bot_id = id
      const r = await api.post('/llm/test-key', payload)
      setFbKS({ ok: r.data.valid, msg: r.data.message })
    } catch { setFbKS({ ok: false, msg: 'Ошибка запроса' }) }
    finally { setFbChecking(false) }
  }

  const checkElKey = async () => {
    setElChecking(true); setElKS(null)
    try {
      const payload: any = {}
      if (elKeyTouched && elApiKey) payload.api_key = elApiKey
      else payload.bot_id = id
      const r = await api.post('/elevenlabs/test-key', payload)
      setElKS({ ok: r.data.valid, msg: r.data.message })
    } catch { setElKS({ ok: false, msg: 'Ошибка запроса' }) }
    finally { setElChecking(false) }
  }

  const togglePolling = async () => {
    setPolling(true)
    try {
      if (isRunning) { await api.post(`/bots/${id}/polling/stop`);  setRunning(false) }
      else           { await api.post(`/bots/${id}/polling/start`); setRunning(true)  }
    } finally { setPolling(false) }
  }

  const registerWebhook = async () => {
    try { const r = await api.post(`/bots/${id}/webhook/register`); setWH(r.data) }
    catch (e: any) { alert(e.response?.data?.error || 'Ошибка') }
  }

  const unregisterWebhook = async () => {
    try { await api.delete(`/bots/${id}/webhook`); setWH(null) }
    catch (e: any) { alert(e.response?.data?.error || 'Ошибка') }
  }

  const sendMsg = async () => {
    if (!input.trim() || sending) return
    const text = input.trim(); setInput('')
    setMsgs(p => [...p, { role:'user', text }])
    setSend(true)
    try {
      const r = await api.post(`/bots/${id}/test-chat`, { message: text })
      setMsgs(p => [...p, { role:'bot', text: r.data.reply }])
    } catch { setMsgs(p => [...p, { role:'bot', text: 'Ошибка при отправке' }]) }
    finally { setSend(false) }
  }

  const clearChat = async () => {
    await api.post(`/bots/${id}/test-chat/clear`)
    setMsgs([])
  }

  const connectGoogle = async () => {
    setGConn(true)
    try {
      const r = await api.get(`/bots/${id}/google/oauth-url`)
      const popup = window.open(r.data.url, 'google_oauth', 'width=500,height=600,left=400,top=100')
      const handler = (e: MessageEvent) => {
        if (e.data?.type === 'google_oauth_success') {
          loadGoogleStatus()
          window.removeEventListener('message', handler)
        }
        if (e.data?.type === 'google_oauth_error') {
          alert('Ошибка: ' + e.data.error)
          window.removeEventListener('message', handler)
        }
        setGConn(false)
      }
      window.addEventListener('message', handler)
      const timer = setInterval(() => {
        if (popup?.closed) { clearInterval(timer); setGConn(false) }
      }, 1000)
    } catch (e: any) {
      alert(e.response?.data?.error || 'Ошибка')
      setGConn(false)
    }
  }

  const disconnectGoogle = async () => {
    if (!confirm('Отключить Google аккаунт?')) return
    await api.delete(`/bots/${id}/google`)
    setGStatus(p => p ? {...p, connected: false, email: ''} : null)
  }

  const toggleGService = async (key: string, val: boolean) => {
    if (!gStatus?.connected) return
    setGUpdating(true)
    try {
      await api.patch(`/bots/${id}/google/services`, { [`google_${key}_enabled`]: val })
      setGStatus(p => p ? {...p, [key]: val} : null)
    } finally { setGUpdating(false) }
  }

  const toggleWebSearch = async (val: boolean) => {
    setWebSearchEnabled(val)
    try { await api.put(`/bots/${id}`, { web_search_enabled: val }) }
    catch { setWebSearchEnabled(!val) }
  }

  const connectMail = async () => {
    if (!mailForm.email || !mailForm.password) return
    setMailConn(true)
    try {
      const r = await api.post(`/bots/${id}/mail/connect`, mailForm)
      setMailStatus({ connected: true, provider: r.data.provider, email: r.data.email })
      setMailShowForm(false)
      setMailForm({ provider: 'mail.ru', email: '', password: '' })
    } catch (e: any) {
      alert(e.response?.data?.error || 'Ошибка подключения')
    } finally { setMailConn(false) }
  }

  const disconnectMail = async () => {
    if (!confirm('Отключить почту?')) return
    await api.delete(`/bots/${id}/mail`)
    setMailStatus({ connected: false, provider: '', email: '' })
  }

  const saveElevenLabs = async () => {
    setElSaving(true)
    try {
      const payload: any = { elevenlabs_voice_id: elVoiceId }
      if (elKeyTouched && elApiKey) payload.elevenlabs_api_key = elApiKey
      if (elKeyTouched && !elApiKey) payload.elevenlabs_api_key = null
      await api.put(`/bots/${id}`, payload)
      setElKeyTouched(false)
      setElSaved(true); setTimeout(() => setElSaved(false), 2000)
    } catch (e: any) { alert(e.response?.data?.message || 'Ошибка сохранения') }
    finally { setElSaving(false) }
  }

  // -- Broadcast actions
  const loadBroadcasts = () => {
    api.get(`/bots/${id}/scheduled-messages`).then((r: any) => setBroadcasts(r.data))
  }

  const deleteReminder = async (remId: number) => {
    await api.delete(`/bots/${id}/reminders/${remId}`)
    setReminders(r => r.filter(x => x.id !== remId))
  }

  const deleteAllReminders = async () => {
    if (!confirm('Удалить все напоминания?')) return
    await api.delete(`/bots/${id}/reminders`)
    setReminders([])
  }

  const bcFormValid = () => {
    if (!bcForm.message.trim()) return false
    if (bcForm.schedule_type === 'once' && !bcForm.scheduled_at) return false
    if ((bcForm.schedule_type === 'daily' || bcForm.schedule_type === 'weekly') && !bcForm.scheduled_time) return false
    if (bcForm.schedule_type === 'weekly' && bcForm.scheduled_days.length === 0) return false
    return true
  }

  const saveBroadcast = async () => {
    if (!bcFormValid()) return
    setBcSaving(true)
    try {
      let scheduled_at = bcForm.scheduled_at
      if (bcForm.schedule_type !== 'once') {
        const today = new Date().toISOString().slice(0, 10)
        scheduled_at = `${today}T${bcForm.scheduled_time}`
      }
      await api.post(`/bots/${id}/scheduled-messages`, {
        message: bcForm.message,
        schedule_type: bcForm.schedule_type,
        scheduled_at,
        scheduled_days: bcForm.schedule_type === 'weekly' ? bcForm.scheduled_days : undefined,
        target_type: 'all',
      })
      setBcShowForm(false)
      setBcForm({ message: '', schedule_type: 'once', scheduled_at: '', scheduled_time: '09:00', scheduled_days: [] as string[] })
      loadBroadcasts()
    } catch (e: any) { alert(e.response?.data?.message || 'Ошибка') }
    finally { setBcSaving(false) }
  }

  const toggleBroadcast = async (bc: any) => {
    const newStatus = bc.status === 'active' ? 'paused' : 'active'
    await api.patch(`/bots/${id}/scheduled-messages/${bc.id}`, { status: newStatus })
    loadBroadcasts()
  }

  const deleteBroadcast = async (bcId: number) => {
    await api.delete(`/bots/${id}/scheduled-messages/${bcId}`)
    loadBroadcasts()
  }

  // -- Weather city search
  const searchCity = async (query: string) => {
    setWeatherQuery(query)
    if (query.length < 2) { setWeatherResults([]); return }
    setWeatherSearching(true)
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=ru`)
      const data = await r.json()
      setWeatherResults(data.results || [])
    } catch { setWeatherResults([]) }
    finally { setWeatherSearching(false) }
  }

  const selectCity = (city: any) => {
    setForm((p: any) => ({ ...p, weather_city: city.name, weather_lat: city.latitude, weather_lon: city.longitude }))
    setWeatherQuery('')
    setWeatherResults([])
  }

  const clearWeather = () => {
    setForm((p: any) => ({ ...p, weather_city: null, weather_lat: null, weather_lon: null }))
  }

  /* ─── Computed ─── */

  const prov = PROVIDERS.find(p => p.id === form.llm_provider) || PROVIDERS[0]

  const hasChanges = bot ? (
    form.name !== bot.name ||
    form.telegram_token !== bot.telegram_token ||
    form.is_active !== bot.is_active ||
    form.llm_provider !== bot.llm_provider ||
    form.llm_model !== bot.llm_model ||
    apiKeyTouched ||
    form.system_prompt !== bot.system_prompt ||
    (form as any).morning_enabled !== (bot as any).morning_enabled ||
    (form as any).morning_time !== (bot as any).morning_time ||
    (form as any).morning_timezone !== (bot as any).morning_timezone ||
    (form as any).morning_tasks !== (bot as any).morning_tasks ||
    (form as any).morning_calendar !== (bot as any).morning_calendar ||
    (form as any).morning_mail !== (bot as any).morning_mail ||
    fbKeyTouched ||
    fbEnabled !== !!(bot as any).fallback_llm_provider ||
    (fbEnabled && fbProvider !== ((bot as any).fallback_llm_provider || 'google')) ||
    (fbEnabled && fbModel !== ((bot as any).fallback_llm_model || 'gemini-2.0-flash')) ||
    (form as any).evening_enabled !== (bot as any).evening_enabled ||
    (form as any).evening_time !== (bot as any).evening_time ||
    (form as any).evening_tasks !== (bot as any).evening_tasks ||
    (form as any).evening_calendar !== (bot as any).evening_calendar ||
    (form as any).evening_mail !== (bot as any).evening_mail ||
    (form as any).weather_city !== (bot as any).weather_city ||
    (form as any).weather_lat !== (bot as any).weather_lat ||
    (form as any).weather_lon !== (bot as any).weather_lon ||
    whisperKeyTouched ||
    whisperLang !== ((bot as any).whisper_language || 'ru') ||
    (form as any).weekly_enabled !== (bot as any).weekly_enabled ||
    (form as any).weekly_day !== (bot as any).weekly_day ||
    (form as any).weekly_time !== (bot as any).weekly_time ||
    (form as any).weekly_tasks !== (bot as any).weekly_tasks ||
    (form as any).weekly_calendar !== (bot as any).weekly_calendar ||
    (form as any).weekly_mail !== (bot as any).weekly_mail ||
    (form as any).weekly_stats !== (bot as any).weekly_stats ||
    (form as any).group_enabled !== (bot as any).group_enabled ||
    (form as any).group_mode !== (bot as any).group_mode ||
    (form as any).group_keywords !== (bot as any).group_keywords ||
    (form as any).subscription_enabled !== (bot as any).subscription_enabled ||
    (form as any).subscription_end !== (bot as any).subscription_end
  ) : false

  const currentModelInfo = MODEL_INFO[form.llm_model || '']
  const currentTier = currentModelInfo ? TIER_LABELS[currentModelInfo.tier] : null

  /* ─── Loading ─── */

  if (!bot) return (
    <div className="flex items-center justify-center h-screen">
      <div className="relative">
        <div className="absolute inset-0 blur-2xl bg-violet-500/30 rounded-full animate-pulse" />
        <Loader2 className="w-10 h-10 animate-spin text-violet-300 relative" />
      </div>
    </div>
  )

  /* ═══════════════════════════════════════════════════════════ */
  /*                          RENDER                            */
  /* ═══════════════════════════════════════════════════════════ */

  return (
    <div className="flex flex-col h-[calc(100vh-48px)] relative">

      {/* ═══ Nebula glow orbs ═══ */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 w-[500px] h-[500px] bg-violet-500/[0.12] rounded-full blur-[100px]" />
        <div className="absolute top-1/3 -right-32 w-[400px] h-[400px] bg-cyan-500/[0.08] rounded-full blur-[100px]" />
        <div className="absolute -bottom-40 left-1/3 w-[450px] h-[450px] bg-fuchsia-500/[0.06] rounded-full blur-[100px]" />
      </div>

      {/* ═══ HEADER ═══ */}
      <div className="relative z-10 shrink-0 mb-5">
        <GlassCard className="p-4">
          <div className="flex items-center gap-4">
            <button onClick={() => router.push('/dashboard/bots')}
              className="p-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] hover:border-violet-400/30 transition-all duration-200">
              <ArrowLeft className="w-5 h-5 text-white/70" />
            </button>
            <div className="flex-1 min-w-0">
              <h1 className="text-xl font-bold text-white truncate">{bot.name}</h1>
              <p className="text-xs text-white/40 mt-0.5">{prov.emoji} {prov.name} · {bot.llm_model || 'модель не выбрана'}</p>
            </div>
            <div className="flex items-center gap-2.5 mr-2">
              <div className={`w-2.5 h-2.5 rounded-full transition-all duration-500 ${
                isRunning ? 'bg-emerald-400 shadow-lg shadow-emerald-400/60 animate-pulse' : 'bg-white/20'
              }`} />
              <span className="text-xs text-white/50">{isRunning ? 'Онлайн' : 'Офлайн'}</span>
            </div>
            <button onClick={() => setModal('chat')} title="Тест-чат"
              className="p-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 shadow-lg shadow-violet-500/30 transition-all duration-200 hover:shadow-violet-400/40 hover:-translate-y-0.5">
              <MessageSquare className="w-4 h-4 text-white" />
            </button>
          </div>
        </GlassCard>
      </div>

      {/* ═══ TAB BAR ═══ */}
      <div className="relative z-10 shrink-0 mb-5">
        <div className="flex gap-2">
          {TABS.map(t => {
            const active = tab === t.id
            return (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium transition-all duration-300 ${
                  active
                    ? 'bg-gradient-to-r from-violet-500 via-purple-500 to-cyan-500 text-white shadow-lg shadow-violet-500/30'
                    : 'bg-white/[0.05] text-white/50 hover:bg-white/[0.1] hover:text-white/70 border border-white/[0.06] hover:border-violet-400/20'
                }`}>
                <t.icon className="w-4 h-4" />
                {t.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* ═══ TAB CONTENT ═══ */}
      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto pr-1">
        <div className={`transition-all duration-300 ease-out ${tabVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`}>

          {/* ────── TAB: SETTINGS ────── */}
          {tab === 'settings' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-5">
                {/* Основное */}
                <GlassCard className="p-5" hover>
                  <h3 className="text-xs font-semibold text-violet-300/70 uppercase tracking-wider mb-4">Основное</h3>
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs text-white/50">Название</label>
                      <input value={form.name||''} onChange={e=>setForm(p=>({...p,name:e.target.value}))}
                        className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 focus:ring-1 focus:ring-violet-400/20 transition-all" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs text-white/50">Telegram Token</label>
                      <input value={form.telegram_token||''} onChange={e=>setForm(p=>({...p,telegram_token:e.target.value}))}
                        placeholder="1234567890:AABBcc..."
                        className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2.5 text-xs font-mono text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 focus:ring-1 focus:ring-violet-400/20 transition-all" />
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span className="text-sm text-white/80">Активен</span>
                      <button onClick={() => setForm(p => ({...p, is_active: !p.is_active}))}
                        className={`transition-all duration-300 ${form.is_active ? 'text-violet-400 drop-shadow-[0_0_8px_rgba(139,92,246,0.6)]' : 'text-white/20'}`}>
                        {form.is_active ? <ToggleRight className="w-8 h-8" /> : <ToggleLeft className="w-8 h-8" />}
                      </button>
                    </div>
                  </div>
                </GlassCard>

                {/* LLM Провайдер */}
                <GlassCard className="p-5" hover>
                  <h3 className="text-xs font-semibold text-violet-300/70 uppercase tracking-wider mb-4">LLM Провайдер</h3>
                  <div className="space-y-4">
                    <div className="grid grid-cols-4 gap-2">
                      {PROVIDERS.map(p => (
                        <button key={p.id} onClick={() => setForm(f=>({...f,llm_provider:p.id,llm_model:p.models[0]}))}
                          className={`p-3 rounded-xl border text-xs flex flex-col items-center gap-1 transition-all duration-300 ${
                            form.llm_provider===p.id
                              ? 'border-violet-400/50 bg-violet-500/20 text-white shadow-lg shadow-violet-500/15'
                              : 'border-white/[0.08] bg-white/[0.04] text-white/40 hover:border-violet-400/20 hover:bg-white/[0.08]'
                          }`}>
                          <span className="text-lg">{p.emoji}</span>
                          <span className="text-[10px]">{p.name}</span>
                        </button>
                      ))}
                    </div>

                    {/* Model selector */}
                    <div className="space-y-1.5 relative" ref={modelDropRef}>
                      <label className="text-xs text-white/50">Модель</label>
                      <button onClick={() => setModelDropOpen(!modelDropOpen)}
                        className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2.5 text-sm text-white text-left focus:outline-none focus:border-violet-400/50 transition-all flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span>{currentModelInfo?.label || form.llm_model || 'Выберите модель'}</span>
                          {currentTier && (
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-md border ${currentTier.bg} ${currentTier.color}`}>
                              {currentTier.text}
                            </span>
                          )}
                        </div>
                        <svg className={`w-4 h-4 text-white/30 transition-transform duration-200 ${modelDropOpen ? 'rotate-180' : ''}`}
                          fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>

                      {modelDropOpen && (
                        <div className="absolute z-50 w-full mt-1 bg-slate-900/95 backdrop-blur-xl border border-white/[0.12] rounded-xl shadow-2xl shadow-black/50 overflow-hidden">
                          <div className="max-h-[320px] overflow-y-auto">
                            {prov.models.map(m => {
                              const info = MODEL_INFO[m]
                              const tier = info ? TIER_LABELS[info.tier] : null
                              const isSelected = form.llm_model === m
                              const isHovered = hoveredModel === m
                              return (
                                <div key={m} className="relative">
                                  <button
                                    onClick={() => { setForm(p=>({...p, llm_model: m})); setModelDropOpen(false) }}
                                    onMouseEnter={() => setHoveredModel(m)}
                                    onMouseLeave={() => setHoveredModel(null)}
                                    className={`w-full text-left px-4 py-3 transition-all duration-150 border-b border-white/[0.04] last:border-0 ${
                                      isSelected ? 'bg-violet-500/15' : 'hover:bg-white/[0.06]'
                                    }`}>
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-violet-400 shadow-[0_0_6px_rgba(139,92,246,0.6)]" />}
                                        <span className={`text-sm ${isSelected ? 'text-white font-medium' : 'text-white/80'}`}>{info?.label || m}</span>
                                        {tier && (
                                          <span className={`text-[10px] px-1.5 py-0.5 rounded-md border ${tier.bg} ${tier.color}`}>{tier.text}</span>
                                        )}
                                      </div>
                                      {info && (
                                        <span className="text-[10px] text-white/25 font-mono">{info.input}/{info.output}</span>
                                      )}
                                    </div>
                                  </button>
                                  {isHovered && info && (
                                    <div className="absolute right-full top-0 mr-2 w-64 z-[60] pointer-events-none">
                                      <div className="bg-slate-900/95 backdrop-blur-xl border border-white/[0.12] rounded-xl p-3.5 shadow-2xl shadow-black/60">
                                        <p className="text-xs font-semibold text-white mb-1.5">{info.label}</p>
                                        <p className="text-[11px] text-white/50 leading-relaxed mb-2.5">{info.desc}</p>
                                        <div className="flex items-center gap-3 text-[10px]">
                                          <div className="flex items-center gap-1">
                                            <span className="text-white/30">Вход:</span>
                                            <span className="text-emerald-300 font-mono font-medium">{info.input}</span>
                                            <span className="text-white/20">/1M</span>
                                          </div>
                                          <div className="flex items-center gap-1">
                                            <span className="text-white/30">Выход:</span>
                                            <span className="text-amber-300 font-mono font-medium">{info.output}</span>
                                            <span className="text-white/20">/1M</span>
                                          </div>
                                        </div>
                                        {tier && (
                                          <div className={`mt-2 text-[10px] ${tier.color}`}>
                                            {info.tier === 'cheap' && '~ $0.01-0.05 за типичный запрос'}
                                            {info.tier === 'mid' && '~ $0.05-0.20 за типичный запрос'}
                                            {info.tier === 'expensive' && '~ $0.20-0.50 за типичный запрос'}
                                            {info.tier === 'premium' && '~ $0.50-1.00+ за типичный запрос'}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* API Key */}
                    <div className="space-y-1.5">
                      <label className="text-xs text-white/50">API Ключ</label>
                      <input type={apiKeyTouched ? "text" : "password"}
                        value={apiKeyTouched ? (form.llm_api_key||'') : ((bot as any)?.llm_api_key_masked || form.llm_api_key || '')}
                        onChange={e => { setApiKeyTouched(true); setForm(p=>({...p, llm_api_key: e.target.value})) }}
                        onFocus={() => { if (!apiKeyTouched) { setApiKeyTouched(true); setForm(p=>({...p, llm_api_key: ''})) } }}
                        placeholder="sk-..."
                        className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2.5 text-xs font-mono text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 focus:ring-1 focus:ring-violet-400/20 transition-all" />
                      <button onClick={checkKey} disabled={checking || (!apiKeyTouched && !(bot as any)?.llm_api_key_masked) || (apiKeyTouched && !form.llm_api_key)}
                        className="w-full mt-1 py-2 bg-white/[0.06] border border-white/[0.08] rounded-xl text-xs text-white/60 hover:bg-white/[0.12] hover:text-white/80 disabled:opacity-30 transition-all duration-200">
                        {checking ? <Loader2 className="w-3 h-3 animate-spin mx-auto" /> : 'Проверить ключ'}
                      </button>
                      {keyStatus && (
                        <div className={`flex items-center gap-1.5 text-xs mt-1 ${keyStatus.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
                          {keyStatus.ok ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                          {keyStatus.msg}
                        </div>
                      )}
                    </div>
                  </div>
                </GlassCard>

                {/* Быстрый LLM (Fallback) */}
                <GlassCard className="p-5" hover>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-xs font-semibold text-emerald-300/70 uppercase tracking-wider">Быстрый LLM (резерв)</h3>
                      <p className="text-[10px] text-white/30 mt-0.5">Дешёвая модель для чата + резерв при ошибке основного</p>
                    </div>
                    <button onClick={() => setFbEnabled(!fbEnabled)} className="transition-all duration-300">
                      {fbEnabled
                        ? <ToggleRight className="w-8 h-8 text-emerald-400" />
                        : <ToggleLeft className="w-8 h-8 text-white/20" />}
                    </button>
                  </div>

                  {fbEnabled && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-4 gap-2">
                        {PROVIDERS.map(p => (
                          <button key={p.id} onClick={() => { setFbProvider(p.id); setFbModel(p.models[0]) }}
                            className={`p-3 rounded-xl border text-xs flex flex-col items-center gap-1 transition-all duration-300 ${
                              fbProvider === p.id
                                ? 'border-emerald-400/50 bg-emerald-500/20 text-white shadow-lg shadow-emerald-500/15'
                                : 'border-white/[0.08] bg-white/[0.04] text-white/40 hover:border-emerald-400/20 hover:bg-white/[0.08]'
                            }`}>
                            <span className="text-lg">{p.emoji}</span>
                            <span className="text-[10px]">{p.name}</span>
                          </button>
                        ))}
                      </div>

                      {/* Fallback Model selector */}
                      <div className="space-y-1.5 relative" ref={fbModelDropRef}>
                        <label className="text-xs text-white/50">Модель</label>
                        {(() => {
                          const fbProv = PROVIDERS.find(p => p.id === fbProvider) || PROVIDERS[2]
                          const fbInfo = MODEL_INFO[fbModel]
                          const fbTier = fbInfo ? TIER_LABELS[fbInfo.tier] : null
                          return (
                            <>
                              <button onClick={() => setFbModelDropOpen(!fbModelDropOpen)}
                                className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2.5 text-sm text-white text-left focus:outline-none focus:border-emerald-400/50 transition-all flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span>{fbInfo?.label || fbModel}</span>
                                  {fbTier && (
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded-md border ${fbTier.bg} ${fbTier.color}`}>
                                      {fbTier.text}
                                    </span>
                                  )}
                                </div>
                                <svg className={`w-4 h-4 text-white/30 transition-transform duration-200 ${fbModelDropOpen ? 'rotate-180' : ''}`}
                                  fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                </svg>
                              </button>
                              {fbModelDropOpen && (
                                <div className="absolute z-50 w-full mt-1 bg-slate-900/95 backdrop-blur-xl border border-white/[0.12] rounded-xl shadow-2xl shadow-black/50 overflow-hidden">
                                  <div className="max-h-[280px] overflow-y-auto">
                                    {fbProv.models.map(m => {
                                      const info = MODEL_INFO[m]
                                      const tier = info ? TIER_LABELS[info.tier] : null
                                      const isSelected = fbModel === m
                                      return (
                                        <button key={m}
                                          onClick={() => { setFbModel(m); setFbModelDropOpen(false) }}
                                          className={`w-full text-left px-4 py-3 transition-all duration-150 border-b border-white/[0.04] last:border-0 ${
                                            isSelected ? 'bg-emerald-500/15' : 'hover:bg-white/[0.06]'
                                          }`}>
                                          <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                              {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.6)]" />}
                                              <span className={`text-sm ${isSelected ? 'text-white font-medium' : 'text-white/80'}`}>{info?.label || m}</span>
                                              {tier && (
                                                <span className={`text-[10px] px-1.5 py-0.5 rounded-md border ${tier.bg} ${tier.color}`}>{tier.text}</span>
                                              )}
                                            </div>
                                            {info && (
                                              <span className="text-[10px] text-white/25 font-mono">{info.input}/{info.output}</span>
                                            )}
                                          </div>
                                        </button>
                                      )
                                    })}
                                  </div>
                                </div>
                              )}
                            </>
                          )
                        })()}
                      </div>

                      {/* Fallback API Key */}
                      <div className="space-y-1.5">
                        <label className="text-xs text-white/50">API Ключ</label>
                        <input type={fbKeyTouched ? "text" : "password"}
                          value={fbKeyTouched ? fbApiKey : ((bot as any)?.fallback_llm_provider ? '••••••••••••••••' : '')}
                          onChange={e => { setFbKeyTouched(true); setFbApiKey(e.target.value) }}
                          onFocus={() => { if (!fbKeyTouched) { setFbKeyTouched(true); setFbApiKey('') } }}
                          placeholder="sk-..."
                          className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2.5 text-xs font-mono text-white placeholder:text-white/20 focus:outline-none focus:border-emerald-400/50 focus:ring-1 focus:ring-emerald-400/20 transition-all" />
                        <button onClick={checkFbKey} disabled={fbChecking || (!fbKeyTouched && !(bot as any)?.fallback_llm_provider)}
                          className="w-full mt-1 py-2 bg-white/[0.06] border border-white/[0.08] rounded-xl text-xs text-white/60 hover:bg-white/[0.12] hover:text-white/80 disabled:opacity-30 transition-all duration-200">
                          {fbChecking ? <Loader2 className="w-3 h-3 animate-spin mx-auto" /> : 'Проверить ключ'}
                        </button>
                        {fbKeyStatus && (
                          <div className={`flex items-center gap-1.5 text-xs mt-1 ${fbKeyStatus.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
                            {fbKeyStatus.ok ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                            {fbKeyStatus.msg}
                          </div>
                        )}
                      </div>

                      {/* Подсказка */}
                      <div className="bg-emerald-500/[0.08] border border-emerald-400/20 rounded-xl p-3">
                        <p className="text-[11px] text-emerald-200/60 leading-relaxed">
                          <Zap className="w-3 h-3 inline mr-1 -mt-0.5" />
                          Простые сообщения пойдут через быстрый LLM. Задачи с инструментами (Google, почта, база знаний) — через основной. При ошибке одного — второй подхватит.
                        </p>
                      </div>
                    </div>
                  )}
                </GlassCard>
              </div>

              {/* Telegram */}
              <GlassCard className="p-5" hover>
                <h3 className="text-xs font-semibold text-violet-300/70 uppercase tracking-wider mb-4">Telegram</h3>
                <div className="flex gap-3">
                  <button onClick={togglePolling} disabled={polling}
                    className={`flex-1 py-3 rounded-xl font-medium transition-all duration-300 text-sm ${
                      isRunning
                        ? 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 border border-rose-400/20'
                        : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 border border-emerald-400/20'
                    }`}>
                    {polling ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : isRunning ? 'Остановить polling' : 'Запустить polling'}
                  </button>
                  {webhookStatus?.url ? (
                    <button onClick={unregisterWebhook}
                      className="flex-1 py-3 rounded-xl bg-orange-500/15 text-orange-300 hover:bg-orange-500/25 border border-orange-400/20 text-sm font-medium transition-all duration-300">
                      Убрать Webhook
                    </button>
                  ) : (
                    <button onClick={registerWebhook}
                      className="flex-1 py-3 rounded-xl bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 border border-sky-400/20 text-sm font-medium transition-all duration-300">
                      Установить Webhook
                    </button>
                  )}
                </div>
                {webhookStatus?.url && (
                  <p className="text-[11px] text-white/30 font-mono mt-3 truncate">{webhookStatus.url}</p>
                )}
              </GlassCard>

              {/* ═══ РАБОТА В ГРУППАХ ═══ */}
              <GlassCard className={`p-6 transition-all duration-300 ${(form as any).group_enabled !== false ? 'border-violet-400/20' : ''}`}>
                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-all duration-300 ${
                      (form as any).group_enabled !== false
                        ? 'bg-violet-500/20 border-violet-400/25' : 'bg-white/[0.06] border-white/[0.08]'
                    }`}>
                      <MessageSquare className={`w-5 h-5 transition-all duration-300 ${(form as any).group_enabled !== false ? 'text-violet-300' : 'text-white/20'}`} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white/90">Работа в группах</h3>
                      <p className="text-[11px] text-white/40 mt-0.5">Как бот отвечает в Telegram-группах</p>
                    </div>
                  </div>
                  <button onClick={() => setForm((p: any) => ({...p, group_enabled: !(p.group_enabled !== false)}))}
                    className="transition-colors">
                    {(form as any).group_enabled !== false
                      ? <ToggleRight className="w-8 h-8 text-violet-400" />
                      : <ToggleLeft className="w-8 h-8 text-white/20" />
                    }
                  </button>
                </div>

                {(form as any).group_enabled !== false && (
                  <div className="space-y-4">
                    {/* Режим ответа */}
                    <div>
                      <p className="text-xs text-white/50 mb-2.5 font-medium">Когда отвечать</p>
                      <div className="space-y-2">
                        {[
                          { value: 'mention', label: 'Только при @упоминании',    desc: 'Отвечает когда написали @botname или ответили на его сообщение' },
                          { value: 'keyword', label: 'По ключевым словам',         desc: 'Отвечает если сообщение содержит одно из заданных слов' },
                          { value: 'always',  label: 'На все сообщения',           desc: 'Отвечает на каждое сообщение в группе' },
                        ].map(opt => {
                          const active = ((form as any).group_mode || 'mention') === opt.value
                          return (
                            <button key={opt.value}
                              onClick={() => setForm((p: any) => ({...p, group_mode: opt.value}))}
                              className={`w-full flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all duration-200 ${
                                active
                                  ? 'bg-violet-500/15 border-violet-400/30'
                                  : 'bg-white/[0.03] border-white/[0.06] hover:bg-white/[0.06]'
                              }`}>
                              <div className={`w-4 h-4 rounded-full border-2 mt-0.5 shrink-0 flex items-center justify-center transition-all ${
                                active ? 'border-violet-400' : 'border-white/20'
                              }`}>
                                {active && <div className="w-2 h-2 rounded-full bg-violet-400" />}
                              </div>
                              <div>
                                <p className={`text-sm font-medium transition-colors ${active ? 'text-white/90' : 'text-white/50'}`}>{opt.label}</p>
                                <p className="text-[11px] text-white/30 mt-0.5">{opt.desc}</p>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* Ключевые слова */}
                    {((form as any).group_mode || 'mention') === 'keyword' && (
                      <div>
                        <label className="text-xs text-white/50 mb-1.5 block font-medium">Ключевые слова</label>
                        <input
                          value={(form as any).group_keywords || ''}
                          onChange={e => setForm((p: any) => ({...p, group_keywords: e.target.value}))}
                          placeholder="помощь, бот, вопрос, заказ"
                          className="w-full bg-white/[0.06] border border-white/[0.08] rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 transition-all"
                        />
                        <p className="text-[11px] text-white/25 mt-1.5">Через запятую. Регистр не важен. Бот также отвечает на @упоминания и реплай.</p>
                      </div>
                    )}

                    {((form as any).group_mode || 'mention') === 'always' && (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/20">
                        <p className="text-[11px] text-amber-300/80">⚠️ Режим «Все сообщения» создаёт высокую нагрузку в активных группах и увеличивает расходы на токены.</p>
                      </div>
                    )}
                  </div>
                )}

                {!(form as any).group_enabled && (form as any).group_enabled !== undefined && (
                  <p className="text-[11px] text-white/30 text-center">Бот игнорирует все сообщения в группах</p>
                )}
              </GlassCard>

              {/* Подписка */}
              <GlassCard className={`p-5 transition-all duration-300 ${(form as any).subscription_enabled ? 'border-violet-400/30 shadow-lg shadow-violet-500/10' : ''}`}>
                <div className="flex items-center justify-between mb-1">
                  <div>
                    <h3 className="text-xs font-semibold text-violet-300/70 uppercase tracking-wider">Подписка</h3>
                    <p className="text-[11px] text-white/30 mt-0.5">Ограничение доступа к боту по сроку</p>
                  </div>
                  <button onClick={() => setForm((p: any) => ({...p, subscription_enabled: !p.subscription_enabled}))}
                    className={`transition-all duration-300 ${(form as any).subscription_enabled ? 'text-violet-400 drop-shadow-[0_0_8px_rgba(139,92,246,0.6)]' : 'text-white/20'}`}>
                    {(form as any).subscription_enabled ? <ToggleRight className="w-8 h-8" /> : <ToggleLeft className="w-8 h-8" />}
                  </button>
                </div>

                {(form as any).subscription_enabled && (
                  <SubscriptionBlock form={form} setForm={setForm} />
                )}
              </GlassCard>

              {/* Удалить бота */}
              <button onClick={async () => {
                if (!confirm(`Удалить бота "${bot.name}"? Все логи и данные будут удалены безвозвратно.`)) return
                await api.delete(`/bots/${id}`)
                router.push('/dashboard/bots')
              }} className="flex items-center justify-center gap-2 py-3 rounded-xl bg-rose-500/10 text-rose-400/60 hover:bg-rose-500/20 hover:text-rose-300 text-sm font-medium transition-all duration-300 w-full border border-rose-500/10 hover:border-rose-400/20">
                <Trash2 className="w-4 h-4" /> Удалить бота
              </button>
            </div>
          )}

          {/* ────── TAB: PROMPT ────── */}
          {tab === 'prompt' && (
            <GlassCard className="p-5 flex flex-col" style={{minHeight: 'calc(100vh - 230px)'}}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-violet-300/70 uppercase tracking-wider">Системный промпт</h3>
                <span className="text-xs text-white/30">{(form.system_prompt||'').length} симв.</span>
              </div>
              <p className="text-xs text-white/30 mb-4 leading-relaxed">
                Опишите, кто этот бот, как себя вести, логику работы.
                Подключённые Google-сервисы добавляются автоматически.
              </p>
              <textarea
                value={form.system_prompt||''}
                onChange={e=>setForm(p=>({...p,system_prompt:e.target.value}))}
                placeholder={"Ты — полезный ассистент компании.\n\nОтвечай чётко и по делу. Используй Google Calendar для управления расписанием."}
                className="flex-1 w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-5 py-4 text-sm text-white/90 placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 focus:ring-1 focus:ring-violet-400/20 resize-none leading-relaxed transition-all"
              />
            </GlassCard>

          )}

          {/* ────── TAB: INTEGRATIONS ────── */}
          {tab === 'integrations' && (
            <div className="grid grid-cols-2 gap-5">
              {/* Google */}
              <GlassCard className="p-5" hover>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500/25 to-rose-500/25 border border-white/[0.12] flex items-center justify-center text-lg font-bold text-white/80">G</div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-white/90">Google Аккаунт</h3>
                    {gStatus?.connected ? (
                      <p className="text-xs text-emerald-300 truncate">{gStatus.email}</p>
                    ) : (
                      <p className="text-xs text-white/30">Не подключён</p>
                    )}
                  </div>
                </div>

                {gLoading ? (
                  <div className="flex items-center gap-2 text-white/40 text-xs"><Loader2 className="w-3 h-3 animate-spin" />Загрузка...</div>
                ) : gStatus?.connected ? (
                  <>
                    <div className="space-y-1 mb-4">
                      {GOOGLE_SERVICES.map(svc => {
                        const enabled = gStatus ? gStatus[svc.key as keyof GoogleStatus] as boolean : false
                        return (
                          <div key={svc.key} className="flex items-center justify-between py-2.5 px-3 rounded-xl hover:bg-white/[0.04] transition-all duration-200">
                            <div className="flex items-center gap-2.5">
                              <svc.icon className={`w-4 h-4 ${svc.color}`} />
                              <div>
                                <p className="text-xs font-medium text-white/80">{svc.label}</p>
                                <p className="text-[10px] text-white/30">{svc.desc}</p>
                              </div>
                            </div>
                            <button
                              disabled={gUpdating}
                              onClick={() => toggleGService(svc.key, !enabled)}
                              className={`transition-all duration-300 disabled:opacity-30 ${enabled ? 'text-violet-400 drop-shadow-[0_0_8px_rgba(139,92,246,0.5)]' : 'text-white/20'}`}
                            >
                              {enabled ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6" />}
                            </button>
                          </div>
                        )
                      })}
                    </div>
                    <button onClick={disconnectGoogle}
                      className="w-full py-2.5 text-xs bg-rose-500/10 text-rose-300/70 rounded-xl hover:bg-rose-500/20 hover:text-rose-300 border border-rose-500/10 transition-all duration-200">
                      Отключить аккаунт
                    </button>
                  </>
                ) : (
                  <button onClick={connectGoogle} disabled={gConnecting}
                    className="w-full py-3 bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 rounded-xl text-sm font-medium transition-all duration-300 disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-violet-500/25">
                    {gConnecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
                    Подключить Google
                  </button>
                )}
              </GlassCard>

              {/* Инструменты */}
              <div className="space-y-5">
                {/* Веб-поиск */}
                <GlassCard className="p-5" hover>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/25 flex items-center justify-center">
                        <Globe className="w-5 h-5 text-cyan-300" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-white/90">Поиск в интернете</h3>
                        <p className="text-xs text-white/30">Актуальная информация из сети</p>
                      </div>
                    </div>
                    <button onClick={() => toggleWebSearch(!webSearchEnabled)}
                      className={`transition-all duration-300 ${webSearchEnabled ? 'text-violet-400 drop-shadow-[0_0_8px_rgba(139,92,246,0.5)]' : 'text-white/20'}`}>
                      {webSearchEnabled ? <ToggleRight className="w-7 h-7" /> : <ToggleLeft className="w-7 h-7" />}
                    </button>
                  </div>
                </GlassCard>

                {/* Память о пользователе */}
                <GlassCard className="p-5" hover>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-300 ${memoryEnabled ? 'bg-violet-500/20 border border-violet-400/25' : 'bg-white/[0.06] border border-white/[0.08]'}`}>
                        <BookOpen className={`w-5 h-5 transition-all duration-300 ${memoryEnabled ? 'text-violet-300' : 'text-white/20'}`} />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-white/90">Память о пользователе</h3>
                        <p className="text-xs text-white/30">Бот запоминает факты из разговоров</p>
                      </div>
                    </div>
                    <button onClick={() => toggleMemory(!memoryEnabled)}
                      className={`transition-all duration-300 ${memoryEnabled ? 'text-violet-400 drop-shadow-[0_0_8px_rgba(139,92,246,0.5)]' : 'text-white/20'}`}>
                      {memoryEnabled ? <ToggleRight className="w-7 h-7" /> : <ToggleLeft className="w-7 h-7" />}
                    </button>
                  </div>
                  {memoryEnabled && (
                    <p className="text-[11px] text-violet-300/50 mt-3 pl-[52px]">
                      Просмотр и редактирование памяти — в разделе Логи → выберите пользователя
                    </p>
                  )}
                </GlassCard>

                {/* Whisper — голосовые входящие */}
                <GlassCard className={`p-5 transition-all duration-300 ${whisperKey || whisperKeyTouched ? 'border-teal-400/25' : ''}`} hover>
                  <div className="flex items-center gap-3 mb-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-300 ${whisperKey || whisperKeyTouched ? 'bg-teal-500/20 border border-teal-400/25' : 'bg-white/[0.06] border border-white/[0.08]'}`}>
                      <Volume2 className={`w-5 h-5 transition-all duration-300 ${whisperKey || whisperKeyTouched ? 'text-teal-300' : 'text-white/20'}`} />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-sm font-semibold text-white/90">Голосовые сообщения (Whisper)</h3>
                      <p className="text-xs text-white/30">Расшифровка голосовых — OpenAI Whisper-1, $0.006/мин</p>
                    </div>
                  </div>
                  <div className="mt-4 space-y-3">
                    <div className="relative">
                      <input
                        type="password"
                        value={whisperKeyTouched ? whisperKey : (whisperKey ? '••••••••••••' : '')}
                        onChange={e => { setWhisperKey(e.target.value); setWhisperKeyTouched(true) }}
                        placeholder="OpenAI API ключ (sk-...)"
                        className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2.5 text-xs text-white placeholder:text-white/20 focus:outline-none focus:border-teal-400/50 transition-all pr-24"
                      />
                      {(bot as any)?.whisper_api_key && !whisperKeyTouched && (
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-teal-300/60 bg-teal-500/10 px-2 py-0.5 rounded-full">Подключён</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="text-xs text-white/40 w-16 flex-shrink-0">Язык</label>
                      <select
                        value={whisperLang}
                        onChange={e => setWhisperLang(e.target.value)}
                        className="flex-1 bg-white/[0.06] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-400/50 transition-all"
                      >
                        <option value="ru">Русский</option>
                        <option value="en">English</option>
                        <option value="de">Deutsch</option>
                        <option value="fr">Français</option>
                        <option value="es">Español</option>
                        <option value="zh">中文</option>
                        <option value="">Авто (определить)</option>
                      </select>
                    </div>
                    <p className="text-[10px] text-white/20">
                      Если ключ не указан — используется ключ OpenAI из основного LLM (если подключён)
                    </p>
                  </div>
                </GlassCard>

                {/* Почта */}
                <GlassCard className="p-5" hover>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-orange-500/20 border border-orange-400/25 flex items-center justify-center">
                        <Mail className="w-5 h-5 text-orange-300" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-white/90">Почта</h3>
                        <p className="text-xs text-white/30">
                          {mailStatus.connected ? mailStatus.email : 'Не подключена'}
                        </p>
                      </div>
                    </div>
                    {mailStatus.connected ? (
                      <button onClick={disconnectMail} className="text-xs text-rose-300/70 hover:text-rose-300 transition-colors">Отключить</button>
                    ) : (
                      <button onClick={() => setMailShowForm(!mailShowForm)}
                        className="text-xs text-violet-300 hover:text-violet-200 transition-colors">
                        {mailShowForm ? 'Скрыть' : 'Подключить'}
                      </button>
                    )}
                  </div>
                  {mailShowForm && !mailStatus.connected && (
                    <div className="mt-4 space-y-2.5">
                      <select value={mailForm.provider} onChange={e => setMailForm(p => ({...p, provider: e.target.value}))}
                        className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-violet-400/50 transition-all">
                        <option value="mail.ru">Mail.ru</option>
                        <option value="yandex">Яндекс</option>
                        <option value="gmail">Gmail</option>
                      </select>
                      <input value={mailForm.email} onChange={e => setMailForm(p => ({...p, email: e.target.value}))}
                        placeholder="Email"
                        className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2 text-xs text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 transition-all" />
                      <input type="password" value={mailForm.password} onChange={e => setMailForm(p => ({...p, password: e.target.value}))}
                        placeholder="Пароль приложения"
                        className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2 text-xs text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 transition-all" />
                      <button onClick={connectMail} disabled={mailConnecting || !mailForm.email || !mailForm.password}
                        className="w-full py-2.5 bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 rounded-xl text-xs font-medium disabled:opacity-30 transition-all duration-300 flex items-center justify-center gap-1.5 shadow-lg shadow-violet-500/25">
                        {mailConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Подключить'}
                      </button>
                    </div>
                  )}
                </GlassCard>
              </div>

              {/* ElevenLabs */}
              <GlassCard className="p-5" hover>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/25 flex items-center justify-center">
                    <Volume2 className="w-5 h-5 text-fuchsia-300" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white/90">ElevenLabs</h3>
                    <p className="text-xs text-white/30">Голосовые ответы на голосовые</p>
                  </div>
                </div>
                <div className="space-y-2.5">
                  <input
                    type="password"
                    value={elApiKey}
                    onChange={e => { setElApiKey(e.target.value); setElKeyTouched(true) }}
                    placeholder="API Key"
                    className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2 text-xs text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 transition-all"
                  />
                  <button onClick={checkElKey} disabled={elChecking}
                    className="w-full py-2 bg-white/[0.06] border border-white/[0.08] rounded-xl text-xs text-white/60 hover:bg-white/[0.12] hover:text-white/80 disabled:opacity-30 transition-all duration-200">
                    {elChecking ? <Loader2 className="w-3 h-3 animate-spin mx-auto" /> : 'Проверить ключ'}
                  </button>
                  {elKeyStatus && (
                    <div className={`flex items-center gap-1.5 text-xs ${elKeyStatus.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {elKeyStatus.ok ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                      {elKeyStatus.msg}
                    </div>
                  )}
                  <input
                    value={elVoiceId}
                    onChange={e => setElVoiceId(e.target.value)}
                    placeholder="Voice ID"
                    className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2 text-xs text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 transition-all"
                  />
                  <button
                    onClick={saveElevenLabs}
                    disabled={elSaving || elSaved || (!elKeyTouched && !elVoiceId)}
                    className={`w-full py-2.5 rounded-xl text-xs font-medium transition-all duration-300 flex items-center justify-center gap-1.5 ${
                      elSaved
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/25'
                        : 'bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 shadow-lg shadow-violet-500/25'
                    } disabled:opacity-30`}
                  >
                    {elSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : elSaved ? 'Сохранено' : 'Сохранить'}
                  </button>
                </div>
              </GlassCard>

              {/* База знаний — полная ширина */}
              <div className="col-span-2">
                <GlassCard className="p-5" hover>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-violet-500/20 border border-violet-400/25 flex items-center justify-center">
                        <BookOpen className="w-5 h-5 text-violet-300" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-white/90">База знаний</h3>
                        <p className="text-xs text-white/30">
                          {kbStats?.has_knowledge_base ? `${kbStats.total_chunks} чанков` : 'Нет документов'}
                        </p>
                      </div>
                    </div>
                    {!kbShowForm && (
                      <div className="flex gap-2">
                        <button onClick={() => setKbShowForm(true)}
                          className="px-4 py-2 bg-white/[0.06] border border-white/[0.08] rounded-xl text-xs text-white/60 hover:bg-white/[0.12] hover:text-white/80 transition-all duration-200 flex items-center gap-1.5">
                          <Plus className="w-3.5 h-3.5" /> Текст
                        </button>
                        <button onClick={() => kbFileRef.current?.click()} disabled={kbUploading}
                          className="px-4 py-2 bg-white/[0.06] border border-white/[0.08] rounded-xl text-xs text-white/60 hover:bg-white/[0.12] hover:text-white/80 transition-all duration-200 flex items-center gap-1.5 disabled:opacity-30">
                          {kbUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} PDF / TXT
                        </button>
                        <input ref={kbFileRef} type="file" accept=".pdf,.txt" className="hidden"
                          onChange={(e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) { uploadKbFile(f); (e.target as HTMLInputElement).value = '' } }} />
                      </div>
                    )}
                  </div>

                  {kbLoading ? (
                    <div className="flex items-center gap-2 text-white/40 text-xs"><Loader2 className="w-3 h-3 animate-spin" />Загрузка...</div>
                  ) : (
                    <>
                      {kbDocs.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 mb-4">
                          {kbDocs.map((doc: any) => {
                            const isProcessing = ['pending', 'parsing', 'embedding', 'indexing'].includes(doc.status)
                            return (
                              <div key={doc.id} className={`py-3 px-4 rounded-xl border transition-all duration-200 ${doc.is_permanent ? 'bg-red-950 border-red-500/50 hover:border-red-400' : 'bg-white/[0.03] border-white/[0.06] hover:border-white/[0.12]'}`}>
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {isProcessing ? (
                                      <Loader2 className="w-4 h-4 shrink-0 text-amber-300 animate-spin" />
                                    ) : (
                                      <File className={`w-4 h-4 shrink-0 ${doc.status === 'ready' ? 'text-emerald-300' : 'text-rose-300'}`} />
                                    )}
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <p className="text-xs font-medium text-white/80 truncate">{doc.name}</p>
                                        {doc.is_permanent && <Lock className="w-3 h-3 shrink-0 text-red-400" />}
                                      </div>
                                      <p className="text-[10px] text-white/30">
                                        {doc.status === 'ready' ? `${doc.chunks_count} чанков` :
                                         doc.status === 'error' ? (doc.error_message || 'Ошибка') :
                                         doc.status === 'pending' ? 'В очереди...' :
                                         doc.status === 'parsing' ? 'Парсинг...' :
                                         doc.status === 'embedding' ? `Эмбеддинги: ${doc.chunks_count || 0}...` :
                                         doc.status === 'indexing' ? 'Индексация...' : 'Обработка...'}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-0.5">
                                    <button onClick={() => toggleKbPermanent(doc)} title={doc.is_permanent ? 'Снять защиту' : 'Защитить от удаления'}
                                      className={`p-1.5 rounded-lg transition-all ${doc.is_permanent ? 'hover:bg-red-500/20 text-red-400 hover:text-red-300' : 'text-white/20 hover:bg-white/10 hover:text-white/60'}`}>
                                      {doc.is_permanent ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                                    </button>
                                    <button onClick={() => deleteKbDoc(doc)} className="p-1.5 hover:bg-rose-500/20 rounded-lg transition-all text-white/20 hover:text-rose-300">
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                                {isProcessing && (
                                  <div className="mt-2 h-1 bg-white/[0.06] rounded-full overflow-hidden">
                                    <div className={`h-full rounded-full transition-all duration-700 ease-out ${
                                      doc.status === 'pending' ? 'w-[5%] bg-white/20' :
                                      doc.status === 'parsing' ? 'w-[25%] bg-violet-400' :
                                      doc.status === 'embedding' ? 'w-[65%] bg-amber-400' :
                                      'w-[90%] bg-emerald-400'
                                    } animate-pulse`} />
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                      {kbDocs.length === 0 && !kbShowForm && (
                        <p className="text-xs text-white/30 text-center py-4">Документы не загружены</p>
                      )}
                      {kbShowForm && (
                        <div className="space-y-3 bg-white/[0.03] rounded-xl p-4 border border-white/[0.06]">
                          <input value={kbTextName} onChange={e => setKbTextName(e.target.value)}
                            placeholder="Название документа"
                            className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-2 text-xs text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 transition-all" />
                          <textarea value={kbTextContent} onChange={e => setKbTextContent(e.target.value)}
                            placeholder="Вставьте текст документа..."
                            rows={5}
                            className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-3 text-xs text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 resize-none transition-all" />
                          <div className="flex gap-2">
                            <button onClick={uploadKbText} disabled={kbUploading || !kbTextName.trim() || !kbTextContent.trim()}
                              className="flex-1 py-2.5 bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 rounded-xl text-xs font-medium disabled:opacity-30 transition-all shadow-lg shadow-violet-500/25">
                              {kbUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin mx-auto" /> : 'Загрузить'}
                            </button>
                            <button onClick={() => { setKbShowForm(false); setKbTextName(''); setKbTextContent('') }}
                              className="py-2.5 px-5 bg-white/[0.06] border border-white/[0.08] hover:bg-white/[0.1] rounded-xl text-xs text-white/60 transition-all">
                              Отмена
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </GlassCard>
              </div>
            </div>
          )}

          {/* ────── TAB: AUTOMATION (broadcast) ────── */}
          {tab === 'broadcast' && (
            <div className="space-y-8">

              {/* ═══ УТРЕННИЙ БРИФИНГ ═══ */}
              <GlassCard className={`p-6 transition-all duration-300 ${(form as any).morning_enabled ? 'border-amber-400/30 shadow-lg shadow-amber-500/10' : ''}`}>
                <div className="flex items-center gap-4 mb-5">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300 ${(form as any).morning_enabled ? 'bg-gradient-to-br from-amber-400/30 to-orange-500/20 border border-amber-400/30 shadow-lg shadow-amber-500/20' : 'bg-white/[0.06] border border-white/[0.08]'}`}>
                    <Sun className={`w-6 h-6 transition-all duration-300 ${(form as any).morning_enabled ? 'text-amber-300' : 'text-white/30'}`} />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-base font-semibold text-white/90">Утренний брифинг</h3>
                    <p className="text-xs text-white/40 mt-0.5">Бот сам пишет клиенту каждое утро — проверяет почту, задачи, календарь и отправляет персональный обзор дня</p>
                  </div>
                </div>

                {/* Время и таймзона */}
                <div className="grid grid-cols-2 gap-4 mb-5">
                  <div>
                    <label className="block text-xs text-white/50 mb-2 font-medium">Время отправки</label>
                    <input
                      type="time"
                      value={(form as any).morning_time || '09:00'}
                      onChange={e => setForm(p => ({...p, morning_time: e.target.value} as any))}
                      className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-3 text-base text-white focus:outline-none focus:border-violet-400/50 transition-all [color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-white/50 mb-2 font-medium">Таймзона</label>
                    <select
                      value={(form as any).morning_timezone || 'Europe/Moscow'}
                      onChange={e => setForm(p => ({...p, morning_timezone: e.target.value} as any))}
                      className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-violet-400/50 transition-all"
                    >
                      <option value="Europe/Moscow">Москва (MSK)</option>
                      <option value="Europe/Kaliningrad">Калининград (EET)</option>
                      <option value="Europe/Samara">Самара (SAMT)</option>
                      <option value="Asia/Yekaterinburg">Екатеринбург (YEKT)</option>
                      <option value="Asia/Novosibirsk">Новосибирск (NOVT)</option>
                      <option value="Asia/Krasnoyarsk">Красноярск (KRAT)</option>
                      <option value="Asia/Vladivostok">Владивосток (VLAT)</option>
                      <option value="UTC">UTC</option>
                    </select>
                  </div>
                </div>

                {/* Что проверять утром — 3 карточки */}
                <div className="mb-5">
                  <label className="block text-xs text-white/50 mb-3 font-medium">Что проверять утром</label>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { key: 'morning_tasks', label: 'Задачи', desc: 'Google Tasks', icon: CheckSquare, activeBg: 'bg-emerald-500/10 border-emerald-400/30 shadow-md shadow-emerald-500/10', activeIcon: 'text-emerald-300', activeDot: 'bg-emerald-400 shadow-lg shadow-emerald-400/50' },
                      { key: 'morning_calendar', label: 'Календарь', desc: 'Google Calendar', icon: Calendar, activeBg: 'bg-sky-500/10 border-sky-400/30 shadow-md shadow-sky-500/10', activeIcon: 'text-sky-300', activeDot: 'bg-sky-400 shadow-lg shadow-sky-400/50' },
                      { key: 'morning_mail', label: 'Почта', desc: 'Входящие письма', icon: Mail, activeBg: 'bg-orange-500/10 border-orange-400/30 shadow-md shadow-orange-500/10', activeIcon: 'text-orange-300', activeDot: 'bg-orange-400 shadow-lg shadow-orange-400/50' },
                    ].map(item => {
                      const active = (form as any)[item.key]
                      return (
                        <button
                          key={item.key}
                          onClick={() => setForm(p => ({...p, [item.key]: !(p as any)[item.key]} as any))}
                          className={`relative p-4 rounded-xl border text-left transition-all duration-200 ${
                            active
                              ? item.activeBg
                              : 'bg-white/[0.03] border-white/[0.08] hover:border-white/[0.15] hover:bg-white/[0.05]'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <item.icon className={`w-5 h-5 ${active ? item.activeIcon : 'text-white/30'}`} />
                            <div className={`w-2 h-2 rounded-full transition-all ${active ? item.activeDot : 'bg-white/15'}`} />
                          </div>
                          <p className={`text-sm font-medium ${active ? 'text-white/90' : 'text-white/50'}`}>{item.label}</p>
                          <p className="text-[10px] text-white/30 mt-0.5">{item.desc}</p>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Кнопка включения */}
                <button
                  onClick={() => setForm(p => ({...p, morning_enabled: !(p as any).morning_enabled} as any))}
                  className={`w-full py-3.5 rounded-xl font-medium text-sm transition-all duration-300 ${
                    (form as any).morning_enabled
                      ? 'bg-gradient-to-r from-amber-500/20 to-orange-500/15 border border-amber-400/30 text-amber-200 hover:from-amber-500/25 hover:to-orange-500/20'
                      : 'bg-white/[0.06] border border-white/[0.1] text-white/50 hover:bg-white/[0.1] hover:text-white/70'
                  }`}
                >
                  {(form as any).morning_enabled
                    ? `Работает — каждый день в ${(form as any).morning_time || '09:00'}`
                    : 'Включить утренний брифинг'
                  }
                </button>

                {hasChanges && (
                  <p className="text-[11px] text-amber-300/60 mt-3 text-center">Не забудьте сохранить изменения</p>
                )}
              </GlassCard>

              {/* ═══ ПОГОДА ═══ */}
              <GlassCard className={`p-6 transition-all duration-300 ${(form as any).weather_city ? 'border-cyan-400/30 shadow-lg shadow-cyan-500/10' : ''}`}>
                <div className="flex items-center gap-4 mb-5">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300 ${(form as any).weather_city ? 'bg-gradient-to-br from-cyan-400/30 to-sky-500/20 border border-cyan-400/30 shadow-lg shadow-cyan-500/20' : 'bg-white/[0.06] border border-white/[0.08]'}`}>
                    <CloudSun className={`w-6 h-6 transition-all duration-300 ${(form as any).weather_city ? 'text-cyan-300' : 'text-white/30'}`} />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-base font-semibold text-white/90">Прогноз погоды</h3>
                    <p className="text-xs text-white/40 mt-0.5">Утром — прогноз на сегодня, вечером — на завтра. Советы что надеть</p>
                  </div>
                </div>

                {(form as any).weather_city ? (
                  <div className="flex items-center gap-3 p-4 bg-cyan-500/10 border border-cyan-400/20 rounded-xl mb-4">
                    <MapPin className="w-5 h-5 text-cyan-300 flex-shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm text-white/90 font-medium">{(form as any).weather_city}</p>
                      <p className="text-[11px] text-white/40">{Number((form as any).weather_lat).toFixed(2)}°N, {Number((form as any).weather_lon).toFixed(2)}°E</p>
                    </div>
                    <button onClick={clearWeather} className="p-1.5 rounded-lg hover:bg-white/10 transition-all">
                      <X className="w-4 h-4 text-white/40 hover:text-white/70" />
                    </button>
                  </div>
                ) : (
                  <div className="relative mb-4">
                    <div className="relative">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                      <input
                        type="text"
                        value={weatherQuery}
                        onChange={e => searchCity(e.target.value)}
                        placeholder="Найти город..."
                        className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-cyan-400/50 transition-all"
                      />
                      {weatherSearching && <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-cyan-300" />}
                    </div>
                    {weatherResults.length > 0 && (
                      <div className="absolute z-20 w-full mt-2 bg-[#1a1a2e]/95 backdrop-blur-xl border border-white/[0.1] rounded-xl overflow-hidden shadow-2xl">
                        {weatherResults.map((city: any, i: number) => (
                          <button
                            key={i}
                            onClick={() => selectCity(city)}
                            className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.08] transition-all border-b border-white/[0.05] last:border-b-0"
                          >
                            <MapPin className="w-4 h-4 text-cyan-300/60 flex-shrink-0" />
                            <div>
                              <p className="text-sm text-white/80">{city.name}</p>
                              <p className="text-[10px] text-white/30">{city.admin1 || ''}{city.country ? `, ${city.country}` : ''}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {hasChanges && (
                  <p className="text-[11px] text-cyan-300/60 mt-3 text-center">Не забудьте сохранить изменения</p>
                )}
              </GlassCard>

              {/* ═══ ВЕЧЕРНИЙ БРИФИНГ ═══ */}
              <GlassCard className={`p-6 transition-all duration-300 ${(form as any).evening_enabled ? 'border-indigo-400/30 shadow-lg shadow-indigo-500/10' : ''}`}>
                <div className="flex items-center gap-4 mb-5">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300 ${(form as any).evening_enabled ? 'bg-gradient-to-br from-indigo-400/30 to-purple-500/20 border border-indigo-400/30 shadow-lg shadow-indigo-500/20' : 'bg-white/[0.06] border border-white/[0.08]'}`}>
                    <Moon className={`w-6 h-6 transition-all duration-300 ${(form as any).evening_enabled ? 'text-indigo-300' : 'text-white/30'}`} />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-base font-semibold text-white/90">Вечерний брифинг</h3>
                    <p className="text-xs text-white/40 mt-0.5">Итоги дня: выполненные задачи, что осталось, план и погода на завтра</p>
                  </div>
                </div>

                {/* Время (таймзона общая с утренним) */}
                <div className="grid grid-cols-2 gap-4 mb-5">
                  <div>
                    <label className="block text-xs text-white/50 mb-2 font-medium">Время отправки</label>
                    <input
                      type="time"
                      value={(form as any).evening_time || '21:00'}
                      onChange={e => setForm((p: any) => ({...p, evening_time: e.target.value}))}
                      className="w-full bg-white/[0.06] border border-white/[0.1] rounded-xl px-4 py-3 text-base text-white focus:outline-none focus:border-indigo-400/50 transition-all [color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-white/50 mb-2 font-medium">Таймзона</label>
                    <div className="w-full bg-white/[0.04] border border-white/[0.06] rounded-xl px-4 py-3 text-sm text-white/40">
                      {(form as any).morning_timezone === 'Europe/Kaliningrad' ? 'Калининград' :
                       (form as any).morning_timezone === 'Europe/Samara' ? 'Самара' :
                       (form as any).morning_timezone === 'Asia/Yekaterinburg' ? 'Екатеринбург' :
                       (form as any).morning_timezone === 'Asia/Novosibirsk' ? 'Новосибирск' :
                       (form as any).morning_timezone === 'Asia/Krasnoyarsk' ? 'Красноярск' :
                       (form as any).morning_timezone === 'Asia/Vladivostok' ? 'Владивосток' :
                       (form as any).morning_timezone === 'UTC' ? 'UTC' : 'Москва'} (общая)
                    </div>
                  </div>
                </div>

                {/* Что включить в вечерний */}
                <div className="mb-5">
                  <label className="block text-xs text-white/50 mb-3 font-medium">Что включить в вечерний обзор</label>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { key: 'evening_tasks', label: 'Задачи', desc: 'Итоги + остаток', icon: CheckSquare, activeBg: 'bg-indigo-500/10 border-indigo-400/30 shadow-md shadow-indigo-500/10', activeIcon: 'text-indigo-300', activeDot: 'bg-indigo-400 shadow-lg shadow-indigo-400/50' },
                      { key: 'evening_calendar', label: 'Календарь', desc: 'Завтра', icon: Calendar, activeBg: 'bg-purple-500/10 border-purple-400/30 shadow-md shadow-purple-500/10', activeIcon: 'text-purple-300', activeDot: 'bg-purple-400 shadow-lg shadow-purple-400/50' },
                      { key: 'evening_mail', label: 'Почта', desc: 'Непрочитанные', icon: Mail, activeBg: 'bg-pink-500/10 border-pink-400/30 shadow-md shadow-pink-500/10', activeIcon: 'text-pink-300', activeDot: 'bg-pink-400 shadow-lg shadow-pink-400/50' },
                    ].map(item => {
                      const active = (form as any)[item.key]
                      return (
                        <button
                          key={item.key}
                          onClick={() => setForm((p: any) => ({...p, [item.key]: !p[item.key]}))}
                          className={`relative p-4 rounded-xl border text-left transition-all duration-200 ${
                            active
                              ? item.activeBg
                              : 'bg-white/[0.03] border-white/[0.08] hover:border-white/[0.15] hover:bg-white/[0.05]'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <item.icon className={`w-5 h-5 ${active ? item.activeIcon : 'text-white/30'}`} />
                            <div className={`w-2 h-2 rounded-full transition-all ${active ? item.activeDot : 'bg-white/15'}`} />
                          </div>
                          <p className={`text-sm font-medium ${active ? 'text-white/90' : 'text-white/50'}`}>{item.label}</p>
                          <p className="text-[10px] text-white/30 mt-0.5">{item.desc}</p>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Кнопка включения */}
                <button
                  onClick={() => setForm((p: any) => ({...p, evening_enabled: !p.evening_enabled}))}
                  className={`w-full py-3.5 rounded-xl font-medium text-sm transition-all duration-300 ${
                    (form as any).evening_enabled
                      ? 'bg-gradient-to-r from-indigo-500/20 to-purple-500/15 border border-indigo-400/30 text-indigo-200 hover:from-indigo-500/25 hover:to-purple-500/20'
                      : 'bg-white/[0.06] border border-white/[0.1] text-white/50 hover:bg-white/[0.1] hover:text-white/70'
                  }`}
                >
                  {(form as any).evening_enabled
                    ? `Работает — каждый день в ${(form as any).evening_time || '21:00'}`
                    : 'Включить вечерний брифинг'
                  }
                </button>

                {hasChanges && (
                  <p className="text-[11px] text-indigo-300/60 mt-3 text-center">Не забудьте сохранить изменения</p>
                )}
              </GlassCard>

              {/* ═══ ЕЖЕНЕДЕЛЬНЫЙ ОТЧЁТ ═══ */}
              <GlassCard className={`p-6 transition-all duration-300 ${(form as any).weekly_enabled ? 'border-teal-400/30 shadow-lg shadow-teal-500/10' : ''}`}>
                <div className="flex items-center gap-4 mb-5">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300 ${(form as any).weekly_enabled ? 'bg-gradient-to-br from-teal-400/30 to-emerald-500/20 border border-teal-400/30 shadow-lg shadow-teal-500/20' : 'bg-white/[0.06] border border-white/[0.08]'}`}>
                    <BarChart2 className={`w-6 h-6 transition-all duration-300 ${(form as any).weekly_enabled ? 'text-teal-300' : 'text-white/30'}`} />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-base font-semibold text-white/90">Еженедельный отчёт</h3>
                    <p className="text-xs text-white/40 mt-0.5">Итоги недели: выполненные задачи, встречи, статистика</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  {/* День недели */}
                  <div>
                    <label className="text-xs text-white/50 mb-1.5 block font-medium">День отправки</label>
                    <select
                      value={(form as any).weekly_day ?? 0}
                      onChange={e => setForm((p: any) => ({...p, weekly_day: parseInt(e.target.value)}))}
                      className="w-full bg-white/[0.06] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-teal-400/50 transition-all"
                    >
                      {['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'].map((d, i) => (
                        <option key={i} value={i} className="bg-slate-900">{d}</option>
                      ))}
                    </select>
                  </div>
                  {/* Время */}
                  <div>
                    <label className="text-xs text-white/50 mb-1.5 block font-medium">Время отправки</label>
                    <input
                      type="time"
                      value={(form as any).weekly_time || '10:00'}
                      onChange={e => setForm((p: any) => ({...p, weekly_time: e.target.value}))}
                      className="w-full bg-white/[0.06] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-teal-400/50 transition-all"
                    />
                  </div>
                </div>

                {/* Что включать */}
                <div className="grid grid-cols-2 gap-2 mb-5">
                  {[
                    { key: 'weekly_tasks',    label: 'Задачи',    desc: 'Выполнено / осталось',   icon: CheckSquare },
                    { key: 'weekly_calendar', label: 'Календарь', desc: 'События следующей недели', icon: Calendar },
                    { key: 'weekly_stats',    label: 'Статистика', desc: 'Кол-во диалогов за неделю', icon: BarChart2 },
                    { key: 'weekly_mail',     label: 'Почта',     desc: 'Непрочитанные письма',    icon: Mail },
                  ].map(({ key, label, desc, icon: Icon }) => {
                    const on = (form as any)[key] !== false
                    return (
                      <button key={key} onClick={() => setForm((p: any) => ({...p, [key]: !p[key]}))}
                        className={`flex items-center gap-3 p-3 rounded-xl border transition-all duration-200 text-left ${on ? 'bg-teal-500/10 border-teal-400/25' : 'bg-white/[0.03] border-white/[0.06]'}`}>
                        <Icon className={`w-4 h-4 shrink-0 ${on ? 'text-teal-300' : 'text-white/20'}`} />
                        <div>
                          <p className={`text-xs font-medium ${on ? 'text-white/80' : 'text-white/30'}`}>{label}</p>
                          <p className="text-[10px] text-white/25">{desc}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>

                <button
                  onClick={() => setForm((p: any) => ({...p, weekly_enabled: !(p as any).weekly_enabled}))}
                  className={`w-full py-3.5 rounded-xl font-medium text-sm transition-all duration-300 ${
                    (form as any).weekly_enabled
                      ? 'bg-gradient-to-r from-teal-500/20 to-emerald-500/15 border border-teal-400/30 text-teal-200 hover:from-teal-500/25 hover:to-emerald-500/20'
                      : 'bg-white/[0.06] border border-white/[0.1] text-white/50 hover:bg-white/[0.1] hover:text-white/70'
                  }`}
                >
                  {(form as any).weekly_enabled
                    ? `Работает — каждое ${['вс','пн','вт','ср','чт','пт','сб'][(form as any).weekly_day ?? 0]} в ${(form as any).weekly_time || '10:00'}`
                    : 'Включить еженедельный отчёт'
                  }
                </button>

                {hasChanges && (
                  <p className="text-[11px] text-teal-300/60 mt-3 text-center">Не забудьте сохранить изменения</p>
                )}
              </GlassCard>

              {/* ═══ НАПОМИНАНИЯ ═══ */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/25 flex items-center justify-center">
                      <Clock className="w-5 h-5 text-emerald-300" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white/90">Напоминания</h3>
                      <p className="text-[11px] text-white/40 mt-0.5">Установленные пользователями через чат</p>
                    </div>
                  </div>
                  {reminders.length > 0 && (
                    <button onClick={deleteAllReminders}
                      className="text-xs text-rose-300/50 hover:text-rose-300 transition-colors px-3 py-1.5 rounded-lg hover:bg-rose-500/10">
                      Удалить все
                    </button>
                  )}
                </div>
                {remindersLoading ? (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="w-5 h-5 animate-spin text-violet-300" />
                  </div>
                ) : reminders.length === 0 ? (
                  <GlassCard className="p-6 text-center">
                    <Clock className="w-8 h-8 text-white/10 mx-auto mb-2" />
                    <p className="text-xs text-white/30">Нет активных напоминаний</p>
                    <p className="text-[11px] text-white/20 mt-1">Скажите боту «напомни мне через 2 часа о встрече»</p>
                  </GlassCard>
                ) : (
                  <div className="space-y-2">
                    {reminders.map((rem: any) => (
                      <GlassCard key={rem.id} className="p-3.5" hover>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-white/80">{rem.message}</p>
                            <div className="flex items-center gap-3 mt-1.5">
                              <span className="text-[11px] text-white/35">
                                {rem.username ? `@${rem.username}` : rem.user_id ? `ID ${rem.user_id}` : `chat ${rem.chat_id}`}
                              </span>
                              <span className="text-[11px] text-emerald-300/70 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {new Date(rem.remind_at).toLocaleString('ru', {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}
                              </span>
                            </div>
                          </div>
                          <button onClick={() => deleteReminder(rem.id)}
                            className="p-1.5 hover:bg-rose-500/15 rounded-lg transition-all text-white/20 hover:text-rose-300 shrink-0">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </GlassCard>
                    ))}
                  </div>
                )}
              </div>

              {/* ═══ РАССЫЛКИ ═══ */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-violet-500/20 border border-violet-400/25 flex items-center justify-center">
                      <Radio className="w-5 h-5 text-violet-300" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white/90">Рассылки</h3>
                      <p className="text-[11px] text-white/40 mt-0.5">Отправка сообщений всем пользователям бота</p>
                    </div>
                  </div>
                  <button onClick={() => setBcShowForm(!bcShowForm)}
                    className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 rounded-xl text-xs font-medium text-white shadow-lg shadow-violet-500/25 transition-all hover:-translate-y-0.5">
                    <Plus className="w-3.5 h-3.5" /> Новая рассылка
                  </button>
                </div>

                {/* Форма создания (упрощённая) */}
                {bcShowForm && (
                  <GlassCard className="p-5 space-y-4 border-violet-400/20 mb-4">
                    <div>
                      <label className="text-xs text-white/50 mb-1.5 block font-medium">Текст сообщения</label>
                      <textarea value={bcForm.message} onChange={e => setBcForm({...bcForm, message: e.target.value})}
                        placeholder="Например: Привет! Напоминаю, что завтра обновление системы в 10:00"
                        className="w-full bg-white/[0.06] border border-white/[0.08] rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 transition-all resize-none h-28" />
                      <p className="text-[10px] text-white/25 mt-1.5">Этот текст получат все пользователи, которые писали боту</p>
                    </div>

                    {/* Как часто */}
                    <div>
                      <label className="text-xs text-white/50 mb-1.5 block font-medium">Как часто отправлять</label>
                      <div className="flex gap-2">
                        {[
                          { value: 'once', label: 'Один раз' },
                          { value: 'daily', label: 'Каждый день' },
                          { value: 'weekly', label: 'По дням недели' },
                        ].map(opt => (
                          <button key={opt.value} onClick={() => setBcForm({...bcForm, schedule_type: opt.value})}
                            className={`flex-1 px-4 py-2.5 rounded-xl text-xs font-medium transition-all border ${
                              bcForm.schedule_type === opt.value
                                ? 'bg-violet-500/20 border-violet-400/40 text-violet-200 shadow-md shadow-violet-500/10'
                                : 'bg-white/[0.04] border-white/[0.08] text-white/40 hover:text-white/60 hover:border-white/15'
                            }`}>
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Один раз → дата и время */}
                    {bcForm.schedule_type === 'once' && (
                      <div>
                        <label className="text-xs text-white/50 mb-1.5 block font-medium">Дата и время отправки</label>
                        <input type="datetime-local" value={bcForm.scheduled_at} onChange={e => setBcForm({...bcForm, scheduled_at: e.target.value})}
                          className="w-full bg-white/[0.06] border border-white/[0.08] rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-violet-400/50 transition-all [color-scheme:dark]" />
                        <p className="text-[10px] text-white/25 mt-1">Рассылка отправится один раз в указанное время</p>
                      </div>
                    )}

                    {/* Каждый день → только время */}
                    {bcForm.schedule_type === 'daily' && (
                      <div>
                        <label className="text-xs text-white/50 mb-1.5 block font-medium">В какое время каждый день</label>
                        <input type="time" value={bcForm.scheduled_time} onChange={e => setBcForm({...bcForm, scheduled_time: e.target.value})}
                          className="w-full bg-white/[0.06] border border-white/[0.08] rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-violet-400/50 transition-all [color-scheme:dark]" />
                        <p className="text-[10px] text-white/25 mt-1">Рассылка будет отправляться каждый день в это время</p>
                      </div>
                    )}

                    {/* По дням недели → время + выбор дней */}
                    {bcForm.schedule_type === 'weekly' && (
                      <div className="space-y-3">
                        <div>
                          <label className="text-xs text-white/50 mb-1.5 block font-medium">В какое время</label>
                          <input type="time" value={bcForm.scheduled_time} onChange={e => setBcForm({...bcForm, scheduled_time: e.target.value})}
                            className="w-full bg-white/[0.06] border border-white/[0.08] rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-violet-400/50 transition-all [color-scheme:dark]" />
                        </div>
                        <div>
                          <label className="text-xs text-white/50 mb-1.5 block font-medium">По каким дням</label>
                          <div className="flex gap-1.5">
                            {['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map((day, i) => {
                              const dayVal = String(i + 1)
                              const isActive = bcForm.scheduled_days.includes(dayVal)
                              return (
                                <button key={day} onClick={() => setBcForm(prev => ({
                                    ...prev,
                                    scheduled_days: isActive
                                      ? prev.scheduled_days.filter((d: string) => d !== dayVal)
                                      : [...prev.scheduled_days, dayVal]
                                  }))}
                                  className={`flex-1 py-2.5 rounded-xl text-xs font-medium transition-all border ${
                                    isActive
                                      ? 'bg-violet-500/25 border-violet-400/40 text-violet-200 shadow-md shadow-violet-500/10'
                                      : 'bg-white/[0.04] border-white/[0.08] text-white/40 hover:text-white/60'
                                  }`}>
                                  {day}
                                </button>
                              )
                            })}
                          </div>
                          <p className="text-[10px] text-white/25 mt-1">Выберите дни, когда будет отправляться рассылка</p>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2 justify-end pt-1">
                      <button onClick={() => setBcShowForm(false)}
                        className="px-5 py-2.5 rounded-xl text-xs text-white/50 hover:text-white/80 hover:bg-white/[0.06] transition-all">
                        Отмена
                      </button>
                      <button onClick={saveBroadcast} disabled={bcSaving || !bcFormValid()}
                        className="px-6 py-2.5 bg-gradient-to-r from-violet-500 to-cyan-500 rounded-xl text-xs font-medium text-white disabled:opacity-40 transition-all shadow-lg shadow-violet-500/20 hover:-translate-y-0.5">
                        {bcSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Создать рассылку'}
                      </button>
                    </div>
                  </GlassCard>
                )}

                {/* Список рассылок */}
                {bcLoading ? (
                  <div className="flex items-center justify-center h-32">
                    <Loader2 className="w-6 h-6 animate-spin text-violet-300" />
                  </div>
                ) : broadcasts.length === 0 && !bcShowForm ? (
                  <GlassCard className="p-8 text-center">
                    <Radio className="w-10 h-10 text-white/10 mx-auto mb-3" />
                    <p className="text-sm text-white/30">Нет рассылок</p>
                    <p className="text-[11px] text-white/20 mt-1">Создайте рассылку, чтобы отправить сообщение всем пользователям</p>
                  </GlassCard>
                ) : (
                  <div className="space-y-2">
                    {broadcasts.map((bc: any) => (
                      <GlassCard key={bc.id} className="p-4" hover>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-white/80 line-clamp-2">{bc.message}</p>
                            <div className="flex items-center gap-3 mt-2 text-[11px] text-white/40">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {bc.schedule_type === 'once' ? 'Один раз' : bc.schedule_type === 'daily' ? 'Ежедневно' : 'Еженедельно'}
                              </span>
                              <span>{new Date(bc.scheduled_at).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                              {bc.sent_count > 0 && <span className="text-emerald-400/70">Отправлено: {bc.sent_count}</span>}
                              {bc.failed_count > 0 && <span className="text-rose-400/70">Ошибок: {bc.failed_count}</span>}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                              bc.status === 'active' ? 'text-emerald-300 bg-emerald-500/15 border-emerald-400/25' :
                              bc.status === 'completed' ? 'text-sky-300 bg-sky-500/15 border-sky-400/25' :
                              bc.status === 'paused' ? 'text-amber-300 bg-amber-500/15 border-amber-400/25' :
                              'text-rose-300 bg-rose-500/15 border-rose-400/25'
                            }`}>
                              {bc.status === 'active' ? 'Активна' : bc.status === 'completed' ? 'Завершена' : bc.status === 'paused' ? 'Пауза' : 'Ошибка'}
                            </span>
                            {bc.status !== 'completed' && (
                              <button onClick={() => toggleBroadcast(bc)}
                                className="p-1.5 rounded-lg hover:bg-white/[0.08] transition-all text-white/40 hover:text-white/70">
                                {bc.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                              </button>
                            )}
                            <button onClick={() => deleteBroadcast(bc.id)}
                              className="p-1.5 rounded-lg hover:bg-rose-500/15 transition-all text-white/40 hover:text-rose-400">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </GlassCard>
                    ))}
                  </div>
                )}
              </div>

            </div>
          )}

          {/* ────── TAB: ANALYTICS ────── */}
          {tab === 'analytics' && (
            <div className="space-y-5">
              {!stats ? (
                <div className="flex items-center justify-center h-64">
                  <div className="relative">
                    <div className="absolute inset-0 blur-xl bg-violet-500/30 rounded-full animate-pulse" />
                    <Loader2 className="w-8 h-8 animate-spin text-violet-300 relative" />
                  </div>
                </div>
              ) : (
                <>
                  {/* Метрики */}
                  <div className="grid grid-cols-5 gap-4">
                    {[
                      { label: 'Сегодня',  val: stats.messages_today,  gradient: 'from-violet-500/20 to-violet-600/10', text: 'text-violet-300', border: 'border-violet-400/20' },
                      { label: 'Неделя',   val: stats.messages_week,   gradient: 'from-purple-500/20 to-purple-600/10', text: 'text-purple-300', border: 'border-purple-400/20' },
                      { label: 'Всего',    val: stats.messages_total,  gradient: 'from-sky-500/20 to-sky-600/10',       text: 'text-sky-300',    border: 'border-sky-400/20' },
                      { label: 'Юзеров',   val: stats.unique_users,    gradient: 'from-cyan-500/20 to-cyan-600/10',     text: 'text-cyan-300',   border: 'border-cyan-400/20' },
                      { label: 'Расход',    val: `$${(stats.cost_total_usd || 0).toFixed(4)}`, gradient: 'from-amber-500/20 to-amber-600/10', text: 'text-amber-300', border: 'border-amber-400/20' },
                    ].map(s => (
                      <GlassCard key={s.label} className={`p-4 text-center bg-gradient-to-br ${s.gradient} ${s.border}`} hover>
                        <div className={`text-2xl font-bold ${s.text}`}>{s.val}</div>
                        <div className="text-[11px] text-white/40 mt-1">{s.label}</div>
                      </GlassCard>
                    ))}
                  </div>

                  {/* Tokens */}
                  <GlassCard className="p-4">
                    <div className="flex items-center justify-between text-xs text-white/40">
                      <span>Токенов вход: <span className="text-white/60">{(stats.tokens_input_total || 0).toLocaleString()}</span></span>
                      <span>Токенов выход: <span className="text-white/60">{(stats.tokens_output_total || 0).toLocaleString()}</span></span>
                      <span>Расход сегодня: <span className="text-amber-300/80">${(stats.cost_today_usd || 0).toFixed(4)}</span></span>
                    </div>
                  </GlassCard>

                  {/* График */}
                  {stats.daily.length > 0 && (
                    <GlassCard className="p-5" hover>
                      <p className="text-xs text-violet-300/70 mb-4 font-semibold uppercase tracking-wider">Активность за 7 дней</p>
                      <div className="flex items-end gap-3 h-32">
                        {stats.daily.map((d, i) => {
                          const max = Math.max(...stats.daily.map(x=>x.messages), 1)
                          return (
                            <div key={i} className="flex-1 flex flex-col items-center gap-1.5 group">
                              <span className="text-[11px] text-white/40 opacity-0 group-hover:opacity-100 transition-all duration-200">{d.messages}</span>
                              <div className="w-full bg-gradient-to-t from-violet-500 to-cyan-400 rounded-t-md transition-all duration-500 group-hover:shadow-lg group-hover:shadow-violet-500/25"
                                style={{height:`${(d.messages/max)*100}%`, minHeight: d.messages?'4px':'0'}} />
                              <span className="text-[10px] text-white/30">
                                {new Date(d.date).toLocaleDateString('ru',{day:'numeric',month:'short'})}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </GlassCard>
                  )}

                  {/* Пользователи */}
                  <GlassCard className="p-5" hover>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-xs font-semibold text-violet-300/70 uppercase tracking-wider">Пользователи</h3>
                      <button onClick={() => setModal('logs')} className="text-xs text-violet-300 hover:text-violet-200 transition-colors flex items-center gap-1">
                        <ScrollText className="w-3.5 h-3.5" /> Все логи
                      </button>
                    </div>
                    {users.length === 0 ? (
                      <p className="text-xs text-white/30 text-center py-4">Нет данных</p>
                    ) : (
                      <div className="space-y-1">
                        {users.slice(0, 10).map(u => (
                          <div key={u.telegram_user_id} onClick={() => { setModal('logs'); loadUserHistory(u.telegram_user_id) }}
                            className="flex items-center justify-between py-2.5 px-3 rounded-xl hover:bg-white/[0.04] transition-all cursor-pointer">
                            <div>
                              <p className="text-xs font-medium text-white/80">{u.telegram_username || `User ${u.telegram_user_id}`}</p>
                              <p className="text-[10px] text-white/30">{u.msg_count} сообщ.</p>
                            </div>
                            <span className="text-[10px] text-white/20">{new Date(u.last_at).toLocaleDateString('ru')}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </GlassCard>
                </>
              )}
            </div>
          )}

          {/* ────── TAB: MONITORING ────── */}
          {tab === 'monitoring' && (
            <div className="space-y-4">
              {/* Header */}
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-white font-semibold">Парсинг и мониторинг</h2>
                  <p className="text-white/40 text-xs mt-0.5">Отслеживайте ключевые слова в Telegram-каналах, RSS-лентах и сайтах</p>
                </div>
                <button
                  onClick={() => { setMonForm({...emptyMon}); setKwInput(''); setMonModal('add') }}
                  className="flex items-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-all shadow-lg shadow-violet-500/20">
                  <Plus className="w-4 h-4" /> Добавить монитор
                </button>
              </div>

              {/* List */}
              {monitors.length === 0 ? (
                <GlassCard className="p-10 text-center">
                  <Radio className="w-10 h-10 text-white/10 mx-auto mb-3" />
                  <p className="text-white/30 text-sm">Мониторов пока нет</p>
                  <p className="text-white/20 text-xs mt-1">Добавьте первый монитор для отслеживания ключевых слов</p>
                </GlassCard>
              ) : (
                <div className="space-y-3">
                  {monitors.map((m: any) => {
                    const typeLabel = m.type === 'telegram_channel' ? '📢 Telegram' : m.type === 'rss' ? '📰 RSS' : '🌐 Сайт'
                    const intervalLabel = m.interval_minutes < 60 ? `${m.interval_minutes} мин` : `${m.interval_minutes / 60} ч`
                    return (
                      <GlassCard key={m.id} className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1.5">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${m.is_active ? 'bg-emerald-400' : 'bg-gray-600'}`} />
                              <span className="text-white font-medium text-sm truncate">{m.name}</span>
                              <span className="text-white/40 text-xs shrink-0">{typeLabel}</span>
                              <span className="text-white/30 text-xs shrink-0">· каждые {intervalLabel}</span>
                            </div>
                            <p className="text-white/50 text-xs truncate mb-2">{m.source}</p>
                            <div className="flex flex-wrap gap-1.5">
                              {(m.keywords || []).map((kw: string) => (
                                <span key={kw} className="text-[10px] bg-violet-500/15 border border-violet-400/20 text-violet-300 px-2 py-0.5 rounded-full">{kw}</span>
                              ))}
                            </div>
                            {m.last_checked_at && (
                              <p className="text-white/25 text-[10px] mt-1.5">Последняя проверка: {new Date(m.last_checked_at).toLocaleString('ru')}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={async () => {
                                setMonRunning(m.id)
                                try { await api.post(`/bots/${id}/monitors/${m.id}/run`); alert('Проверка запущена') }
                                catch { alert('Ошибка') }
                                finally { setMonRunning(null); api.get(`/bots/${id}/monitors`).then(r => setMonitors(r.data)) }
                              }}
                              disabled={monRunning === m.id}
                              className="p-2 text-white/40 hover:text-cyan-300 hover:bg-cyan-500/10 rounded-lg transition-all"
                              title="Проверить сейчас">
                              {monRunning === m.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                            </button>
                            <button
                              onClick={() => { setMonForm({...m}); setKwInput(''); setMonModal(m) }}
                              className="p-2 text-white/40 hover:text-white hover:bg-white/[0.08] rounded-lg transition-all">
                              <Settings className="w-4 h-4" />
                            </button>
                            <button
                              onClick={async () => {
                                if (!confirm(`Удалить монитор «${m.name}»?`)) return
                                await api.delete(`/bots/${id}/monitors/${m.id}`)
                                setMonitors(prev => prev.filter((x: any) => x.id !== m.id))
                              }}
                              className="p-2 text-white/40 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </GlassCard>
                    )
                  })}
                </div>
              )}

              {/* Add/Edit modal */}
              {monModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
                  <div className="bg-gray-900 border border-white/[0.1] rounded-2xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
                    <div className="flex items-center justify-between mb-5">
                      <h3 className="text-white font-semibold">{monModal === 'add' ? 'Добавить монитор' : 'Редактировать монитор'}</h3>
                      <button onClick={() => setMonModal(null)} className="text-white/40 hover:text-white"><X className="w-5 h-5" /></button>
                    </div>

                    <div className="space-y-4">
                      {/* Name */}
                      <div>
                        <label className="text-white/50 text-xs mb-1.5 block">Название</label>
                        <input value={monForm.name} onChange={e => setMonForm((p: any) => ({...p, name: e.target.value}))}
                          placeholder="Мониторинг конкурентов"
                          className="w-full bg-white/[0.05] border border-white/[0.08] rounded-xl px-4 py-2.5 text-white text-sm outline-none focus:border-violet-500/60" />
                      </div>

                      {/* Type */}
                      <div>
                        <label className="text-white/50 text-xs mb-2 block">Тип источника</label>
                        <div className="flex gap-2">
                          {[
                            { v: 'telegram_channel', l: '📢 Telegram-канал' },
                            { v: 'rss',              l: '📰 RSS-лента' },
                            { v: 'web',              l: '🌐 Сайт' },
                          ].map(t => (
                            <button key={t.v} onClick={() => setMonForm((p: any) => ({...p, type: t.v}))}
                              className={`flex-1 py-2 rounded-xl text-xs font-medium transition-all border ${monForm.type === t.v ? 'bg-violet-600/30 border-violet-500/60 text-violet-300' : 'bg-white/[0.04] border-white/[0.08] text-white/50 hover:text-white/70'}`}>
                              {t.l}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Source */}
                      <div>
                        <label className="text-white/50 text-xs mb-1.5 block">
                          {monForm.type === 'telegram_channel' ? 'Канал (например @durov или durov)' : monForm.type === 'rss' ? 'URL RSS-ленты' : 'URL страницы'}
                        </label>
                        <input value={monForm.source} onChange={e => setMonForm((p: any) => ({...p, source: e.target.value}))}
                          placeholder={monForm.type === 'telegram_channel' ? '@channel_name' : 'https://...'}
                          className="w-full bg-white/[0.05] border border-white/[0.08] rounded-xl px-4 py-2.5 text-white text-sm outline-none focus:border-violet-500/60" />
                      </div>

                      {/* Keywords */}
                      <div>
                        <label className="text-white/50 text-xs mb-1.5 block">Ключевые слова</label>
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {monForm.keywords.map((kw: string) => (
                            <span key={kw} className="flex items-center gap-1 text-xs bg-violet-500/20 border border-violet-400/30 text-violet-300 pl-2.5 pr-1.5 py-0.5 rounded-full">
                              {kw}
                              <button onClick={() => setMonForm((p: any) => ({...p, keywords: p.keywords.filter((k: string) => k !== kw)}))}>
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input value={kwInput} onChange={e => setKwInput(e.target.value)}
                            onKeyDown={e => {
                              if ((e.key === 'Enter' || e.key === ',') && kwInput.trim()) {
                                e.preventDefault()
                                const kw = kwInput.trim().replace(/,$/, '')
                                if (kw && !monForm.keywords.includes(kw))
                                  setMonForm((p: any) => ({...p, keywords: [...p.keywords, kw]}))
                                setKwInput('')
                              }
                            }}
                            placeholder="Введите слово и нажмите Enter"
                            className="flex-1 bg-white/[0.05] border border-white/[0.08] rounded-xl px-4 py-2.5 text-white text-sm outline-none focus:border-violet-500/60" />
                          <button onClick={() => {
                            const kw = kwInput.trim()
                            if (kw && !monForm.keywords.includes(kw)) {
                              setMonForm((p: any) => ({...p, keywords: [...p.keywords, kw]}))
                              setKwInput('')
                            }
                          }} className="px-3 py-2.5 bg-violet-600/30 hover:bg-violet-600/50 border border-violet-500/30 text-violet-300 rounded-xl text-sm transition-all">
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Notify */}
                      <div>
                        <label className="text-white/50 text-xs mb-1.5 block">Telegram ID получателя уведомлений</label>
                        <input value={monForm.notify_chat_id} onChange={e => setMonForm((p: any) => ({...p, notify_chat_id: e.target.value}))}
                          placeholder="293052285"
                          className="w-full bg-white/[0.05] border border-white/[0.08] rounded-xl px-4 py-2.5 text-white text-sm outline-none focus:border-violet-500/60" />
                        <p className="text-white/25 text-[10px] mt-1">Узнать свой ID: напишите боту @userinfobot в Telegram</p>
                      </div>

                      {/* Interval */}
                      <div>
                        <label className="text-white/50 text-xs mb-2 block">Интервал проверки</label>
                        <div className="flex gap-2">
                          {[
                            { v: 30,  l: '30 мин' },
                            { v: 60,  l: '1 час'  },
                            { v: 120, l: '2 часа' },
                            { v: 360, l: '6 часов'},
                          ].map(i => (
                            <button key={i.v} onClick={() => setMonForm((p: any) => ({...p, interval_minutes: i.v}))}
                              className={`flex-1 py-2 rounded-xl text-xs font-medium transition-all border ${monForm.interval_minutes === i.v ? 'bg-violet-600/30 border-violet-500/60 text-violet-300' : 'bg-white/[0.04] border-white/[0.08] text-white/50 hover:text-white/70'}`}>
                              {i.l}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Active */}
                      <label className="flex items-center gap-3 cursor-pointer">
                        <div onClick={() => setMonForm((p: any) => ({...p, is_active: !p.is_active}))}
                          className={`w-10 rounded-full relative transition-colors shrink-0`}
                          style={{ height: '22px', background: monForm.is_active ? '#7c3aed' : '#374151' }}>
                          <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${monForm.is_active ? 'translate-x-5' : 'translate-x-0.5'}`} />
                        </div>
                        <span className="text-white/60 text-sm">Активен</span>
                      </label>
                    </div>

                    <div className="flex gap-3 mt-6">
                      <button onClick={() => setMonModal(null)}
                        className="flex-1 py-2.5 rounded-xl border border-white/10 text-white/50 hover:text-white text-sm transition-colors">
                        Отмена
                      </button>
                      <button
                        disabled={monSaving || !monForm.name || !monForm.source || monForm.keywords.length === 0 || !monForm.notify_chat_id}
                        onClick={async () => {
                          setMonSaving(true)
                          try {
                            if (monModal === 'add') {
                              const r = await api.post(`/bots/${id}/monitors`, monForm)
                              setMonitors(prev => [r.data, ...prev])
                            } else {
                              const r = await api.put(`/bots/${id}/monitors/${monModal.id}`, monForm)
                              setMonitors(prev => prev.map((x: any) => x.id === monModal.id ? r.data : x))
                            }
                            setMonModal(null)
                          } catch (e: any) { alert(e.response?.data?.message || 'Ошибка') }
                          finally { setMonSaving(false) }
                        }}
                        className="flex-1 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-colors disabled:opacity-40">
                        {monSaving ? 'Сохранение...' : 'Сохранить'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>
      </div>

      {/* ═══ FOOTER: SAVE ═══ */}
      {(hasChanges || saving || saved) && (
        <div className="relative z-10 shrink-0 mt-4 flex justify-end">
          <button onClick={save} disabled={saving || saved}
            className={`px-8 py-3 rounded-xl font-medium text-sm transition-all duration-300 ${
              saved
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/25'
                : 'bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 text-white shadow-lg shadow-violet-500/30 hover:shadow-violet-400/40 hover:-translate-y-0.5'
            } disabled:opacity-60`}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? 'Сохранено' : 'Сохранить изменения'}
          </button>
        </div>
      )}

      {/* ═══ MODAL: TEST CHAT ═══ */}
      {modal === 'chat' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4" onClick={()=>setModal(null)}>
          <div className="bg-gradient-to-b from-slate-900/95 to-slate-950/95 backdrop-blur-xl border border-white/[0.1] rounded-2xl w-full max-w-xl flex flex-col h-[600px] shadow-2xl shadow-violet-500/15" onClick={e=>e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-white/[0.08]">
              <h3 className="font-semibold text-sm text-white/90">Тест-чат — {bot.name}</h3>
              <div className="flex items-center gap-2">
                <button onClick={clearChat} className="p-2 hover:bg-white/[0.08] rounded-xl transition-all text-white/40 hover:text-white/70" title="Очистить">
                  <Trash2 className="w-4 h-4" />
                </button>
                <button onClick={()=>setModal(null)} className="p-2 hover:bg-white/[0.08] rounded-xl transition-all text-white/40 hover:text-white/70">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {msgs.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-white/20 gap-3">
                  <MessageSquare className="w-12 h-12" />
                  <p className="text-sm">Отправьте сообщение</p>
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={i} className={`flex ${m.role==='user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role==='user'
                      ? 'bg-gradient-to-r from-violet-500 to-cyan-500 text-white rounded-br-sm shadow-lg shadow-violet-500/25'
                      : 'bg-white/[0.08] text-white/80 rounded-bl-sm'
                  }`}>{m.text}</div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="bg-white/[0.08] px-4 py-3 rounded-2xl rounded-bl-sm">
                    <span className="flex gap-1.5">
                      <span className="w-2 h-2 bg-violet-400 rounded-full animate-bounce" style={{animationDelay:'0ms'}} />
                      <span className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{animationDelay:'150ms'}} />
                      <span className="w-2 h-2 bg-cyan-400 rounded-full animate-bounce" style={{animationDelay:'300ms'}} />
                    </span>
                  </div>
                </div>
              )}
              <div ref={chatEnd} />
            </div>
            <div className="p-4 border-t border-white/[0.08]">
              <div className="flex gap-2">
                <input value={input} onChange={e=>setInput(e.target.value)}
                  onKeyDown={e=>e.key==='Enter'&&!e.shiftKey&&sendMsg()}
                  placeholder="Напишите сообщение..."
                  className="flex-1 bg-white/[0.06] border border-white/[0.08] rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 focus:ring-1 focus:ring-violet-400/20 transition-all" />
                <button onClick={sendMsg} disabled={sending||!input.trim()}
                  className="p-3 bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 rounded-xl disabled:opacity-30 transition-all duration-300 shadow-lg shadow-violet-500/30">
                  <Send className="w-4 h-4 text-white" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══ MODAL: LOGS ═══ */}
      {modal === 'logs' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4" onClick={()=>setModal(null)}>
          <div className="bg-gradient-to-b from-slate-900/95 to-slate-950/95 backdrop-blur-xl border border-white/[0.1] rounded-2xl w-full max-w-3xl h-[600px] flex flex-col shadow-2xl shadow-violet-500/15" onClick={e=>e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-white/[0.08]">
              <h3 className="font-semibold text-sm text-white/90">Логи — {bot.name}</h3>
              <button onClick={()=>setModal(null)} className="p-2 hover:bg-white/[0.08] rounded-xl transition-all text-white/40 hover:text-white/70">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-4 py-2.5 border-b border-white/[0.08]">
              <input value={logSearch} onChange={e=>setLogSearch(e.target.value)}
                placeholder="Поиск..."
                className="w-full bg-white/[0.06] border border-white/[0.08] rounded-xl px-4 py-2 text-xs text-white placeholder:text-white/20 focus:outline-none focus:border-violet-400/50 transition-all" />
            </div>
            <div className="flex flex-1 min-h-0">
              <div className="w-56 border-r border-white/[0.08] overflow-y-auto">
                {users.filter(u=>(u.telegram_username||'').toLowerCase().includes(logSearch.toLowerCase())).map(u=>(
                  <button key={u.telegram_user_id} onClick={()=>loadUserHistory(u.telegram_user_id)}
                    className={`w-full text-left p-3.5 border-b border-white/[0.05] hover:bg-white/[0.04] transition-all ${selUser===u.telegram_user_id?'bg-violet-500/15 border-l-2 border-l-violet-400':''}`}>
                    <p className="text-xs font-medium text-white/80 truncate">{u.telegram_username || `User ${u.telegram_user_id}`}</p>
                    <p className="text-[10px] text-white/30">{u.msg_count} сообщ.</p>
                  </button>
                ))}
                {users.length === 0 && <p className="text-center text-white/20 text-xs p-4">Нет диалогов</p>}
              </div>
              <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                {/* Память пользователя */}
                {selUser && memoryEnabled && (
                  <div className="border-b border-white/[0.06] p-3 bg-violet-500/[0.04]">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-violet-300/60" />
                        <span className="text-[11px] text-violet-300/70 font-medium">
                          Память ({userMemories.length})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {!memoryEditing ? (
                          <>
                            <button onClick={() => { setMemoryEditing(true); setMemoryEditLines(userMemories.join('\n')) }}
                              className="text-[10px] text-violet-300/50 hover:text-violet-300 transition-colors">Изменить</button>
                            {userMemories.length > 0 && (
                              <button onClick={() => clearMemory(selUser)}
                                className="text-[10px] text-rose-300/50 hover:text-rose-300 transition-colors">Очистить</button>
                            )}
                          </>
                        ) : (
                          <>
                            <button onClick={saveMemory} disabled={memorySaving}
                              className="text-[10px] text-emerald-300/70 hover:text-emerald-300 transition-colors">
                              {memorySaving ? '...' : 'Сохранить'}
                            </button>
                            <button onClick={() => setMemoryEditing(false)}
                              className="text-[10px] text-white/30 hover:text-white/60 transition-colors">Отмена</button>
                          </>
                        )}
                      </div>
                    </div>
                    {memoryEditing ? (
                      <textarea
                        value={memoryEditLines}
                        onChange={e => setMemoryEditLines(e.target.value)}
                        placeholder="Каждый факт на новой строке"
                        className="w-full bg-white/[0.05] border border-violet-400/20 rounded-lg px-3 py-2 text-[11px] text-white/70 placeholder:text-white/20 focus:outline-none focus:border-violet-400/40 resize-none h-20"
                      />
                    ) : userMemories.length === 0 ? (
                      <p className="text-[11px] text-white/20 italic">Нет сохранённых фактов</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {userMemories.map((m, i) => (
                          <span key={i} className="text-[10px] bg-violet-500/15 border border-violet-400/20 text-violet-200/70 px-2 py-0.5 rounded-full">
                            {m}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* История чата */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {!selUser && <div className="flex items-center justify-center h-full text-white/20 text-xs">Выберите пользователя</div>}
                {history.map((m, i) => (
                  <div key={i}>
                    <div className="flex justify-end mb-1">
                      <div className="max-w-[75%] bg-violet-500/15 border border-violet-400/15 px-3.5 py-2.5 rounded-xl rounded-br-sm text-xs text-white/80">{m.user_message}</div>
                    </div>
                    {m.bot_reply && (
                      <div className="flex justify-start">
                        <div className="max-w-[75%] bg-white/[0.06] border border-white/[0.06] px-3.5 py-2.5 rounded-xl rounded-bl-sm text-xs text-white/70">{m.bot_reply}</div>
                      </div>
                    )}
                  </div>
                ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
