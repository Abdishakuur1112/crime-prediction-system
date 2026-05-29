# Crime Prediction & Reporting System

**AI-based Crime Prediction & Reporting System for the Somali Police Force**

> A complete full-stack solution combining real-time crime reporting, AI-powered hotspot detection, predictive analytics, and instant notifications via SMS/Email.

---

## 🎯 Features

- 🔐 **JWT Authentication** with role-based access (Admin / Officer)
- 📍 **GPS-enabled crime reporting** with automatic location capture
- 🗺️ **Interactive tactical map** with Leaflet + heatmap layers
- 🤖 **AI predictions** (K-Means clustering + Decision Tree classification)
- 📊 **Real-time analytics** dashboard with charts
- 🚨 **Instant alerts** via Socket.io + Twilio SMS + Email notifications
- 🌗 **Light/Dark mode** professional security UI
- 📑 **4 report types**: Immediate, Historical, Prediction, Response

---

## 🏗️ Architecture

```
┌─────────────────┐       ┌──────────────────┐       ┌──────────────────┐
│  React Frontend │◄─────►│  Node.js Backend │◄─────►│  MySQL Database  │
│  (Port 3000)    │       │  (Port 5000)     │       │  (Port 3306)     │
└─────────────────┘       └────────┬─────────┘       └──────────────────┘
                                   │
                                   ▼
                          ┌──────────────────┐
                          │ Python AI Engine │
                          │  (Port 5001)     │
                          │  scikit-learn    │
                          └──────────────────┘
```

---

## 📋 Prerequisites

You need to have these installed on your computer:

| Software | Version | Download |
|----------|---------|----------|
| **Node.js** | 18+ | https://nodejs.org |
| **Python** | 3.9+ | https://www.python.org |
| **MySQL** | 8+ | https://dev.mysql.com/downloads/mysql/ |
| **Git** (optional) | any | https://git-scm.com |

---

## 🚀 Quick Start

See **[INSTALLATION.md](./docs/INSTALLATION.md)** for detailed step-by-step setup instructions.

**TL;DR:**

```bash
# 1. Database
mysql -u root -p < backend/sql/01_schema.sql

# 2. Backend
cd backend && npm install && cp .env.example .env
# Edit .env with your credentials
npm run seed
npm start

# 3. AI Engine
cd ai-engine && pip install -r requirements.txt
cp .env.example .env
python app.py

# 4. Frontend
cd frontend && npm install && cp .env.example .env
npm start
```

---

## 🔑 Test Accounts

After seeding, you can log in with:

| Role | Email | Password |
|------|-------|----------|
| **Admin** | `admin@spf.gov.so` | `Password123!` |
| **Officer** (Hodan) | `bashiir@spf.gov.so` | `Password123!` |
| **Officer** (Hamar Weyne) | `mohamed@spf.gov.so` | `Password123!` |

---

## 📁 Project Structure

```
crime-prediction-system/
├── backend/                  # Node.js + Express API
│   ├── config/              # DB & JWT config
│   ├── controllers/         # Route handlers
│   ├── middleware/          # Auth & error handlers
│   ├── routes/              # API routes
│   ├── services/            # Business logic (notifications, etc.)
│   ├── socket/              # Socket.io setup
│   ├── sql/                 # Database schema & sample data
│   ├── utils/               # Helpers (seed script)
│   ├── .env.example         # Environment template
│   ├── package.json
│   └── server.js            # Entry point
│
├── ai-engine/               # Python + scikit-learn
│   ├── app.py              # Flask service
│   ├── requirements.txt
│   └── .env.example
│
├── frontend/                # React + Material UI
│   ├── public/
│   └── src/
│       ├── components/     # Reusable components
│       ├── context/        # React contexts (Auth, Theme)
│       ├── pages/          # Admin & Officer pages
│       ├── services/       # API & Socket clients
│       ├── styles/         # Theme & global styles
│       ├── App.js
│       └── index.js
│
└── docs/
    └── INSTALLATION.md     # Detailed setup guide
```

---

## 🔧 Configuration

All sensitive values go in `.env` files (copy from `.env.example`):

- **backend/.env** — MySQL credentials, JWT secret, Twilio, Email
- **ai-engine/.env** — MySQL credentials (same as backend)
- **frontend/.env** — API base URL

### Required API Keys (for full functionality)

1. **Twilio** (SMS notifications) — Sign up at https://www.twilio.com
2. **Email SMTP** (e.g. Gmail App Password) — https://myaccount.google.com/apppasswords

> Without these, in-app alerts (Socket.io) still work; only SMS and email are disabled.

---

## 🧠 AI Models

The Python engine runs three machine learning techniques:

1. **K-Means Clustering** — Detects geographic hotspots from crime coordinates
2. **Decision Tree Classifier** — Predicts likely crime type per district + time
3. **Composite Risk Scoring** — Combines frequency, recency, and severity

Trigger retraining: `POST /api/predictions/run` (Admin only) or via the "Retrain AI" button in the AI Predictions page.

---

## 📡 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/me` | Current user |
| GET/POST/PUT/DELETE | `/api/users` | User CRUD (admin) |
| GET/POST | `/api/reports` | Crime reports |
| PUT | `/api/reports/:id/status` | Update status |
| GET | `/api/predictions/risk-levels` | District risk |
| GET | `/api/predictions/hotspots` | Hotspot zones |
| POST | `/api/predictions/run` | Trigger AI retrain |
| GET | `/api/analytics/dashboard` | Dashboard metrics |
| GET | `/api/analytics/immediate` | Immediate report |
| GET | `/api/analytics/historical` | Historical analysis |
| GET | `/api/analytics/prediction` | Prediction report |
| GET | `/api/alerts` | User alerts |

---

## 👥 Contributors

**BIT7 Group 5 — Hormuud University, Mogadishu**

Developed as a Bachelor of Information Technology final-year project.

---

## 📜 License

Educational/academic use. © Somali Police Force — Crime Intelligence Division.
