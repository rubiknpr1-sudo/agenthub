'use client'
import { useState, useEffect } from 'react'
import api from '@/lib/api'
import { Search, Bot, ChevronLeft, ChevronRight, MessageSquare, Clock, User, Wrench, Calendar, DollarSign, Cpu, Download } from 'lucide-react'

function formatTime(d: string) {
  return new Date(d).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' })
}

// Безопасный рендеринг Telegram HTML + автоссылки
const ALLOWED_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'a', 'code', 'pre', 'br'])

function sanitizeHtml(html: string): string {
  // Убираем опасные теги, оставляем только разрешённые
  return html.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/gi, (match, tag) => {
    const t = tag.toLowerCase()
    if (!ALLOWED_TAGS.has(t)) return ''
    // Для <a> — оставляем только href
    if (t === 'a' && match.startsWith('<a')) {
      const hrefMatch = match.match(/href\s*=\s*["']([^"']+)["']/i)
      if (hrefMatch) {
        return `<a href="${hrefMatch[1]}" target="_blank" rel="noopener noreferrer" class="log-link">`
      }
      return '<a class="log-link">'
    }
    return match.startsWith('</') ? `</${t}>` : `<${t}>`
  })
}

function formatMessageHtml(text: string): string {
  if (!text) return ''
  let html = text

  // Сначала санитизируем существующий HTML
  html = sanitizeHtml(html)

  // Автоссылки: превращаем голые URL в кликабельные (но не те, что уже внутри <a>)
  html = html.replace(
    /(?<!href=["'])(https?:\/\/[^\s<>"']+)/gi,
    (url) => {
      // Если это изображение — показываем превью
      if (/\.(jpg|jpeg|png|gif|webp|bmp)(\?[^\s]*)?$/i.test(url)) {
        return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="log-link">${url}</a><br/><img src="${url}" class="log-image" loading="lazy" />`
      }
      return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="log-link">${url}</a>`
    }
  )

  return html
}

function extractToolActions(text: string): string[] {
  const actions: string[] = []
  const patterns = [
    /(?:создал|создано|добавлено?|записано?)\s+событие/gi,
    /(?:создал|создана?|добавлена?)\s+задач[аеу]/gi,
    /(?:создал|создана?)\s+(?:таблиц[аеу]|Google\s*(?:Таблиц|Sheet))/gi,
    /(?:создал|создан)\s+(?:документ|Google\s*Док)/gi,
    /(?:отправил|отправлено?)\s+письм[ао]/gi,
    /Google\s*Calendar.*(?:создан|добавлен|записан)/gi,
    /Google\s*Tasks?.*(?:создан|добавлен)/gi,
    /Google\s*(?:Sheets?|Таблиц).*(?:создан|добавлен)/gi,
    /Google\s*(?:Docs?|Документ).*(?:создан)/gi,
    /Gmail.*(?:отправлен)/gi,
    /(?:найдено|результат.*поиска).*(?:база знаний|knowledge)/gi,
  ]
  for (const p of patterns) {
    const m = text.match(p)
    if (m) actions.push(m[0])
  }
  return actions
}

interface LogItem {
  id: number
  bot_id: number
  bot?: { id: number; name: string }
  telegram_user_id: string
  telegram_username: string
  user_message: string
  bot_reply: string
  created_at: string
  model_used?: string
  cost_usd?: number
  input_tokens?: number
  output_tokens?: number
}

interface BotOption { id: number; name: string }

const PERIODS = [
  { value: '', label: 'Все время' },
  { value: 'today', label: 'Сегодня' },
  { value: 'week', label: 'Неделя' },
  { value: 'month', label: 'Месяц' },
]

export default function LogsPage() {
  const [logs, setLogs]         = useState<LogItem[]>([])
  const [loading, setLoading]   = useState(true)
  const [search, setSearch]     = useState('')
  const [botFilter, setBotFilter] = useState('')
  const [period, setPeriod]     = useState('')
  const [bots, setBots]         = useState<BotOption[]>([])
  const [botCounts, setBotCounts] = useState<Record<string, number>>({})
  const [page, setPage]         = useState(1)
  const [lastPage, setLastPage] = useState(1)
  const [total, setTotal]       = useState(0)

  useEffect(() => {
    api.get('/bots').then(r => setBots(r.data.map((b: any) => ({ id: b.id, name: b.name })))).catch(()=>{})
    api.get('/logs/bot-counts').then(r => setBotCounts(r.data || {})).catch(()=>{})
  }, [])

  useEffect(() => {
    setLoading(true)
    const params: any = { page, per_page: 30 }
    if (search.trim()) params.search = search.trim()
    if (botFilter) params.bot_id = botFilter
    if (period) params.period = period
    api.get('/logs', { params })
      .then(r => {
        setLogs(r.data.data || [])
        setLastPage(r.data.last_page || 1)
        setTotal(r.data.total || 0)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [page, search, botFilter, period])

  // Debounced search
  const [searchInput, setSearchInput] = useState('')
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1) }, 400)
    return () => clearTimeout(t)
  }, [searchInput])

  const handleBotFilter = (val: string) => {
    setBotFilter(val)
    setPage(1)
  }

  const handlePeriod = (val: string) => {
    setPeriod(val)
    setPage(1)
  }

  const handleExport = () => {
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (botFilter) params.set('bot_id', botFilter)
    if (period) params.set('period', period)
    const url = `${api.defaults.baseURL}/logs/export?${params.toString()}`
    const token = localStorage.getItem('token')
    // Download via hidden link with auth
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.blob())
      .then(blob => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = `agenthub-logs-${new Date().toISOString().slice(0,10)}.csv`
        a.click()
        URL.revokeObjectURL(a.href)
      })
      .catch(() => alert('Ошибка экспорта'))
  }

  const totalMessages = Object.values(botCounts).reduce((a, b) => a + b, 0)

  // Группируем логи по дням
  const groupedByDate: { date: string; items: LogItem[] }[] = []
  let lastDate = ''
  for (const log of logs) {
    const d = new Date(log.created_at).toDateString()
    if (d !== lastDate) {
      groupedByDate.push({ date: log.created_at, items: [] })
      lastDate = d
    }
    groupedByDate[groupedByDate.length - 1].items.push(log)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Логи</h1>
        <p className="text-gray-500 text-sm mt-1">Все диалоги со всех ботов · {total} сообщений</p>
      </div>

      {/* Bot filter — крупные карточки */}
      <div className="flex gap-3 flex-wrap">
        <button onClick={() => handleBotFilter('')}
          className={`group relative flex items-center gap-2.5 px-5 py-3 rounded-2xl text-sm font-semibold transition-all ${
            !botFilter
              ? 'bg-gradient-to-br from-violet-500/25 to-indigo-500/25 text-violet-200 border border-violet-500/40 shadow-lg shadow-violet-500/15'
              : 'text-gray-400 hover:text-white hover:bg-white/[0.06] border border-white/10 hover:border-white/20'
          }`}>
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
            !botFilter ? 'bg-violet-500/30' : 'bg-white/10 group-hover:bg-white/15'
          }`}>
            <MessageSquare className="w-4 h-4" />
          </div>
          <div className="text-left">
            <div>Все боты</div>
            <div className={`text-[10px] font-normal ${!botFilter ? 'text-violet-400/70' : 'text-gray-600'}`}>
              {totalMessages} сообщ.
            </div>
          </div>
        </button>
        {bots.map(b => {
          const count = botCounts[String(b.id)] || 0
          return (
            <button key={b.id} onClick={() => handleBotFilter(String(b.id))}
              className={`group relative flex items-center gap-2.5 px-5 py-3 rounded-2xl text-sm font-semibold transition-all ${
                botFilter === String(b.id)
                  ? 'bg-gradient-to-br from-violet-500/25 to-indigo-500/25 text-violet-200 border border-violet-500/40 shadow-lg shadow-violet-500/15'
                  : 'text-gray-400 hover:text-white hover:bg-white/[0.06] border border-white/10 hover:border-white/20'
              }`}>
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                botFilter === String(b.id) ? 'bg-violet-500/30' : 'bg-white/10 group-hover:bg-white/15'
              }`}>
                <Bot className="w-4 h-4" />
              </div>
              <div className="text-left">
                <div>{b.name}</div>
                <div className={`text-[10px] font-normal ${botFilter === String(b.id) ? 'text-violet-400/70' : 'text-gray-600'}`}>
                  {count} сообщ.
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {/* Filters row: period + search */}
      <div className="flex gap-3 items-center flex-wrap">
        {/* Period filter */}
        <div className="flex bg-white/[0.04] border border-white/10 rounded-xl overflow-hidden">
          {PERIODS.map(p => (
            <button key={p.value} onClick={() => handlePeriod(p.value)}
              className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium transition-all ${
                period === p.value
                  ? 'bg-violet-500/20 text-violet-300'
                  : 'text-gray-500 hover:text-gray-300 hover:bg-white/[0.04]'
              }`}>
              {p.value === '' && <Calendar className="w-3 h-3" />}
              {p.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
          <input
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            placeholder="Поиск по тексту сообщений, юзернейму..."
            className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-violet-500"
          />
        </div>

        {/* Export CSV */}
        <button onClick={handleExport}
          className="flex items-center gap-2 px-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-gray-400 hover:text-white hover:bg-white/10 transition-colors shrink-0">
          <Download className="w-4 h-4" />CSV
        </button>
      </div>

      {/* Chat-style logs */}
      {loading ? (
        <div className="text-center text-gray-500 py-16">Загрузка...</div>
      ) : logs.length === 0 ? (
        <div className="text-center py-20 text-gray-600">
          <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Логов не найдено</p>
        </div>
      ) : (
        <div className="bg-white/[0.03] border border-white/10 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 space-y-1">
            {groupedByDate.map((group, gi) => (
              <div key={gi}>
                {/* Дата-разделитель */}
                <div className="flex items-center justify-center my-4">
                  <div className="bg-white/10 rounded-full px-4 py-1">
                    <span className="text-[11px] text-gray-400">{formatDate(group.date)}</span>
                  </div>
                </div>

                {group.items.map(log => {
                  const toolActions = extractToolActions(log.bot_reply || '')
                  const isVoice = log.user_message.startsWith('\ud83c\udfa4')
                  const isDoc = log.user_message.startsWith('\ud83d\udcc4') || log.user_message.startsWith('\ud83d\udcce')
                  const hasCost = log.cost_usd && log.cost_usd > 0

                  return (
                    <div key={log.id} className="mb-5">
                      {/* Шапка: бот + пользователь + время + модель/стоимость */}
                      <div className="flex items-center gap-2 mb-2 px-1">
                        <div className="w-5 h-5 bg-indigo-900/60 rounded-full flex items-center justify-center">
                          <Bot size={10} className="text-indigo-400" />
                        </div>
                        <span className="text-[11px] font-medium text-indigo-400">{log.bot?.name || `Бот #${log.bot_id}`}</span>
                        <span className="text-gray-700 text-[11px]">·</span>
                        <span className="text-[11px] text-gray-500">@{log.telegram_username || log.telegram_user_id}</span>
                        <span className="ml-auto flex items-center gap-2.5">
                          {log.model_used && (
                            <span className="flex items-center gap-1 text-[9px] text-gray-600 bg-white/[0.04] px-1.5 py-0.5 rounded">
                              <Cpu size={8} />{log.model_used.replace(/-\d{8}$/, '')}
                            </span>
                          )}
                          {hasCost && (
                            <span className="flex items-center gap-0.5 text-[9px] text-emerald-600">
                              <DollarSign size={8} />{Number(log.cost_usd).toFixed(4)}
                            </span>
                          )}
                          <span className="text-[10px] text-gray-600 flex items-center gap-1">
                            <Clock size={9}/>{formatTime(log.created_at)}
                          </span>
                        </span>
                      </div>

                      {/* Сообщение пользователя — справа */}
                      <div className="flex justify-end mb-1.5">
                        <div className="max-w-[75%] flex items-end gap-2">
                          <div
                            className={`log-content px-4 py-2.5 rounded-2xl rounded-br-sm text-sm leading-relaxed whitespace-pre-wrap ${
                              isVoice ? 'bg-violet-600/30 border border-violet-500/20' :
                              isDoc ? 'bg-amber-600/20 border border-amber-500/20' :
                              'bg-violet-600 text-white'
                            }`}
                            dangerouslySetInnerHTML={{ __html: formatMessageHtml(log.user_message) }}
                          />
                          <div className="w-6 h-6 bg-violet-600/30 rounded-full flex items-center justify-center shrink-0">
                            <User size={11} className="text-violet-300" />
                          </div>
                        </div>
                      </div>

                      {/* Инструменты — если были tool calls */}
                      {toolActions.length > 0 && (
                        <div className="flex justify-center my-1.5">
                          <div className="flex flex-wrap gap-1.5 justify-center">
                            {toolActions.map((action, ai) => (
                              <div key={ai} className="flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-2.5 py-0.5">
                                <Wrench size={9} className="text-emerald-400" />
                                <span className="text-[10px] text-emerald-400">{action}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Ответ бота — слева */}
                      {log.bot_reply && (
                        <div className="flex justify-start">
                          <div className="max-w-[75%] flex items-end gap-2">
                            <div className="w-6 h-6 bg-white/10 rounded-full flex items-center justify-center shrink-0">
                              <Bot size={11} className="text-gray-400" />
                            </div>
                            <div
                              className="log-content bg-white/[0.07] border border-white/10 px-4 py-2.5 rounded-2xl rounded-bl-sm text-sm text-gray-200 leading-relaxed whitespace-pre-wrap"
                              dangerouslySetInnerHTML={{ __html: formatMessageHtml(log.bot_reply) }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pagination */}
      {lastPage > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="p-2 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 disabled:opacity-30 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm text-gray-400">
            {page} / {lastPage}
          </span>
          <button
            onClick={() => setPage(p => Math.min(lastPage, p + 1))}
            disabled={page === lastPage}
            className="p-2 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 disabled:opacity-30 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  )
}
