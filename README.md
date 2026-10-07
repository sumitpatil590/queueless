# QueueLess - college virtual queue management

React + Vite + Tailwind frontend, FastAPI backend, MongoDB. Roles: Student, Staff, Admin.
Flow: select service -> join queue -> unique token -> live position/wait -> notifications -> staff "Serve next" -> history.

## Run it

### 1. MongoDB
Install MongoDB Community (or use a free Atlas cluster) and make sure it is running on `mongodb://localhost:27017`.
Collections and indexes are created automatically: `users`, `services`, `queue_entries`, `notifications`, `queue_history`, `counters`.

### 2. Backend (http://127.0.0.1:8000)
```bash
cd backend
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env              # Windows: copy .env.example .env  (then edit SECRET_KEY)
uvicorn app.main:app --reload --port 8000
```
Startup prints `Connected to MongoDB database 'queueless'` (and a clear error if it can't connect).
Health check: http://127.0.0.1:8000/api/health  - interactive API docs: http://127.0.0.1:8000/docs

### 3. Frontend (http://localhost:5173)
```bash
cd frontend
npm install
npm run dev
```
Vite proxies `/api` to the backend, so no extra config is needed in development.

## Demo accounts (created on first start when the database is empty)
| Role | Email | Password |
|---|---|---|
| Admin | admin@queueless.edu | Admin@123 |
| Staff (canteen) | staff.canteen@queueless.edu | Staff@123 |
| Staff (library) | staff.library@queueless.edu | Staff@123 |
| Staff (student office) | staff.office@queueless.edu | Staff@123 |
| Staff (accounts) | staff.accounts@queueless.edu | Staff@123 |
| Students | student@, student2@, student3@queueless.edu | Student@123 |

Set `SEED_DEMO_DATA=false` in production and create your own admin/staff users. Change all demo passwords.

## Environment variables
**backend/.env** - `MONGODB_URI`, `MONGODB_DB`, `SECRET_KEY`, `TOKEN_EXPIRE_HOURS`, `CLIENT_ORIGINS`, `APP_TIMEZONE`, `SEED_DEMO_DATA`
**frontend/.env** (optional) - `VITE_API_URL` (only if the API is on another origin), `VITE_PROXY_TARGET`

## Fill the app with realistic demo data (optional)
```bash
cd backend && python -m app.seed_activity
```
Adds ~36 demo students (password `Student@123`), 14 days of past visits (History, Admin stats and average waits) and live queues
with someone being served and several waiting at every counter. It clears existing queue entries/history/notifications first, and can be re-run any time.

## Keep every queue alive (demo traffic)
Set `DEMO_TRAFFIC=true` in `backend/.env`. On startup (and every 15s) the backend tops each service up to at least 4 waiting demo students and
advances counters served by demo students, so no queue ever shows 0 and "Now serving" keeps moving. Real students' tokens are never auto-completed.
Turn it off (`false`) for real production use.

## Deploy
Database: MongoDB Atlas (free M0 is enough) - put its string in `MONGODB_URI`. Backend: Render (`render.yaml` included). Frontend: Vercel (`frontend/vercel.json` included, set `VITE_API_URL` to the backend URL).

## Tests
```bash
cd backend
pip install -r requirements-dev.txt
pytest -v
```
- `tests/test_analytics.py` - pure unit tests, no database needed.
- The other tests (auth and roles, join/leave/serve/skip/recall, duplicate-join index, wait-time maths, once-only alerts,
  admin CRUD, analytics, CSV export, WebSockets) run against a **real MongoDB** in a throw-away database called `queueless_test`
  (never your real data). Default server `mongodb://localhost:27017`; override with `TEST_MONGODB_URI`. Skipped automatically if Mongo isn't running.
- GitHub Actions (`.github/workflows/ci.yml`) runs pytest against a MongoDB service container, builds the frontend and builds the Docker images on every push.

## Docker (one command)
```bash
docker compose up --build
```
App: http://localhost:8080 - API docs: http://localhost:8000/docs. Includes MongoDB, the FastAPI backend and the React app behind nginx
(which proxies `/api` and `/ws`). To use Atlas instead of the bundled MongoDB, copy `.env.example` to `.env` and set `MONGODB_URI`.

## Real-time updates (WebSockets)
`/ws` pushes tiny "queue changed" and per-user "notification" events the moment staff or students act; the browser re-fetches over REST right away.
The header shows a green **Live** dot while connected. If the socket drops, the app falls back to polling and reconnects automatically with back-off.
Notifications are delivered only to the owning user's connections.

## Analytics (Admin > Analytics)
Visits per day (served vs left/skipped), peak hours, average wait trend, per-service table, 7/14/30/90-day ranges, per-service filter and CSV export.

## Quick manual test (two browsers / one normal + one private window)
1. Student A: log in -> Services -> Join "College Canteen" -> token `C-01`, position #1.
2. Student B: join the same service -> `C-02`, position #2. Joining again shows "already in this queue".
3. Staff (canteen): Serve next -> A is "serving" (A sees "It's your turn!" and a toast within ~3s, no refresh); B moves to #1 with an "almost up" alert.
4. Serve next again -> A's visit moves to History (wait time + token); B is now serving.
5. Admin: Overview/Live queues/Services/Users tabs; add, deactivate or remove a service; create staff.

## Behaviour notes
- **Serve next** completes the current student (saved to history) and calls the next. **Skip** marks the current student absent. **Recall** brings back the last skipped student (or re-notifies the current one - the button reads "Re-call" then). **Pause** blocks new joins and serving until resumed.
- Estimated wait = people ahead x average service time (last 20 completed visits, or the service default until 3 visits exist).
- Notifications: "Your turn is approaching" (4 or fewer ahead), "You're almost up!" (next or 1 ahead), "It's your turn!" - each sent once.
- Real-time = 3-second polling (pauses in background tabs). Simple and reliable behind any proxy.
- One active entry per student per service is enforced by a unique partial MongoDB index.

## Background video
One `<video>` lives in `src/components/VideoBackground.jsx`, mounted once in `App.jsx` outside `<Routes>`, so it never restarts on navigation.
It plays the supplied CloudFront URL, then falls back to `frontend/public/assets/queueless-background.mp4` if you save a copy there, then to a navy gradient.

## Project layout
```
backend/app   main.py, routes_*.py, queue_service.py (all queue logic), security.py, db.py, seed.py
frontend/src  App.jsx, components/, pages/{student,staff,admin}, hooks/, context/
```
