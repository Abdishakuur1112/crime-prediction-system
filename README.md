# 🚔 AI Crime Prediction & Reporting System

**Nidaam casri ah oo AI ku saleysan oo Ciidanka Booliska Soomaaliyeed (SPF) loogu talagalay — diiwaangelinta dembiyada, saadaalinta goobaha khatarta ah, iyo maaraynta kiisaska.**

> Mashruuc full-stack ah oo isku dhafaya diiwaangelin dembi oo waqtigaaga dhabta ah, ogaanshaha hotspot AI, maaraynta socodka kiisaska (officer → commander → review), iyo portal madaniyiin oo SMS OTP leh.

**Hormuud University · BIT7 · Group 5** — Academic Final Project

---

## 🎯 Astaamaha Muhiimka ah (Features)

### 👥 Nidaamka Doorarka (Multi-Role System)
| Door | Awoodaha |
|------|----------|
| **Super Admin** | Maamulka guud, abuurista users, civilian management, activity logs, system overview |
| **Admin** | Maaraynta reports, personnel, civilians, officer/commander performance |
| **Commander** | Baaritaanka kiisaska, ku darista cadeymaha, dhameystirka kiisaska |
| **Officer** | Diiwaangelinta, dispatch-ka commander, review-ga kama dambaysta ah (resolve/transfer/request evidence) |
| **Civilian** | Portal gaar ah — diiwaangelin, soo gudbin warbixin, raadraac, feedback |

### 🔐 Sugnaan & Audit
- JWT authentication (staff + civilian gaar ah)
- Role-based access control (RBAC) — 403 guards
- **Activity Logs** dhammaystiran (audit trail) — dhammaan ficillada (login, dispatch, resolve, suspend, iwm)
- **Auto Service ID** — SUPER-### / ADMIN-### / CMD-### / SPF-####
- Suspend/unsuspend + reset password (civilian management)

### 📍 Diiwaangelin & Khariidad
- Soo gudbinta warbixinta GPS-ka leh (qaybo dadweyne + civilian portal)
- Khariidad tactical ah (Leaflet + heatmap)
- Ku-meel-gaadhka sawirada (evidence upload — multi-file)

### 🤖 AI & Saadaal
- K-Means clustering (hotspot detection)
- Decision Tree classification
- AI severity scoring (500+ ereyo Soomaali ah) — CRITICAL→P1, HIGH→P2, MEDIUM→P3, LOW→P4

### 🔄 Socodka Kiiska (Case Lifecycle)
```
Civilian soo gudbiyo
   → Officer accept + dispatch  →  "Loo diray Commander"
   → Commander acknowledge       →  "Baaritaan socda"
   → Commander dhameeyo → Officer review:
        • Resolve            →  "La xalliyay"
        • Transfer           →  "La wareejiyay"
        • Request evidence   →  dib ugu noqo commander
```

### 📊 Performance & Reports
- **Officer Performance** — audit trail kiis kasta + waqtiga ay qaadatay (duration) + PDF export
- **Commander Performance** — metrics + resolution time
- PDF export professional (logo, district header, page numbers)
- Civilian report timeline (milestone tracking)

### 🌗 Tooska kale
- Light/Dark mode (staff + civilian portal)
- Real-time alerts (Socket.io + Twilio SMS + Email)
- General chat (admins, officers, super admin — role badges)
- Feedback system (5-star, civilian)

---

## 🏗️ Qaab-dhismeedka (Architecture)

```
┌─────────────────┐       ┌──────────────────┐       ┌──────────────────┐
│  React Frontend │◄─────►│  Node.js Backend │◄─────►│  MySQL Database  │
│  (Port 3000)    │       │  (Port 5000)     │       │  (Port 3306)     │
│  MUI · Leaflet  │       │  Express · JWT   │       │  phpMyAdmin      │
└─────────────────┘       └────────┬─────────┘       └──────────────────┘
                                   │
                                   ▼
                          ┌──────────────────┐
                          │ Python AI Engine │
                          │  (Port 5001)     │
                          │  Flask · sklearn │
                          └──────────────────┘
```

---

## 🛠️ Tignoolajiyada (Tech Stack)

**Backend:** Node.js · Express · MySQL (mysql2) · JWT · Socket.io · Multer · PDFKit · Twilio · Nodemailer · bcrypt
**Frontend:** React 18 · Material-UI (MUI) · React Router · Leaflet · Recharts · Socket.io-client · Axios
**AI Engine:** Python · Flask · scikit-learn · NumPy · Pandas
**Database:** MySQL (phpMyAdmin)

---

## 📋 Shuruudaha (Prerequisites)

- Node.js (v16+)
- Python (3.9+)
- MySQL / XAMPP (phpMyAdmin)
- npm

---

## 🚀 Ku-rakibida (Installation)

### 1️⃣ Database
```bash
# phpMyAdmin → abuur database 'crime_prediction_db'
# Import: backend/sql/01_schema.sql
# Kadib migration-yada (kala dambeeya): 04_v17a, 05_v17b, ... MIGRATION-v62 → v73
```

### 2️⃣ Backend
```bash
cd backend
npm install
# Abuur .env (hoos eeg)
npm start          # Port 5000 (NOTE: npm start, NOT nodemon)
```

### 3️⃣ Frontend
```bash
cd frontend
npm install
npm start          # Port 3000 (auto hot-reload)
```

### 4️⃣ AI Engine
```bash
cd ai-engine
pip install -r requirements.txt
python app.py      # Port 5001
```

---

## 🔑 Environment Variables (`backend/.env`)

```env
# Database (code defaults exist if omitted)
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=crime_prediction_db

# JWT
JWT_SECRET=spf_secret_key

# Twilio (optional — falls back to console demo mode)
TWILIO_SID=your_sid
TWILIO_TOKEN=your_token
TWILIO_FROM=+1234567890
```

---

## 📁 Qaab-dhismeedka Faylasha (Project Structure)

```
crime-prediction-system/
├── backend/
│   ├── controllers/     # auth, civilian, commander, superAdmin, pdf, ...
│   ├── routes/          # API endpoints
│   ├── middleware/      # auth, roleGuard, activityLogger, uploads
│   ├── services/        # smsService, pdfService, analysisService
│   ├── socket/          # Socket.io real-time
│   ├── sql/             # schema + migrations
│   ├── assets/          # spf_logo.png
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── pages/        # admin, officer, superadmin, public (civilian)
│   │   ├── components/   # layout, civilian
│   │   ├── context/      # AuthContext, ThemeContext
│   │   └── services/     # api.js, civilianAuthApi.js, socket.js
│   └── public/
├── ai-engine/
│   ├── app.py           # Flask + scikit-learn
│   └── requirements.txt
└── docs/
```

---

## 🗄️ Database Tables (Muhiimka ah)

| Table | Ujeeddo |
|-------|---------|
| `users` | Staff (super_admin, admin, commander, officer) |
| `civilian_users` | Civilian accounts (self-registered, SMS OTP) |
| `crime_reports` | Official reports (lifecycle: open→dispatched→in_progress→resolved/closed) |
| `civilian_reports` | Civilian submissions (linked to crime_reports) |
| `commander_assignments` | Officer↔commander dispatch tracking |
| `case_history` | Audit trail (kiis kasta — tallaabo + waqti) |
| `activity_logs` | System-wide audit (dhammaan ficillada) |
| `alerts` | Notifications (Socket.io) |
| `civilian_messages` | Police↔civilian communication |
| `chat_messages` | Staff general channel |

---

## 🔄 API Endpoints (Tusaalooyin)

```
POST   /api/auth/login                          # Staff login
POST   /api/public/civilian/register            # Civilian register (OTP)
POST   /api/public/civilian/verify-otp          # OTP verification
GET    /api/super-admin/next-service-id?role=X  # Auto service ID
GET    /api/civilian-management                  # Super admin: civilian accounts
GET    /api/commander/officer-performance        # Officer performance + audit
GET    /api/commander/officer-performance/pdf    # PDF export
POST   /api/commander/cases/:id/officer-close    # Resolve/transfer
POST   /api/commander/cases/:id/request-evidence # Request more evidence
GET    /api/activity-logs                         # Audit trail (super admin)
```

---

## 🧪 Doorarka Tijaabada (Test Roles)

| Door | Login | Service ID |
|------|-------|-----------|
| Super Admin | email/service ID | SUPER-001 |
| Admin | email/service ID | ADMIN-### |
| Commander | email/service ID | CMD-### |
| Officer | email/service ID | SPF-#### |
| Civilian | phone + OTP | — |

---

## 👨‍💻 Koox-hawleedka (Team)

**Hormuud University — Bachelor of Information Technology (BIT7) · Group 5**

Mashruucan waa qayb ka mid ah shahaadada koowaad (Final Year Project) ee Ciidanka Booliska Soomaaliyeed.

---

## 📜 License

Academic project — Hormuud University BIT7 Group 5. Loogu talagalay waxbarasho.

---

<div align="center">

**🚔 Kahortag iyo U adeegid · Protect & Serve 🚔**

*Somali Police Force · Crime Intelligence Platform*

</div>