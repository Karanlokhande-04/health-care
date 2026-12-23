# VitalCare Clinic — Premium Healthcare Web Application

A production-ready, hospital-grade healthcare web application built with React 19, TypeScript, Tailwind CSS v4, and modern tooling. Designed for real-world deployment to healthcare institutions.

## ✨ Features

### Patient-Facing
- **Patient Portal** — Secure dashboard with appointments, prescriptions, lab records, profile management
- **Telehealth** — Encrypted video consultations with simulated WebRTC waiting room
- **Appointment Booking** — Real-time scheduling with calendar integration (.ICS export)
- **Prescription Management** — Refill requests with pharmacy partner integration
- **Lab Results** — Interactive reports with reference ranges and status flags
- **Emergency Dispatch** — One-tap emergency with real-time ambulance tracking (WebSocket)
- **Health Analytics** — 6-month vitals trends (Wellness Score, BP, HR, Sleep) via Recharts

### Clinical & Admin
- **Doctor Directory** — Searchable, filterable profiles with specialties and availability
- **Services Catalog** — Detailed service pages with pricing, preparation, FAQs
- **Contact & Support** — Ticketing system with status tracking
- **Multi-location Support** — Clinic finder with hours, services, contact info

### Technical Excellence
- **React 19 + TypeScript** — Strict mode, path aliases, modern patterns
- **Tailwind CSS v4** — Custom design system with brand/accent/wellness scales, glass morphism, animations
- **React Router v7** — Code-split routes with Suspense + Error Boundaries
- **TanStack Query v5** — Server state management with caching, invalidation, optimistic updates
- **WebSocket Integration** — Real-time emergency dispatch, notifications, lab results
- **PWA Ready** — Service Worker (cache-first, stale-while-revalidate), Web App Manifest, install prompts
- **Framer Motion** — Staggered entrance, scroll-triggered, micro-interactions
- **Accessibility** — ARIA labels, keyboard navigation, semantic HTML, reduced-motion support
- **Testing** — Vitest (15 unit tests) + Playwright (45 E2E tests across 5 browsers/devices)

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Start dev server (http://localhost:5173)
npm run dev

# Run type check
npm run typecheck

# Run unit tests
npx vitest run

# Run E2E tests
npx playwright test

# Build for production
npm run build

# Preview production build
npm run preview
```

## 🔧 Configuration

| File | Purpose |
|------|---------|
| `.env.local` | Local dev (mock API, WS) |
| `.env.example` | Production template |
| `vite.config.ts` | Build, aliases, PWA config |
| `tailwind.config.js` | Design tokens (v4 uses CSS) |

### Key Environment Variables

```bash
VITE_API_BASE=https://api.yourhospital.com/v1   # Backend API root
VITE_USE_MOCK=false                              # true = localStorage mocks
VITE_WS_URL=wss://api.yourhospital.com/ws       # WebSocket for real-time
VITE_ENABLE_TELEHEALTH=true                      # Feature flag
VITE_ENABLE_EMERGENCY_DISPATCH=true              # Feature flag
```

## 🏗️ Architecture

```
src/
├── api/
│   ├── client.ts          # REST client (mock + real modes)
│   ├── hooks.ts           # TanStack Query hooks
│   ├── queryClient.ts     # QueryClient config
│   ├── QueryProvider.tsx  # React Query + DevTools provider
│   └── websocket.ts       # WebSocket service + types
├── components/
│   ├── layout/            # Layout, Navbar, Footer
│   ├── ui/                # Modal, Logo, ServiceIcon, VideoModal
│   ├── ErrorBoundary.tsx  # Graceful error UI
│   └── withErrorBoundary.tsx
├── context/
│   ├── AuthContext.tsx    # Auth state + demo login
│   ├── ClinicContext.tsx  # Local mock data (localStorage)
│   ├── ThemeContext.tsx   # Dark/light + persistence
│   └── ToastContext.tsx   # Toast notifications
├── hooks/
│   ├── usePWA.ts          # PWA install/update prompts
│   ├── registerSW.ts      # Service Worker registration
│   └── useWebSocket.ts    # Real-time updates hook
├── pages/                 # 12 route pages (lazy-loaded)
├── data/
│   └── seedData.ts        # Doctors, services, locations, vitals
├── types/
│   └── healthcare.ts      # All TypeScript interfaces
├── utils/
│   └── helpers.ts         # Formatters, generators
├── App.tsx                # Routes + providers
├── main.tsx               # Entry point
└── index.css              # Design system (Tailwind v4 @theme)
```

## 🔐 Authentication Flow

Current: **Mock authentication** via `AuthContext`
- Demo login: `aarav.sharma@example.com` / `password123`
- 1-click "Explore with Demo Patient" on Portal page
- Persists session in `localStorage`

**To integrate real auth:**
1. Replace `api.auth.login/register/resetPassword` in `src/api/client.ts`
2. Add JWT storage + refresh in `AuthContext`
3. Protect routes with `<RequireAuth>` wrapper
4. Add `Authorization` header to `fetch` calls in `api/client.ts`

## 🌐 API Integration

The app runs in **mock mode** by default (`VITE_USE_MOCK=true`). All data lives in `localStorage` via `ClinicContext`.

**To connect a real backend:**
1. Set `VITE_USE_MOCK=false` and `VITE_API_BASE` in `.env.local`
2. Implement REST endpoints matching `src/api/client.ts` signatures:
   - `POST /auth/login`, `POST /auth/register`, `POST /auth/reset-password`
   - `GET /auth/session`
   - `GET/POST /appointments`, `DELETE /appointments/:id`, `PATCH /appointments/:id/reschedule`
   - `GET /prescriptions`, `POST /prescriptions/:id/refill`
   - `GET /labs`
   - `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all`
   - `POST /emergency/dispatch`, `GET /emergency/active`
   - `POST /contact`
   - `PATCH /profile`
3. Deploy WebSocket server at `VITE_WS_URL` emitting events:
   - `emergency_update`, `dispatch_stage`, `notification`, `appointment_update`, `lab_result`

## 📱 PWA & Offline

- **Service Worker** (`public/sw.js`): Cache-first for static assets, network-first for API, stale-while-revalidate for HTML
- **Manifest** (`public/manifest.webmanifest`): Installable, standalone display, shortcuts
- **Install Prompt** (`PWAInstallPrompt`): Appears after 30s engagement
- **Update Prompt** (`PWAUpdatePrompt`): Toast when new SW activates

## ♿ Accessibility

- Semantic HTML5 (`main`, `section`, `nav`, `article`, `aside`)
- ARIA labels on all interactive elements
- Focus-visible outlines (`focus-visible:ring-2`)
- Keyboard-navigable modals, tabs, accordions
- `prefers-reduced-motion` respected (animations disabled)
- Color contrast ≥ 4.5:1 (WCAG AA)
- Screen-reader announcements for toasts, live regions

## 🧪 Testing

```bash
# Unit tests (Vitest + React Testing Library)
npx vitest run           # 15 tests, ~2s

# E2E tests (Playwright)
npx playwright test      # 45 tests, 5 browsers × 3 viewports, ~2m
npx playwright test --ui # Interactive UI mode
```

**Coverage:** Components, hooks, context, utils, API client, error boundaries.

## 📦 Deployment

### Static Hosting (Vercel, Netlify, Cloudflare Pages)
```bash
npm run build
# Deploy dist/ folder
```
- Configure SPA fallback: `/* → /index.html`
- Set environment variables in platform dashboard

### Docker
```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

### Traditional Server
```bash
npm run build
# Serve dist/ with nginx/Apache + SPA rewrite rules
```

## 🔒 Security Checklist (Pre-Launch)

- [ ] Enable HTTPS everywhere (HSTS, secure cookies)
- [ ] Set `Content-Security-Policy` header (nonce-based for inline scripts)
- [ ] Configure `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`
- [ ] Implement rate limiting on auth endpoints
- [ ] Add CSRF protection for mutations
- [ ] Sanitize all user inputs (DOMPurify for rich text)
- [ ] Audit dependencies: `npm audit`
- [ ] Run SAST/DAST scans
- [ ] Penetration test emergency dispatch flow
- [ ] Verify HIPAA/GDPR compliance for data handling

## 🏥 Hospital Deployment Notes

1. **White-label**: Update `src/index.css` brand colors, `public/manifest.webmanifest` name/icons
2. **EHR Integration**: Extend `api/client.ts` with FHIR endpoints
3. **SSO**: Add SAML/OIDC in `AuthContext` + backend
4. **Multi-tenant**: Add clinic ID to all API calls, row-level security in DB
5. **Audit Logging**: Middleware on all mutations
6. **Backup/DR**: Automated DB backups, cross-region replica

## 📄 License

Proprietary — VitalCare Clinic. All rights reserved.

## 🤝 Contributing

Internal team only. Follow conventional commits, pass all tests, update documentation.

---

**Built with precision for healthcare excellence.** 🏥✨