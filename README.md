# VitalDiary

VitalDiary is a full-stack personal health tracking platform that enables users to securely record, monitor, and analyze key health metrics over time. It combines health logging, analytics, reporting, and historical record management within a modern web application.

## Features

### Secure User Accounts
- User registration and login with **bcrypt** password hashing and **JWT** authentication
- **Email OTP Verification** on standard login (6-digit code, 10-minute expiry, 5-attempt limit, 60-second resend cooldown)
- **Google OAuth 2.0** sign-in and sign-up via Google Identity Services (`google-auth-library` verification)
- Transactional OTP email delivery via **Brevo** / **Resend** HTTPS APIs or **Nodemailer** SMTP

### Subscriptions & Payments
- **Razorpay AutoPay Subscriptions** (6-year recurring mandates: 72 monthly or 6 yearly cycles)
- **PayU Hosted Checkout** integration with SHA-512 request/reverse hash verification
- Full Razorpay webhook lifecycle (`payment.captured`, `order.paid`, `payment.failed`, `refund.created`, `refund.processed`, `subscription.charged`, `subscription.cancelled`, `subscription.halted`)
- Business & policy disclosures (`Pricing`, `Terms of Service`, `Privacy Policy`, `Refund Policy`, `Contact Us`)

### Vital Signs Tracking
- Systolic & diastolic blood pressure
- Heart rate
- Blood oxygen saturation (SpO₂)

### Blood Glucose Monitoring
- Fasting, pre-meal, and post-meal readings

### Weight Tracking
- Log measurements and monitor long-term trends

### User Profile Management
- Demographics (age, gender, height)
- Blood group, allergies, emergency contacts

### Medication Tracking & Reminders
- Active medication list with Morning / Afternoon / Night / SOS schedules
- Custom dosing instructions
- Automated reminders via background `node-cron` jobs

### Admin Dashboard
- Platform-wide user management, vital/report inspection, and audit log monitoring
- **Subscriptions & Payments Management**: Filterable subscription status view with manual **Grant** (custom duration) and **Revoke** controls
- Restricted to accounts with `role = 'admin'`

### Medical Reports
- Blood test, urine test, and custom reports
- AES-256-GCM encrypted report data at rest

### Analytics & Visualization
- Interactive charts with dynamic clinical reference bands (normal physiological ranges)
- Intelligent fuzzy-matching for unstructured medical report parameters
- Calendar-based record navigation and dashboard summaries

### Security & Compliance (HIPAA/GDPR Principles)
- **RBAC** via JWTs with roles: `patient`, `admin`
- **Encryption at Rest**: AES-256-GCM on sensitive fields (allergies, emergency contacts, report data)
- **Audit Logging**: All write operations logged to a dedicated `audit_log` table
- **Rate Limiting**: Brute-force protection on `/api/auth`; cost protection on `/api/ai`
- **Input Validation**: Strict physiological bounds via Zod schemas

### AI Health Assistant
- **RAG-Powered Chat**: Local `@xenova/transformers` embeddings + `sqlite-vec` retrieves semantically similar logs, injected into Groq (Llama 3.3) context
- **Trend Detection**: Real-time identification of hypertension stages, tachycardia, bradycardia
- **Automated Weekly Summaries**: `node-cron` generates AI-written weekly health summaries

### Reporting, Export & Import
- CSV bulk import from wearable devices
- XLSX spreadsheet export
- PDF health report generation
- Full JSON backup and restore (logs, medications, profile)

---

## Technology Stack

### Frontend
| Library | Purpose |
|---|---|
| React 19 + TypeScript | UI framework |
| Vite | Build tool & dev server |
| Chart.js + react-chartjs-2 | Health charts |
| Lucide React | Icons |
| jsPDF | PDF export |
| xlsx-js-style | XLSX export |

### Backend
| Library | Purpose |
|---|---|
| Node.js ≥ 20.19.0 | Runtime |
| Express.js | REST API |
| better-sqlite3 | SQLite / vector store |
| pg | PostgreSQL |
| @upstash/redis | Caching layer |
| jsonwebtoken + bcryptjs | Auth |
| zod | Schema validation |
| express-rate-limit | Rate limiting |
| node-cron | Background jobs |
| multer + csv-parse | File upload & CSV import |
| @xenova/transformers | Local embeddings |
| sqlite-vec | Vector similarity search |

### Infrastructure
| Tool | Purpose |
|---|---|
| Docker + docker-compose | Containerization |
| GitHub Actions | CI |
| Jest + Supertest | API testing |

---

## Architecture

```
Client (React/Vite)
        │  REST API (JSON)
        ▼
Express Server (Node.js)
  ├── Rate Limiter
  ├── JWT Auth Middleware
  └── Zod Validation
        │
        ├── GET  → Upstash Redis (cache) → PostgreSQL/SQLite
        ├── POST/PUT/DELETE → PostgreSQL/SQLite + invalidate cache
        │                         └── @xenova/transformers → sqlite-vec
        └── /api/ai  → embed prompt → sqlite-vec top-K → Groq (Llama 3.3)
```

See [docs/architecture.md](docs/architecture.md) for the full Mermaid flow diagram.

---

## Role-Based Dashboard Routing

```
Auth / Role
    │
    ├── admin   → AdminDashboard
    └── patient → PatientDashboard → PatientHealthView
```

**`App.tsx` routing logic:**
```tsx
if (user?.role === 'admin') return <AdminDashboard />;
return <PatientDashboard />;
```

---

## Project Structure

```
vitaldiary/
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── AdminDashboard.tsx
│   │   │   ├── AiAssistant.tsx
│   │   │   ├── Analytics.tsx
│   │   │   ├── CalendarView.tsx
│   │   │   ├── GoogleSignInButton.tsx
│   │   │   ├── GoogleSignInButton.tsx
│   │   │   ├── LogModal.tsx
│   │   │   ├── Login.tsx
│   │   │   ├── Medications.tsx
│   │   │   ├── PatientDashboard.tsx
│   │   │   ├── PatientHealthView.tsx
│   │   │   ├── PolicyModal.tsx
│   │   │   ├── Profile.tsx
│   │   │   ├── Register.tsx
│   │   │   ├── Settings.tsx
│   │   │   ├── Toast.tsx
│   │   │   └── UpgradeModal.tsx
│   │   ├── utils/
│   │   │   ├── api.ts
│   │   │   ├── evaluators.ts
│   │   │   └── reportUtils.ts
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── index.html
│   └── vite.config.ts
│
├── middleware/
│   ├── auth.js          # JWT verification
│   ├── authorize.js     # RBAC enforcement
│   ├── auditLog.js      # Write-op audit logging
│   ├── rateLimiter.js   # Route-level rate limits
│   └── validate.js      # Zod request validation
│
├── routes/
│   ├── admin.js
│   ├── ai.js
│   ├── auth.js
│   ├── glucose.js
│   ├── medications.js
│   ├── profile.js
│   ├── reports.js
│   ├── subscription.js
│   ├── vitals.js
│   └── weight.js
│
├── schemas/
│   ├── auth.schema.js
│   └── vitals.schema.js
│
├── services/
│   ├── cache.js          # Upstash Redis helpers
│   ├── email.js          # OTP email delivery (Brevo, Resend, SMTP)
│   ├── embedding.js      # Local transformer embeddings
│   ├── encryption.js     # AES-256-GCM encrypt/decrypt
│   ├── reminders.js      # Medication reminder cron jobs
│   ├── vectorStore.js    # sqlite-vec RAG pipeline
│   └── weeklySummary.js  # AI weekly summary cron job
│
├── tests/
│   ├── routes/
│   │   ├── auth.test.js
│   │   └── vitals.test.js
│   ├── latency.js         # Redis benchmark script
│   └── setup.js
│
├── docs/
│   ├── architecture.md
│   ├── ai_evaluation.md
│   ├── performance_benchmarks.md
│   ├── security-design.md
│   └── user-testing.md
│
├── database.js
├── server.js
├── Dockerfile
├── docker-compose.yml
├── jest.config.js
├── package.json
└── .env.example
```

---

## Database Schema

| Table | Key Columns |
|---|---|
| `users` | id, email, password, **role**, **tier**, subscription_status, subscription_plan, subscription_id, subscription_current_period_end, google_id, auth_provider, created_at |
| `auth_otps` | id, user_id, email, otp_hash, expires_at, attempts, used, created_at |
| `vitals` | id, user_id, timestamp, systolic, diastolic, hr, spo2, notes |
| `glucose` | id, user_id, timestamp, value, context, notes |
| `weight` | id, user_id, timestamp, value, notes |
| `reports` | id, user_id, timestamp, report_type, title, **data (encrypted)**, notes |
| `profiles` | user_id, name, age, gender, blood_group, height, **allergies (enc.)**, **emergency_contact (enc.)**, updated_at |
| `medications` | id, user_id, name, time_of_day, instructions, created_at, updated_at |
| `audit_log` | id, user_id, route, action, ip, timestamp |

---

## Requirements

- Node.js ≥ 20.19.0
- npm

---

## Installation

```bash
git clone <repository-url>
cd vitaldiary
npm install        # also installs client deps via postinstall
cp .env.example .env   # fill in your values
```

---

## Environment Variables

```env
PORT=8080
JWT_SECRET=your-secret-key-change-in-production
ENCRYPTION_KEY=your-32-char-hex-key-change-in-production

# PostgreSQL (omit to use SQLite locally)
DATABASE_URL=
DATABASE_PRIVATE_URL=

# Upstash Redis caching (optional)
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=

# Groq AI assistant
GROQ_API_KEY=your_groq_api_key

# Google OAuth 2.0 (Web Client ID)
GOOGLE_CLIENT_ID=

# OTP Email Delivery (HTTPS API for Railway Hobby/Free, or SMTP for Pro/local)
BREVO_API_KEY=
RESEND_API_KEY=
SMTP_FROM=noreply@vitaldiary.app
# Optional SMTP (local dev / Railway Pro):
# SMTP_HOST=
# SMTP_PORT=587
# SMTP_USER=
# SMTP_PASS=

# Payments (Razorpay & PayU)
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
PAYU_MERCHANT_KEY=
PAYU_MERCHANT_SALT=
PAYU_MODE=production
PUBLIC_APP_URL=https://vitaldiary.app
```

---

## Development

```bash
npm run dev      # frontend + backend concurrently
npm run server   # backend only (nodemon)
npm run client   # frontend only (vite)
```

## Production

```bash
npm run build    # build React client
npm start        # serve from Express
```

## Docker

```bash
docker-compose up -d --build
# Available at http://localhost:8080
```

## Testing

```bash
npm test
```

---

## API Reference

| Route | Description |
|---|---|
| `POST /api/auth/register` | Register new account |
| `POST /api/auth/login` | Direct login, receive JWT |
| `POST /api/auth/login-otp/request` | Validate credentials & send 6-digit login OTP (60s cooldown) |
| `POST /api/auth/login-otp/verify` | Verify 6-digit OTP & receive JWT |
| `GET /api/auth/google-config` | Check Google OAuth availability & Client ID |
| `POST /api/auth/google` | Verify Google ID token & sign in / sign up |
| `GET/POST/PUT/DELETE /api/vitals` | Vital signs CRUD |
| `GET /api/vitals/trends` | Trend analysis + health alerts |
| `GET/POST/PUT/DELETE /api/glucose` | Blood glucose CRUD |
| `GET/POST/PUT/DELETE /api/weight` | Weight CRUD |
| `GET/POST/PUT/DELETE /api/medications` | Medication CRUD |
| `GET/POST/PUT/DELETE /api/reports` | Medical reports CRUD |
| `GET/PUT /api/profile` | Profile management |
| `POST /api/ai/chat` | RAG-powered AI assistant |
| `GET /api/subscription/status` | Get current user's subscription tier & plans |
| `POST /api/subscription/create-order` | Create Razorpay recurring subscription mandate |
| `POST /api/subscription/verify-payment` | Verify Razorpay payment/subscription signature |
| `POST /api/subscription/webhook` | Handle Razorpay payment, refund & AutoPay webhooks |
| `POST /api/subscription/payu/create-payment` | Initiate PayU hosted checkout with SHA-512 hash |
| `POST /api/subscription/payu/return` | Handle PayU checkout return redirect |
| `GET /api/admin/users` | Admin: list all users |
| `GET /api/admin/subscriptions` | Admin: list non-admin users & subscription states |
| `POST /api/admin/subscriptions/:userId/grant` | Admin: grant Premium access for N days |
| `POST /api/admin/subscriptions/:userId/revoke` | Admin: revoke Premium access |
| `GET /api/db-status` | Database readiness check |

---

## Evaluation & Benchmarks

| Document | Contents |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Full system flow diagram |
| [docs/ai_evaluation.md](docs/ai_evaluation.md) | 18-point RAG Q&A evaluation matrix |
| [docs/performance_benchmarks.md](docs/performance_benchmarks.md) | Redis caching latency results (~73% p95 improvement) |
| [docs/security-design.md](docs/security-design.md) | HIPAA/GDPR control rationale |

---

## License

MIT

---

## Disclaimer

VitalDiary is intended for personal health tracking and informational purposes only. It is not a substitute for professional medical advice, diagnosis, or treatment.