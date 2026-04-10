'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Zap, Bot, Brain, BarChart2, CheckCircle2, ArrowRight,
  ChevronDown, ChevronUp, Mic, Search, Globe, Star,
} from 'lucide-react'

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

const FEATURES = [
  { icon: Bot,       title: 'Telegram-боты',            desc: 'Создайте умного бота для Telegram за 5 минут. Без кода, без сложных настроек.',                          color: 'from-violet-500 to-indigo-500'  },
  { icon: Brain,     title: 'Топовые AI-модели',         desc: 'Claude, GPT-4o, Gemini, Grok — выбирайте лучшую модель для каждого бота.',                               color: 'from-indigo-500 to-blue-500'    },
  { icon: Search,    title: 'Поиск по документам (RAG)', desc: 'Загрузите PDF и DOCX — бот будет отвечать на вопросы из вашей базы знаний.',                              color: 'from-blue-500 to-cyan-500'      },
  { icon: Globe,     title: 'Google-интеграции',         desc: 'Подключите Google Calendar, Gmail, Sheets прямо в чат-бота.',                                             color: 'from-emerald-500 to-teal-500'   },
  { icon: Mic,       title: 'Голосовые звонки',          desc: 'AI-помощник для входящих звонков. Распознаёт речь и отвечает голосом.',                                   color: 'from-orange-500 to-rose-500'    },
  { icon: BarChart2, title: 'Аналитика',                 desc: 'Следите за активностью пользователей, популярными вопросами и работой бота.',                            color: 'from-purple-500 to-pink-500'    },
]

const STEPS = [
  { num: '01', title: 'Создайте бота',       desc: 'Укажите имя, системный промпт и выберите AI-модель.' },
  { num: '02', title: 'Подключите Telegram', desc: 'Вставьте токен от @BotFather — бот сразу появится в Telegram.' },
  { num: '03', title: 'Запустите',           desc: 'Бот готов. Добавьте в группы или пусть отвечает в личных чатах.' },
]

const FAQ_ITEMS = [
  { q: 'Какие AI-модели поддерживаются?',      a: 'Claude Sonnet/Opus (Anthropic), GPT-4o/GPT-4 (OpenAI), Gemini Pro/Flash (Google), Grok (xAI). Модель выбирается отдельно для каждого бота.' },
  { q: 'Нужны ли технические знания?',          a: 'Нет. Настройте бота через форму, вставьте Telegram-токен и запустите. Без кода и сложных конфигураций.' },
  { q: 'Что такое RAG?',                        a: 'RAG — технология, позволяющая боту отвечать на вопросы, используя ваши документы. Загрузите PDF, DOCX, TXT — бот ищет ответы в них.' },
  { q: 'Можно ли добавить бота в группу?',      a: 'Да. Три режима: только при упоминании (@bot), по ключевому слову или отвечать на все сообщения.' },
  { q: 'Как работает тарификация?',             a: 'Абонентская плата фиксирована. Ключи OpenAI/Anthropic — ваши собственные, затраты на токены вы контролируете сами.' },
]

const DEFAULT_PLANS: Plan[] = [
  { id: 1, name: 'Старт',   description: 'Для частных лиц и малого бизнеса', price: 990,  max_bots: 1,   max_messages_per_month: 1000,   has_rag: false, has_google: false, is_active: true },
  { id: 2, name: 'Бизнес',  description: 'Для растущих команд',               price: 2490, max_bots: 5,   max_messages_per_month: 10000,  has_rag: true,  has_google: true,  is_active: true },
  { id: 3, name: 'Про',     description: 'Без ограничений для крупных задач', price: 5990, max_bots: 999, max_messages_per_month: 999999, has_rag: true,  has_google: true,  is_active: true },
]

/* ─────────────────────── Navbar ─────────────────────── */
function Navbar({ isLoggedIn }: { isLoggedIn: boolean }) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', h)
    return () => window.removeEventListener('scroll', h)
  }, [])
  return (
    <header className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${scrolled ? 'bg-gray-950/95 backdrop-blur-xl border-b border-gray-800/60' : ''}`}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between h-16">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-gradient-to-br from-violet-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-violet-500/30">
            <Zap size={15} className="text-white" />
          </div>
          <span className="text-white font-bold text-lg">AgentHub</span>
        </div>
        <nav className="hidden md:flex items-center gap-6 text-sm text-gray-400">
          <a href="#features" className="hover:text-white transition-colors">Возможности</a>
          <a href="#pricing"  className="hover:text-white transition-colors">Тарифы</a>
          <a href="#how"      className="hover:text-white transition-colors">Как работает</a>
          <a href="#faq"      className="hover:text-white transition-colors">FAQ</a>
        </nav>
        <div className="flex items-center gap-3">
          {isLoggedIn ? (
            <Link href="/dashboard" className="text-sm bg-violet-600 hover:bg-violet-500 text-white px-4 py-2 rounded-xl font-medium transition-colors">
              Перейти в дашборд
            </Link>
          ) : (
            <>
              <Link href="/login" className="text-sm text-gray-400 hover:text-white transition-colors px-3 py-2">Войти</Link>
              <Link href="/register" className="text-sm bg-violet-600 hover:bg-violet-500 text-white px-4 py-2 rounded-xl font-medium transition-colors">
                Начать бесплатно
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

/* ─────────────────────── Hero ─────────────────────── */
function Hero() {
  return (
    <section className="min-h-screen flex items-center justify-center pt-16 pb-16 px-4 relative overflow-hidden">
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[800px] h-[600px] bg-gradient-to-b from-violet-600/20 to-transparent rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 left-10  w-64 h-64 bg-indigo-600/10  rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 right-10 w-56 h-56 bg-purple-600/10  rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-4xl mx-auto text-center relative z-10">
        <div className="inline-flex items-center gap-2 bg-violet-500/10 border border-violet-500/20 text-violet-300 text-xs font-medium px-4 py-2 rounded-full mb-8">
          <Star size={11} className="fill-violet-400 text-violet-400" />
          Claude · GPT-4o · Gemini · Grok — в одной платформе
        </div>

        <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold text-white leading-tight mb-6">
          Умные боты для{' '}
          <span className="bg-gradient-to-r from-violet-400 to-indigo-400 bg-clip-text text-transparent">
            Telegram
          </span>
          <br />без кода
        </h1>

        <p className="text-gray-400 text-lg sm:text-xl max-w-2xl mx-auto mb-10 leading-relaxed">
          Создайте AI-бота за 5 минут. Подключите документы, Google Календарь, голосовые звонки. Работает 24/7.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
          <Link href="/register" className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-semibold px-8 py-4 rounded-2xl transition-all shadow-lg shadow-violet-500/25 text-base">
            Начать бесплатно <ArrowRight size={18} />
          </Link>
          <Link href="/login" className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 text-white font-medium px-8 py-4 rounded-2xl transition-all text-base">
            Войти в аккаунт
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-4 max-w-xl mx-auto">
          {[
            { label: 'Ботов запущено',    val: '120+' },
            { label: 'Сообщений в день',  val: '15k+' },
            { label: 'AI-моделей',        val: '7'    },
          ].map(s => (
            <div key={s.label} className="bg-white/[0.04] backdrop-blur border border-white/[0.08] rounded-2xl px-4 py-5 text-center">
              <div className="text-2xl font-bold text-white">{s.val}</div>
              <div className="text-xs text-gray-500 mt-1">{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ─────────────────────── Features ─────────────────────── */
function Features() {
  return (
    <section id="features" className="py-24 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">Всё что нужно для AI-бота</h2>
          <p className="text-gray-400 text-lg">Мощные инструменты в одной платформе</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map(f => (
            <div key={f.title} className="bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.07] rounded-2xl p-6 transition-all">
              <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${f.color} flex items-center justify-center mb-4 shadow-lg`}>
                <f.icon size={20} className="text-white" />
              </div>
              <h3 className="text-white font-semibold text-base mb-2">{f.title}</h3>
              <p className="text-gray-500 text-sm leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ─────────────────────── Pricing ─────────────────────── */
function Pricing({ plans }: { plans: Plan[] }) {
  const display = plans.filter(p => p.is_active).length > 0 ? plans.filter(p => p.is_active) : DEFAULT_PLANS
  return (
    <section id="pricing" className="py-24 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">Тарифы</h2>
          <p className="text-gray-400 text-lg">Прозрачные цены, никаких скрытых платежей</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {display.map((plan, i) => {
            const isPopular = i === 1
            const botLabel  = plan.max_bots >= 999 ? 'Неограниченно ботов' : `До ${plan.max_bots} ${plan.max_bots === 1 ? 'бота' : 'ботов'}`
            const msgLabel  = plan.max_messages_per_month >= 999999 ? 'Неограниченно сообщений' : `${plan.max_messages_per_month.toLocaleString('ru')} сообщений/мес`
            return (
              <div key={plan.id} className={`relative rounded-2xl p-6 flex flex-col ${
                isPopular
                  ? 'bg-gradient-to-b from-violet-700/30 to-indigo-700/10 border-2 border-violet-500/60 shadow-xl shadow-violet-500/10'
                  : 'bg-white/[0.03] border border-white/[0.08]'
              }`}>
                {isPopular && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-gradient-to-r from-violet-500 to-indigo-500 text-white text-xs font-semibold px-4 py-1 rounded-full whitespace-nowrap">
                    Популярный
                  </div>
                )}
                <div className="mb-5">
                  <h3 className="text-white font-bold text-xl mb-1">{plan.name}</h3>
                  <p className="text-gray-500 text-sm">{plan.description}</p>
                </div>
                <div className="mb-6">
                  <div className="flex items-end gap-1">
                    <span className="text-4xl font-extrabold text-white">
                      {plan.price === 0 ? 'Бесплатно' : `₽${plan.price.toLocaleString('ru')}`}
                    </span>
                    {plan.price > 0 && <span className="text-gray-500 text-sm mb-1.5">/мес</span>}
                  </div>
                </div>
                <ul className="space-y-3 mb-8 flex-1 text-sm">
                  {[
                    { label: botLabel,          ok: true           },
                    { label: msgLabel,           ok: true           },
                    { label: 'Все AI-модели',    ok: true           },
                    { label: 'RAG-поиск',        ok: plan.has_rag   },
                    { label: 'Google-интеграции',ok: plan.has_google},
                    { label: 'Поддержка 24/7',   ok: true           },
                  ].map(item => (
                    <li key={item.label} className={`flex items-center gap-2 ${item.ok ? 'text-gray-300' : 'text-gray-600 line-through'}`}>
                      <CheckCircle2 size={15} className={item.ok ? 'text-violet-400 shrink-0' : 'text-gray-700 shrink-0'} />
                      {item.label}
                    </li>
                  ))}
                </ul>
                <Link href="/register" className={`w-full text-center font-semibold py-3 rounded-xl transition-all text-sm ${
                  isPopular
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white shadow-lg shadow-violet-500/25'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/10'
                }`}>
                  Выбрать тариф
                </Link>
              </div>
            )
          })}
        </div>
        <p className="text-center text-gray-600 text-xs mt-6">
          Стоимость AI-токенов (OpenAI, Anthropic и др.) оплачивается на ваших API-ключах отдельно
        </p>
      </div>
    </section>
  )
}

/* ─────────────────────── How it works ─────────────────────── */
function HowItWorks() {
  return (
    <section id="how" className="py-24 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">Как это работает</h2>
          <p className="text-gray-400 text-lg">Три шага до готового бота</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          {STEPS.map(s => (
            <div key={s.num} className="text-center">
              <div className="w-14 h-14 bg-gradient-to-br from-violet-600/30 to-indigo-600/30 border border-violet-500/30 rounded-2xl flex items-center justify-center mx-auto mb-5">
                <span className="text-violet-400 font-bold text-lg">{s.num}</span>
              </div>
              <h3 className="text-white font-semibold text-lg mb-2">{s.title}</h3>
              <p className="text-gray-500 text-sm leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ─────────────────────── FAQ ─────────────────────── */
function FAQ() {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <section id="faq" className="py-24 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">Частые вопросы</h2>
        </div>
        <div className="space-y-3">
          {FAQ_ITEMS.map((item, i) => (
            <div key={i} className="bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-hidden">
              <button
                onClick={() => setOpen(open === i ? null : i)}
                className="w-full flex items-center justify-between px-5 py-4 text-left gap-4"
              >
                <span className="text-white text-sm font-medium">{item.q}</span>
                {open === i
                  ? <ChevronUp   size={16} className="text-violet-400 shrink-0" />
                  : <ChevronDown size={16} className="text-gray-500  shrink-0" />}
              </button>
              {open === i && (
                <div className="px-5 pb-4 text-gray-400 text-sm leading-relaxed border-t border-white/[0.06] pt-3">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ─────────────────────── CTA ─────────────────────── */
function CTA() {
  return (
    <section className="py-24 px-4">
      <div className="max-w-3xl mx-auto text-center">
        <div className="bg-gradient-to-br from-violet-900/40 to-indigo-900/40 border border-violet-500/20 rounded-3xl px-8 py-14">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">Готовы запустить бота?</h2>
          <p className="text-gray-400 text-lg mb-8">Создайте первого бота прямо сейчас</p>
          <Link href="/register" className="inline-flex items-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-semibold px-10 py-4 rounded-2xl transition-all shadow-lg shadow-violet-500/30 text-base">
            Начать бесплатно <ArrowRight size={18} />
          </Link>
        </div>
      </div>
    </section>
  )
}

/* ─────────────────────── Footer ─────────────────────── */
function Footer() {
  return (
    <footer className="py-10 px-4 border-t border-gray-800/60">
      <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-gradient-to-br from-violet-500 to-indigo-600 rounded-lg flex items-center justify-center">
            <Zap size={13} className="text-white" />
          </div>
          <span className="text-white font-bold">AgentHub</span>
        </div>
        <p className="text-gray-600 text-sm">© {new Date().getFullYear()} AgentHub. Все права защищены.</p>
        <nav className="flex items-center gap-5 text-sm text-gray-500">
          <a href="#" className="hover:text-gray-300 transition-colors">Условия</a>
          <a href="#" className="hover:text-gray-300 transition-colors">Политика</a>
          <a href="#" className="hover:text-gray-300 transition-colors">Контакты</a>
        </nav>
      </div>
    </footer>
  )
}

/* ─────────────────────── Main ─────────────────────── */
export default function LandingPage() {
  const [plans, setPlans]       = useState<Plan[]>([])
  const [isLoggedIn, setIsLoggedIn] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsLoggedIn(!!localStorage.getItem('token'))
    }
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/public/plans`)
      .then(r => r.json())
      .then(d => {
      const raw = Array.isArray(d) ? d : (d.data ?? [])
      setPlans(raw.map((p: any) => ({ ...p, price: Number(p.price) })))
    })
      .catch(() => {})
  }, [])

  return (
    <div className="bg-gray-950 min-h-screen text-white">
      <Navbar isLoggedIn={isLoggedIn} />
      <Hero />
      <Features />
      <Pricing plans={plans} />
      <HowItWorks />
      <FAQ />
      <CTA />
      <Footer />
    </div>
  )
}
