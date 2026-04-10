'use client'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/lib/store'
import api from '@/lib/api'
import {
  Users, Bot, MessageSquare, TrendingUp, Settings2,
  BarChart2, Edit2, Trash2, Plus, Check, X, ChevronDown,
} from 'lucide-react'

/* ─── Types ─── */
interface Client {
  id: number
  name: string
  email: string
  role: string
  is_active: boolean
  created_at: string
  subscription_ends_at: string | null
  plan?: { name: string; price: number }
}
interface Plan {
  id: number
  name: string
  description: string
  price: number
  max_bots: number
  max_messages_per_month: number
  has_rag: boolean
  has_google: boolean
  is_active: boolean
}
interface SeoSettings {
  seo_title: string
  seo_description: string
  seo_keywords: string
  seo_og_image: string
}
interface Stats {
  clients: { total: number; active: number; trial: number }
  bots:    { total: number; active: number }
  messages: { last_7_days: number; last_30_days: number }
  revenue_month: number
  recent_clients: Client[]
}

/* ─── Helpers ─── */
function GlassCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white/[0.03] border border-white/[0.08] rounded-2xl ${className}`}>
      {children}
    </div>
  )
}

function Badge({ ok }: { ok: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${
      ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
    }`}>
      {ok ? <Check size={10}/> : <X size={10}/>}
      {ok ? 'Активен' : 'Неактивен'}
    </span>
  )
}

function KpiCard({ label, value, icon: Icon, color }: { label: string; value: string | number; icon: any; color: string }) {
  return (
    <GlassCard className="p-5">
      <div className="flex items-start justify-between mb-4">
        <p className="text-gray-500 text-sm">{label}</p>
        <div className={`w-9 h-9 rounded-xl ${color} flex items-center justify-center`}>
          <Icon size={16} className="text-white" />
        </div>
      </div>
      <p className="text-3xl font-bold text-white">{value}</p>
    </GlassCard>
  )
}

/* ─── TAB: Статистика ─── */
function TabStats() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/admin/stats')
      .then(r => { setStats(r.data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  if (loading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin"/></div>
  if (!stats) return <p className="text-gray-500 text-center py-20">Ошибка загрузки статистики</p>

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Клиентов"       value={stats.clients.total}         icon={Users}        color="bg-violet-600"/>
        <KpiCard label="Ботов"          value={stats.bots.total}            icon={Bot}          color="bg-indigo-600"/>
        <KpiCard label="Сообщений / 30д" value={stats.messages.last_30_days} icon={MessageSquare} color="bg-blue-600"/>
        <KpiCard label="Доход / мес, ₽" value={`₽${stats.revenue_month.toLocaleString('ru')}`} icon={TrendingUp} color="bg-emerald-600"/>
      </div>

      <GlassCard>
        <div className="px-5 py-4 border-b border-white/[0.06]">
          <h3 className="text-white font-semibold">Последние клиенты</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 border-b border-white/[0.06]">
                {['Имя', 'Email', 'Тариф', 'Статус', 'Регистрация'].map(h => (
                  <th key={h} className="text-left px-5 py-3 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stats.recent_clients.map(c => (
                <tr key={c.id} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
                  <td className="px-5 py-3 text-white">{c.name}</td>
                  <td className="px-5 py-3 text-gray-400">{c.email}</td>
                  <td className="px-5 py-3 text-gray-400">{c.plan?.name ?? '—'}</td>
                  <td className="px-5 py-3"><Badge ok={c.is_active}/></td>
                  <td className="px-5 py-3 text-gray-500">{new Date(c.created_at).toLocaleDateString('ru')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  )
}

/* ─── TAB: Клиенты ─── */
function TabClients() {
  const [clients, setClients] = useState<Client[]>([])
  const [plans, setPlans]     = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal]     = useState<'add' | null>(null)
  const [form, setForm]       = useState({ name: '', email: '', password: '', plan_id: '' })
  const [saving, setSaving]   = useState(false)

  const load = useCallback(() => {
    Promise.all([api.get('/admin/clients'), api.get('/admin/plans')])
      .then(([cr, pr]) => {
        setClients(cr.data?.data ?? cr.data)
        setPlans(pr.data?.data ?? pr.data)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  const toggleActive = async (c: Client) => {
    await api.put(`/admin/clients/${c.id}`, { is_active: !c.is_active })
    setClients(prev => prev.map(x => x.id === c.id ? { ...x, is_active: !x.is_active } : x))
  }

  const deleteClient = async (id: number) => {
    if (!confirm('Удалить клиента?')) return
    await api.delete(`/admin/clients/${id}`)
    setClients(prev => prev.filter(x => x.id !== id))
  }

  const addClient = async () => {
    if (!form.name || !form.email || !form.password) return alert('Заполните все поля')
    setSaving(true)
    try {
      await api.post('/admin/clients', { ...form, plan_id: form.plan_id || undefined })
      setModal(null)
      setForm({ name: '', email: '', password: '', plan_id: '' })
      load()
    } catch (e: any) {
      alert(e.response?.data?.message || 'Ошибка')
    } finally { setSaving(false) }
  }

  if (loading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin"/></div>

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={() => setModal('add')}
          className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors">
          <Plus size={15}/> Добавить клиента
        </button>
      </div>

      <GlassCard>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-gray-500 border-b border-white/[0.06]">
                {['Имя', 'Email', 'Тариф', 'Статус', 'Подписка до', 'Действия'].map(h => (
                  <th key={h} className="text-left px-5 py-3 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {clients.map(c => (
                <tr key={c.id} className="border-b border-white/[0.04] hover:bg-white/[0.02]">
                  <td className="px-5 py-3 text-white font-medium">{c.name}</td>
                  <td className="px-5 py-3 text-gray-400">{c.email}</td>
                  <td className="px-5 py-3 text-gray-400">{c.plan?.name ?? '—'}</td>
                  <td className="px-5 py-3"><Badge ok={c.is_active}/></td>
                  <td className="px-5 py-3 text-gray-500">
                    {c.subscription_ends_at ? new Date(c.subscription_ends_at).toLocaleDateString('ru') : '—'}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <button onClick={() => toggleActive(c)}
                        className={`text-xs px-2.5 py-1 rounded-lg transition-colors ${
                          c.is_active
                            ? 'bg-red-500/10 hover:bg-red-500/20 text-red-400'
                            : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400'
                        }`}>
                        {c.is_active ? 'Деактив.' : 'Активир.'}
                      </button>
                      <button onClick={() => deleteClient(c.id)}
                        className="p-1.5 text-gray-600 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors">
                        <Trash2 size={14}/>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {clients.length === 0 && <p className="text-center text-gray-600 py-10">Нет клиентов</p>}
        </div>
      </GlassCard>

      {/* Modal: Add client */}
      {modal === 'add' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <GlassCard className="w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-white font-semibold text-lg">Добавить клиента</h3>
              <button onClick={() => setModal(null)} className="text-gray-500 hover:text-white"><X size={18}/></button>
            </div>
            <div className="space-y-4">
              {[
                { key: 'name',     label: 'Имя',    type: 'text'     },
                { key: 'email',    label: 'Email',  type: 'email'    },
                { key: 'password', label: 'Пароль', type: 'password' },
              ].map(f => (
                <div key={f.key}>
                  <label className="block text-gray-400 text-xs mb-1.5">{f.label}</label>
                  <input
                    type={f.type}
                    value={(form as any)[f.key]}
                    onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                    className="w-full bg-white/[0.05] border border-white/[0.08] rounded-xl px-4 py-2.5 text-white text-sm outline-none focus:border-violet-500/60"
                  />
                </div>
              ))}
              <div>
                <label className="block text-gray-400 text-xs mb-1.5">Тариф</label>
                <div className="relative">
                  <select
                    value={form.plan_id}
                    onChange={e => setForm(prev => ({ ...prev, plan_id: e.target.value }))}
                    className="w-full bg-white/[0.05] border border-white/[0.08] rounded-xl px-4 py-2.5 text-white text-sm outline-none focus:border-violet-500/60 appearance-none"
                  >
                    <option value="">Без тарифа</option>
                    {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"/>
                </div>
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setModal(null)}
                className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 hover:text-white text-sm transition-colors">
                Отмена
              </button>
              <button onClick={addClient} disabled={saving}
                className="flex-1 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-colors disabled:opacity-50">
                {saving ? 'Сохранение...' : 'Добавить'}
              </button>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  )
}

/* ─── TAB: SEO ─── */
function TabSeo() {
  const [seo, setSeo]     = useState<SeoSettings>({ seo_title: '', seo_description: '', seo_keywords: '', seo_og_image: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving]   = useState(false)
  const [saved, setSaved]     = useState(false)

  useEffect(() => {
    api.get('/admin/settings')
      .then(r => {
        const d = r.data
        setSeo({ seo_title: d.seo_title ?? '', seo_description: d.seo_description ?? '', seo_keywords: d.seo_keywords ?? '', seo_og_image: d.seo_og_image ?? '' })
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const save = async () => {
    setSaving(true)
    try {
      await api.put('/admin/settings', seo)
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch { alert('Ошибка сохранения') } finally { setSaving(false) }
  }

  if (loading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin"/></div>

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Form */}
      <GlassCard className="p-6">
        <h3 className="text-white font-semibold mb-5">Мета-теги</h3>
        <div className="space-y-4">
          {[
            { key: 'seo_title',       label: 'Title',       hint: 'До 60 символов',  multi: false },
            { key: 'seo_description', label: 'Description', hint: 'До 160 символов', multi: true  },
            { key: 'seo_keywords',    label: 'Keywords',    hint: 'Через запятую',    multi: false },
            { key: 'seo_og_image',    label: 'OG Image URL',hint: 'https://...',      multi: false },
          ].map(f => (
            <div key={f.key}>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-gray-400 text-xs">{f.label}</label>
                <span className="text-gray-600 text-[10px]">{f.hint}</span>
              </div>
              {f.multi ? (
                <textarea
                  value={(seo as any)[f.key]}
                  onChange={e => setSeo(prev => ({ ...prev, [f.key]: e.target.value }))}
                  rows={3}
                  className="w-full bg-white/[0.05] border border-white/[0.08] rounded-xl px-4 py-2.5 text-white text-sm outline-none focus:border-violet-500/60 resize-none"
                />
              ) : (
                <input
                  type="text"
                  value={(seo as any)[f.key]}
                  onChange={e => setSeo(prev => ({ ...prev, [f.key]: e.target.value }))}
                  className="w-full bg-white/[0.05] border border-white/[0.08] rounded-xl px-4 py-2.5 text-white text-sm outline-none focus:border-violet-500/60"
                />
              )}
            </div>
          ))}
        </div>
        <button onClick={save} disabled={saving}
          className="mt-5 w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
          {saved ? <><Check size={15}/> Сохранено</> : saving ? 'Сохранение...' : 'Сохранить'}
        </button>
      </GlassCard>

      {/* Google preview mock */}
      <GlassCard className="p-6">
        <h3 className="text-white font-semibold mb-5">Предпросмотр в Google</h3>
        <div className="bg-white rounded-xl p-5 space-y-1">
          <p className="text-[#1a0dab] text-lg font-medium leading-snug truncate">
            {seo.seo_title || 'Заголовок страницы'}
          </p>
          <p className="text-[#006621] text-xs">https://ai-agenthub.ru</p>
          <p className="text-[#545454] text-sm leading-relaxed line-clamp-2">
            {seo.seo_description || 'Описание страницы появится здесь...'}
          </p>
        </div>
        <div className="mt-4 p-3 bg-white/[0.03] rounded-xl">
          <p className="text-gray-500 text-xs font-medium mb-1">Keywords</p>
          <p className="text-gray-400 text-xs">{seo.seo_keywords || '—'}</p>
        </div>
      </GlassCard>
    </div>
  )
}

/* ─── TAB: Тарифы ─── */
function TabPlans() {
  const [plans, setPlans]     = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Plan | null>(null)
  const [adding, setAdding]   = useState(false)
  const [saving, setSaving]   = useState(false)
  const emptyPlan: Omit<Plan, 'id'> = { name: '', description: '', price: 0, max_bots: 1, max_messages_per_month: 1000, has_rag: false, has_google: false, is_active: true }
  const [form, setForm]       = useState<any>(emptyPlan)

  const load = () => {
    api.get('/admin/plans')
      .then(r => { setPlans(r.data?.data ?? r.data); setLoading(false) })
      .catch(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const openEdit = (p: Plan) => { setEditing(p); setForm({ ...p }); setAdding(false) }
  const openAdd  = ()        => { setAdding(true); setEditing(null); setForm(emptyPlan) }
  const closeForm = ()       => { setEditing(null); setAdding(false) }

  const save = async () => {
    setSaving(true)
    try {
      if (editing) await api.put(`/admin/plans/${editing.id}`, form)
      else         await api.post('/admin/plans', form)
      closeForm()
      load()
    } catch (e: any) { alert(e.response?.data?.message || 'Ошибка') } finally { setSaving(false) }
  }

  const deletePlan = async (id: number) => {
    if (!confirm('Удалить тариф?')) return
    await api.delete(`/admin/plans/${id}`)
    setPlans(prev => prev.filter(p => p.id !== id))
  }

  if (loading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin"/></div>

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={openAdd}
          className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors">
          <Plus size={15}/> Добавить тариф
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {plans.map(p => (
          <GlassCard key={p.id} className="p-5">
            <div className="flex items-start justify-between mb-3">
              <div>
                <h3 className="text-white font-semibold">{p.name}</h3>
                <p className="text-gray-500 text-xs mt-0.5">{p.description}</p>
              </div>
              <Badge ok={p.is_active}/>
            </div>
            <p className="text-2xl font-bold text-white mb-3">₽{p.price.toLocaleString('ru')}<span className="text-gray-500 text-sm font-normal">/мес</span></p>
            <ul className="text-xs text-gray-500 space-y-1 mb-5">
              <li>Ботов: {p.max_bots >= 999 ? '∞' : p.max_bots}</li>
              <li>Сообщений: {p.max_messages_per_month >= 999999 ? '∞' : p.max_messages_per_month.toLocaleString('ru')}/мес</li>
              <li>RAG: {p.has_rag ? 'Да' : 'Нет'}</li>
              <li>Google: {p.has_google ? 'Да' : 'Нет'}</li>
            </ul>
            <div className="flex gap-2">
              <button onClick={() => openEdit(p)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-white/10 text-gray-400 hover:text-white hover:bg-white/[0.06] text-xs transition-colors">
                <Edit2 size={12}/> Изменить
              </button>
              <button onClick={() => deletePlan(p.id)}
                className="p-2 rounded-xl border border-white/10 text-gray-600 hover:text-red-400 hover:border-red-500/30 transition-colors">
                <Trash2 size={14}/>
              </button>
            </div>
          </GlassCard>
        ))}
      </div>

      {/* Plan form modal */}
      {(editing || adding) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <GlassCard className="w-full max-w-md p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-white font-semibold text-lg">{adding ? 'Добавить тариф' : 'Редактировать тариф'}</h3>
              <button onClick={closeForm} className="text-gray-500 hover:text-white"><X size={18}/></button>
            </div>
            <div className="space-y-4">
              {[
                { key: 'name',        label: 'Название', type: 'text'   },
                { key: 'description', label: 'Описание', type: 'text'   },
                { key: 'price',       label: 'Цена ₽/мес', type: 'number' },
                { key: 'max_bots',    label: 'Макс. ботов (999=∞)', type: 'number' },
                { key: 'max_messages_per_month', label: 'Макс. сообщений/мес (999999=∞)', type: 'number' },
              ].map(f => (
                <div key={f.key}>
                  <label className="block text-gray-400 text-xs mb-1.5">{f.label}</label>
                  <input
                    type={f.type}
                    value={form[f.key]}
                    onChange={e => setForm((prev: any) => ({ ...prev, [f.key]: f.type === 'number' ? Number(e.target.value) : e.target.value }))}
                    className="w-full bg-white/[0.05] border border-white/[0.08] rounded-xl px-4 py-2.5 text-white text-sm outline-none focus:border-violet-500/60"
                  />
                </div>
              ))}
              {[
                { key: 'has_rag',    label: 'RAG-поиск' },
                { key: 'has_google', label: 'Google-интеграции' },
                { key: 'is_active',  label: 'Активен' },
              ].map(f => (
                <label key={f.key} className="flex items-center gap-3 cursor-pointer">
                  <div
                    onClick={() => setForm((prev: any) => ({ ...prev, [f.key]: !prev[f.key] }))}
                    className={`w-10 h-5.5 rounded-full relative transition-colors ${form[f.key] ? 'bg-violet-600' : 'bg-gray-700'}`}
                    style={{ height: '22px' }}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${form[f.key] ? 'translate-x-5' : 'translate-x-0.5'}`}/>
                  </div>
                  <span className="text-gray-300 text-sm">{f.label}</span>
                </label>
              ))}
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={closeForm}
                className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 hover:text-white text-sm transition-colors">
                Отмена
              </button>
              <button onClick={save} disabled={saving}
                className="flex-1 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-colors disabled:opacity-50">
                {saving ? 'Сохранение...' : 'Сохранить'}
              </button>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  )
}

/* ─────────────────────── Main ─────────────────────── */
const TABS = [
  { id: 'stats',   label: 'Статистика', icon: BarChart2  },
  { id: 'clients', label: 'Клиенты',    icon: Users      },
  { id: 'seo',     label: 'SEO',        icon: Settings2  },
  { id: 'plans',   label: 'Тарифы',     icon: TrendingUp },
]

export default function AdminPage() {
  const router = useRouter()
  const role   = useAuthStore(s => s.role)
  const [tab, setTab] = useState('stats')

  useEffect(() => {
    if (role && role !== 'admin') router.replace('/dashboard')
  }, [role, router])

  if (!role || role !== 'admin') return null

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Администрирование</h1>
        <p className="text-gray-500 text-sm mt-1">Управление клиентами, тарифами и настройками</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white/[0.03] border border-white/[0.08] rounded-xl p-1 mb-6 w-fit">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === t.id
                ? 'bg-violet-600 text-white shadow'
                : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            <t.icon size={15}/>
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {tab === 'stats'   && <TabStats   />}
      {tab === 'clients' && <TabClients />}
      {tab === 'seo'     && <TabSeo     />}
      {tab === 'plans'   && <TabPlans   />}
    </div>
  )
}
