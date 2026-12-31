# PortPilot AI

An AI that plans a container port's day. It predicts how long each ship will wait and stay, gives every ship a berth and a time, and measures how much waiting that saves.

Tested on 1,876 real ship calls it had never seen, the plan cut waiting by 3.3% against first come, first served, and by 5.0% with 30% more traffic.

The full write-up, with the database diagram, is in [docs/PROJECT_GUIDE.md](docs/PROJECT_GUIDE.md).

## What it does

**The AI**
- Predictions: the wait and the time at the berth for each ship, with a likely range and the reasons
- Try a ship: move sliders and watch the prediction and its reasons change
- Planner: one click gives every ship a berth and a time slot
- What if: a storm, a broken crane or a late ship, and the plan rebuilds itself
- Results: the AI plan against first come, first served, and the models against simpler methods

**Port authority**
- Live 3D harbour with every berth and ship, and live wind, waves and tide for Rotterdam (Open-Meteo)
- Arrival reports: accept, ask for changes, or reject, with a full history of every step
- Berths matched to ships by length and depth, with the time each ship was given a berth, came alongside and left
- Cranes and container yard
- Port records: 8,739 real container ship calls in Brazil during 2025, with charts, filters and a CSV download

**Shipping agents**
- Open an account, save drafts, send, correct and cancel arrival reports
- Follow each ship, and get a message whenever the port decides something

## Built with

| Part | Tools |
| :--- | :--- |
| Front end | React 19, TypeScript, Vite, Tailwind CSS, hand-written WebGL |
| Back end | Python, FastAPI, SQLAlchemy, Pydantic |
| Database | SQLite, or PostgreSQL by setting `DATABASE_URL` |
| Machine learning | XGBoost, scikit-learn, pandas |

## Start it

You need Node.js 20.19 or newer and Python 3.11 or newer. The first time:

```bash
cd backend
python -m venv venv
venv\Scripts\pip install -r requirements.txt
cd ../frontend
npm install
```

After that, double-click `START.bat`. The app opens at http://localhost:5173 and the API is at http://127.0.0.1:8001/docs.

The server brings the database up to date by itself, and copies the old file first. To fill an empty database with the demo port, run `venv\Scripts\python.exe seed.py` in `backend`. It never touches a database that already has data unless you add `--reset`.

| Demo account | Email | Password |
| :--- | :--- | :--- |
| Port authority | `authority@portpilot.ai` | `admin123` |
| Shipping agent | `agent@portpilot.ai` | `agent123` |

These are for demonstration only. Change them on the profile page before anyone else can reach the app.

## Test it

```bash
cd backend
venv\Scripts\python.exe -m unittest discover tests
```

The tests start a real server with its own temporary database and take about fifteen seconds.

## Where things are

```
backend/
  main.py          reports, berths, cranes and yard
  routers/         predictions, planner, accounts, messages, port records
  forecast.py      gathers what the models need to know
  models.py        database tables
  migrate.py       numbered database steps, run when the server starts
  notify.py        who is told about what
  tests/           end-to-end checks of the API
frontend/src/
  pages/           one file for each page
  components/      shared parts
  scene/           the 3D harbour
ml/
  data/            the real port calls
  features.py      what the models look at
  train.py         trains, tests and saves the models
  predictor.py     answers predictions
  planner.py       plans the berths
  old/             the first model, trained on simulated data, no longer used
docs/              project guide
```

## Data

Real port calls: AGÊNCIA NACIONAL DE TRANSPORTES AQUAVIÁRIOS (ANTAQ). *Estatístico Aquaviário: base de dados 2025*. Brasília: ANTAQ, 2026. https://www.gov.br/antaq/pt-br/assuntos/estatistica

The models were trained on these calls. See "Honest limits" in the project guide.
