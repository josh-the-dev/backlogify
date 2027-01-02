# Backlogify

[![CI](https://github.com/josh-the-dev/backlogify/actions/workflows/ci.yml/badge.svg)](https://github.com/josh-the-dev/backlogify/actions/workflows/ci.yml)

A full-stack video game backlog tracker. Search 500k+ games via the RAWG API, add them to your personal library, and track progress across **Backlog → Playing → Played**.

## Features

- **Game Search** - Full-text search across 500,000+ games powered by the [RAWG API](https://rawg.io/apidocs)
- **Backlog Management** - Add, update, and remove games from your personal library
- **Status Tracking** - Organise games as `Backlog`, `Playing`, `Paused`, `Played`, or `Abandoned`
- **Export** - Download your whole library as CSV or JSON
- **Game Details** - Descriptions, genres, platforms, and release dates
- **Authenticated** - Per-user data isolation via Clerk JWT; all routes protected by an internal API key
- **Paginated API** - Configurable `limit`/`offset` pagination with input validation on every endpoint
- **Rate Limited** - 100 requests per minute per client via `@nestjs/throttler`
- **Health Check** - `GET /health` confirms database connectivity; suitable for Railway/k8s readiness probes
- **Request Tracing** - Every request gets a `X-Request-ID` correlation ID threaded through logs and error responses
- **Structured Logging** - `[correlationId] METHOD /path status - Xms` on every response via a global interceptor
- **OpenAPI Docs** - Swagger UI at `/api` with typed request/response schemas for all endpoints
- **Secure by Default** - Helmet security headers, Zod env validation at startup, responses serialized through shared Zod schemas
- **Responsive UI** - Tailwind CSS + shadcn/ui, works on desktop and mobile

## Tech Stack

### Frontend

| | |
|---|---|
| [TanStack Start](https://tanstack.com/start) | Full-stack React SSR framework |
| [TanStack Router](https://tanstack.com/router) | Type-safe file-based routing |
| [TanStack Query](https://tanstack.com/query) | Server state, caching, optimistic updates |
| [Clerk](https://clerk.com/) | Authentication and user management |
| [Tailwind CSS v4](https://tailwindcss.com/) | Utility-first styling |
| [shadcn/ui](https://ui.shadcn.com/) | Radix UI component library |

### Backend

| | |
|---|---|
| [NestJS](https://nestjs.com/) | Node.js framework with DI, guards, pipes, interceptors |
| [Drizzle ORM](https://orm.drizzle.team/) | Type-safe SQL query builder |
| [PostgreSQL](https://www.postgresql.org/) | Relational database |
| [@nestjs/terminus](https://docs.nestjs.com/recipes/terminus) | Health checks |
| [@nestjs/swagger](https://docs.nestjs.com/openapi/introduction) | OpenAPI documentation |
| [@nestjs/throttler](https://github.com/nestjs/throttler) | Rate limiting |
| [Helmet](https://helmetjs.github.io/) | HTTP security headers |
| [Zod](https://zod.dev/) | Environment variable validation |

### Infrastructure

| | |
|---|---|
| [Turborepo](https://turbo.build/) | Monorepo build orchestration with caching |
| [GitHub Actions](https://github.com/features/actions) | CI pipeline (lint, typecheck, unit tests, e2e, security audit) |
| [Railway](https://railway.app/) | Backend hosting with automatic deployments |
| [Docker Compose](https://docs.docker.com/compose/) | Local PostgreSQL |

## Project Structure

```
backlogify/
├── apps/
│   ├── backend/          # NestJS API (port 3001)
│   └── frontend/         # TanStack Start SSR app (port 3000)
├── packages/
│   └── types/            # Shared Zod schemas + inferred types (@backlogify/types)
├── .github/workflows/
│   └── ci.yml            # CI pipeline
├── docker-compose.yml
└── turbo.json
```

## Architecture

```
Browser
  → TanStack Start server function       [injects API_KEY + Clerk JWT]
  → Request log                           [attaches X-Request-ID, logs when done]
  → ThrottlerGuard → ApiKeyGuard → ClerkAuthGuard (user-games only)
  → ValidationPipe → Controller → Service
  → Drizzle ORM → PostgreSQL
```

**Auth layers:**
- `ApiKeyGuard` - validates `x-api-key` on every route (server-to-server secret). Routes marked `@Public()` bypass this guard.
- `ClerkAuthGuard` - validates Clerk JWT on user-specific routes, extracts `userId`

## Getting Started

### Prerequisites

- Node.js 24
- Docker and Docker Compose (for local database)

### Environment Variables

**`apps/backend/.env`**
```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/backlogify
RAWG_API_KEY=your_rawg_api_key
API_KEY=your_internal_api_key
CLERK_SECRET_KEY=your_clerk_secret_key
CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_WEBHOOK_SIGNING_SECRET=optional_from_the_clerk_webhook_endpoint
```

**`apps/frontend/.env`**
```env
VITE_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key
API_KEY=your_internal_api_key
BACKEND_URL=http://localhost:3001
```

### Installation

```bash
npm install
docker-compose up -d
npm run db:migrate -w apps/backend
npm run dev
```

Frontend: `http://localhost:3000` | Backend: `http://localhost:3001` | API Docs: `http://localhost:3001/api`

## API Reference

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/health` | Public | Service and database health check |
| `GET` | `/games/search?query=` | API Key | Search games by title |
| `GET` | `/games/:id` | API Key | Get game details |
| `GET` | `/user-games?limit=&offset=` | JWT + API Key | Get user's backlog |
| `POST` | `/user-games` | JWT + API Key | Add game to backlog |
| `PATCH` | `/user-games/:id/status` | JWT + API Key | Update game status |
| `DELETE` | `/user-games/:id` | JWT + API Key | Remove from backlog |

All endpoints are rate-limited to **100 req/min**. Pagination defaults: `limit=50`, `offset=0`, max `limit=100`. Full schema available at `/api` (Swagger UI).

## Testing

```bash
# Unit tests (Vitest, fully mocked)
npm test -w apps/backend

# E2E tests (Vitest + Supertest, real PostgreSQL, mocked Clerk/RAWG)
npm run test:e2e -w apps/backend

# Frontend component tests (Vitest + Testing Library)
npm test -w apps/frontend

# Browser tests (Playwright, real builds and database, fake RAWG; needs Docker)
npx playwright install chromium   # once
npm run test:e2e
```

The browser tests sign in a test user, so `apps/frontend/.env` needs the keys of a Clerk development instance.

The CI pipeline runs all of the above on every push, plus lint, typecheck, and a production dependency audit.

## Scripts

```bash
npm run dev          # Start all apps in parallel (Turbo)
npm run build        # Build all apps
npm run lint         # ESLint across all workspaces
npm run format       # Prettier

# Database (run from repo root or apps/backend)
npm run db:generate -w apps/backend   # Generate migration files
npm run db:migrate -w apps/backend    # Apply migrations
npm run db:studio -w apps/backend     # Drizzle Studio UI
```

## Acknowledgements

- Game data - [RAWG Video Games Database](https://rawg.io/apidocs)
- Auth - [Clerk](https://clerk.com/)
- UI components - [shadcn/ui](https://ui.shadcn.com/)

## License

MIT
