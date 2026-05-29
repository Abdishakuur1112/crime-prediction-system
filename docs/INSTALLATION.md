# Installation Guide — Crime Prediction System

This guide walks you through setting up the entire system on your local machine (Windows / macOS / Linux).

**Total setup time: ~20-30 minutes**

---

## 📋 Step 1 — Install Prerequisites

Make sure you have these installed:

### 1.1 Node.js (v18 or higher)
- Download: https://nodejs.org/en/download/
- Verify: `node --version` should print `v18.x.x` or higher

### 1.2 Python (3.9 or higher)
- Download: https://www.python.org/downloads/
- ⚠️ **Windows users**: check "Add Python to PATH" during installation
- Verify: `python --version` (or `python3 --version` on macOS/Linux)

### 1.3 MySQL Server (8.0 or higher)
- Download: https://dev.mysql.com/downloads/mysql/
- During install, remember your **root password**
- Verify: `mysql --version`

### 1.4 A code editor (optional but recommended)
- VS Code: https://code.visualstudio.com/

---

## 📦 Step 2 — Extract the project

Extract the `crime-prediction-system.zip` to a folder you choose, e.g.:
- Windows: `C:\Projects\crime-prediction-system\`
- macOS/Linux: `~/Projects/crime-prediction-system/`

Open a terminal in that folder.

---

## 🗄️ Step 3 — Set up the Database

### 3.1 Open MySQL command line
```bash
mysql -u root -p
```
Enter your MySQL root password.

### 3.2 Test connection
```sql
SHOW DATABASES;
EXIT;
```

The schema and sample data will be loaded automatically by the seed script in Step 4. You don't need to create the database manually.

---

## ⚙️ Step 4 — Set up the Backend

### 4.1 Open a terminal in the `backend/` folder
```bash
cd backend
```

### 4.2 Install dependencies
```bash
npm install
```
This will take 1-2 minutes.

### 4.3 Configure environment variables
```bash
# Windows:
copy .env.example .env

# macOS/Linux:
cp .env.example .env
```

Now open `.env` in a text editor and update these values:

```ini
# Required — your MySQL credentials
DB_PASSWORD=your_actual_mysql_root_password

# Required — change to a long random string
JWT_SECRET=put_a_long_random_64_character_string_here_for_security

# Optional — Twilio for SMS (sign up at twilio.com)
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_PHONE_NUMBER=+1234567890

# Optional — Gmail for email alerts (use App Password)
EMAIL_USER=your_email@gmail.com
EMAIL_PASSWORD=your_gmail_app_password
```

> 💡 **Without Twilio/Email credentials, the system still works** — only SMS and email are disabled. In-app real-time alerts via Socket.io still function.

### 4.4 Seed the database (creates schema + sample data)
```bash
npm run seed
```

You should see:
```
🌱 Starting database seed...
📋 Running schema (01_schema.sql)...
   ✅ Schema created
📊 Running sample data (02_sample_data.sql)...
   ✅ Sample data inserted
🔐 Hashing user passwords...
   ✅ 15 passwords hashed
═══════════════════════════════════════════════
✅ Database seeded successfully!
═══════════════════════════════════════════════
```

### 4.5 Start the backend server
```bash
npm start
```

You should see:
```
✅ MySQL database connected successfully
✅ Socket.io initialized
🚀 Crime Prediction System API
🌐 Server: http://localhost:5000
```

**Leave this terminal open.** The backend is now running.

---

## 🤖 Step 5 — Set up the AI Engine

### 5.1 Open a NEW terminal in the `ai-engine/` folder
```bash
cd ai-engine
```

### 5.2 Create a Python virtual environment (recommended)
```bash
# Windows:
python -m venv venv
venv\Scripts\activate

# macOS/Linux:
python3 -m venv venv
source venv/bin/activate
```

### 5.3 Install Python dependencies
```bash
pip install -r requirements.txt
```
This will take 2-3 minutes (downloads scikit-learn, numpy, pandas, etc.)

### 5.4 Configure environment
```bash
# Windows:
copy .env.example .env

# macOS/Linux:
cp .env.example .env
```

Edit `.env` and set the **same DB password** as in the backend:
```ini
DB_PASSWORD=your_mysql_root_password
```

### 5.5 Start the AI engine
```bash
# Windows:
python app.py

# macOS/Linux:
python3 app.py
```

You should see:
```
═══════════════════════════════════════════════════
🤖 Crime Prediction AI Engine
📦 Model: v1.0-kmeans-dtree
🌐 Listening on http://localhost:5001
═══════════════════════════════════════════════════
```

**Leave this terminal open too.**

---

## 🎨 Step 6 — Set up the Frontend

### 6.1 Open a THIRD terminal in the `frontend/` folder
```bash
cd frontend
```

### 6.2 Install dependencies
```bash
npm install
```
This will take 2-5 minutes.

### 6.3 Configure environment
```bash
# Windows:
copy .env.example .env

# macOS/Linux:
cp .env.example .env
```

The defaults usually work without editing.

### 6.4 Start the React app
```bash
npm start
```

After 30-60 seconds, your browser should automatically open `http://localhost:3000` showing the **Login page**.

---

## 🔑 Step 7 — Log In and Test

### 7.1 Use the test credentials

**Admin account** (full access):
- Email: `admin@spf.gov.so`
- Password: `Password123!`

**Officer account** (Hodan district):
- Email: `bashiir@spf.gov.so`
- Password: `Password123!`

### 7.2 Try the features

1. **As Admin** — explore:
   - Command Center (dashboard)
   - Reports (Immediate / Historical / Prediction tabs)
   - Tactical Map (heatmap, hotspots)
   - AI Predictions → click "Retrain AI models"
   - Personnel (add/edit officers)

2. **As Officer** — log out and log in as `bashiir@spf.gov.so`:
   - File a new report (try the GPS button!)
   - View your district's reports
   - Check the district map

3. **Real-time alerts** — log in as admin in one browser, officer in another. When the officer submits a P1 report, the admin gets an instant notification.

---

## 🔧 Troubleshooting

### Backend won't start: "ECONNREFUSED" or "Access denied"
- Check MySQL is running: `mysql -u root -p`
- Verify `DB_PASSWORD` in `backend/.env` matches your MySQL root password

### Frontend can't reach backend: "Network Error"
- Make sure backend is running on port 5000
- Check `frontend/.env` has `REACT_APP_API_URL=http://localhost:5000`

### AI engine errors: "Cannot connect to MySQL"
- Ensure `ai-engine/.env` has the correct `DB_PASSWORD`
- The AI engine uses the same database as the backend

### "Retrain AI" button fails
- Make sure the Python AI engine is running on port 5001
- Check the terminal where you ran `python app.py` for errors

### Port already in use
```bash
# Windows — find which app uses port 5000:
netstat -ano | findstr :5000

# macOS/Linux:
lsof -i :5000
```

### Frontend shows "Cannot find module"
- Delete `frontend/node_modules` and `frontend/package-lock.json`
- Run `npm install` again

---

## 🎯 Production Deployment (optional)

For production, additional steps are required:
1. Build the frontend: `cd frontend && npm run build`
2. Serve the `build/` folder via nginx or the backend
3. Use a process manager: `pm2 start backend/server.js`
4. Set `NODE_ENV=production` in `.env`
5. Use HTTPS with valid SSL certificates
6. Run AI engine via gunicorn: `gunicorn -w 2 app:app`
7. Change `JWT_SECRET` to a strong production value
8. Lock down MySQL with non-root user + limited privileges

---

## ✅ You're done!

If everything is running:
- 🟢 Backend on `http://localhost:5000`
- 🟢 AI Engine on `http://localhost:5001`
- 🟢 Frontend on `http://localhost:3000`

Login at `http://localhost:3000` and start using the system!

---

## 🆘 Need help?

Check the `backend/server.js` console, the `ai-engine/app.py` console, and the browser DevTools (F12 → Console) for error messages.

Common fixes:
- Stop & restart the relevant service
- Re-run `npm install` if you see "missing module" errors
- Re-run `npm run seed` if database is empty

---

**Built for BIT7 Group 5 — Hormuud University 🇸🇴**
