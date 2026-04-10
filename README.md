# AgentHub — AI Bot Platform

> Multi-tenant platform for creating and managing AI-powered Telegram bots with RAG, multi-LLM support, and Google Workspace integration.

**Live:** [ai-agenthub.ru](https://ai-agenthub.ru)

---

## Features

- **Multi-tenant architecture** — each user manages their own bots independently
- **RAG pipeline** — upload documents (PDF, TXT), automatic chunking, vector embeddings via OpenAI, semantic search with Qdrant
- **Multi-LLM support** — switch between Anthropic Claude, OpenAI GPT, Google Gemini, and Grok per bot
- **Google Workspace integration** — Calendar, Drive, Docs, Gmail via OAuth 2.0
- **Automated briefings** — morning and evening summaries with tender parsing from RSS, HTML, and Telegram channels
- **Subscription billing** — plan management, subscription tracking, admin panel
- **Admin panel** — client management, analytics, SEO settings

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| Frontend | Next.js 14, React 18, TypeScript, Tailwind CSS, Zustand |
| Backend | Laravel 12, PHP 8.3, REST API, Sanctum Auth |
| Databases | PostgreSQL 16, Redis 7, Qdrant (Vector DB) |
| AI/ML | OpenAI API, Anthropic API, Google Gemini, Grok, RAG |
| Infrastructure | Docker, Nginx, PM2, Ubuntu, Let's Encrypt SSL |
| Integrations | Telegram Bot API, Google OAuth, Voximplant VoIP |

## Architecture

```
User → Telegram Bot → Laravel Queue → LLM Service
                                   ↓
                              Qdrant (RAG)
                              Redis (cache)
                              PostgreSQL (data)
```

## Key Modules

- `LLMService` — unified interface for all LLM providers
- `KnowledgeService` — document processing, chunking, embedding, search
- `MorningBriefing` / `EveningBriefing` — scheduled AI-generated summaries
- `GoogleService` — full Google Workspace API integration
- `BotPoll` — long-polling Telegram message processor

---

*Built by [Rudolf Edemsky](https://github.com/rubiknpr1-sudo)*
