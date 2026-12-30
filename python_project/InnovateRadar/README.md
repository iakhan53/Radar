# InnovateRadar AI

Multi-industry innovation discovery, transparent ranking, responsive HTML newsletter generation, and Gmail SMTP automation built with **100% free & open-source tools**: Python 3.12, CrewAI, Ollama, Streamlit, feedparser, BeautifulSoup4, SQLite, and APScheduler.

## 1. Windows Setup & Installation

```powershell
# 1. Create and activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Install Python dependencies
pip install -r requirements.txt

# 3. Copy environment template
copy .env.example .env
```

## 2. Install & Run Ollama (Free Local LLM)

1. Download Ollama for Windows from https://ollama.com/download
2. Pull the lightweight recommended model:
```powershell
ollama pull llama3.2:3b
ollama serve
```
No paid API keys are needed.

## 3. Configure Gmail App Password (Optional for Live Email)

1. Enable 2-Step Verification on your Google Account.
2. Create an App Password under Google Account > Security > App Passwords.
3. Update `.env`:
```env
SMTP_USERNAME=you@gmail.com
SMTP_APP_PASSWORD=your_16_char_app_password
SENDER_EMAIL=you@gmail.com
LIVE_EMAIL_ENABLED=false
```
Keep `LIVE_EMAIL_ENABLED=false` during testing. Switch to `true` only when ready to dispatch live emails.

## 4. Run InnovateRadar AI

```powershell
# Initialize SQLite & test with sample demo articles
python main.py --demo

# Run a single live RSS discovery & analysis cycle
python main.py --once

# Launch the Streamlit Admin Dashboard
streamlit run app.py

# Start standalone scheduler daemon (no browser tab required)
python main.py --schedule
```

## 5. Windows Task Scheduler (Unattended Daily/Weekly Runs)

1. Open **Task Scheduler** -> **Create Basic Task** -> Name it `InnovateRadar AI Digest`.
2. Choose **Daily** or **Weekly** and select your preferred time (e.g., `08:00`).
3. Action: **Start a program**
   - Program/script: `C:\path\to\InnovateRadar\.venv\Scripts\python.exe`
   - Add arguments: `main.py --once --send`
   - Start in: `C:\path\to\InnovateRadar`
4. Confirm and save.
