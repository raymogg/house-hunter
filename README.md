# House Hunter — Investment Apartment Tracker

A lightweight, usability-focused web app for tracking and comparing Australian investment apartments. Drop in links from `realestate.com.au` or add off-market properties manually, interactively test offer prices and rental yields to see live monthly net take-home after body corporate and council fees, save changes, keep timestamped agent notes, and compare best-value apartments globally.

## Features

- **Realestate.com.au Link Import + Smart Paste**: Paste a `realestate.com.au` link to extract listing details automatically (with a built-in Smart Paste text parser fallback whenever `realestate.com.au` blocks server-side scraping).
- **Off-Market / Manual Entry**: Easily log off-market apartments with asking price, offer price, estimated rental yield, body corp (quarterly or annual input), council fees, and agent contact info.
- **Interactive Monthly Net Take-Home Simulator**: Click any apartment to adjust **Our Offer Price**, **Estimated Rental Yield (%)** (or linked **Weekly Rent $/wk**), **Body Corp**, and **Council Fees** with instant live updates to monthly/annual net take-home and net yield. Save changes back to PostgreSQL with one click.
- **Global Best-Value Comparison**: Compare all apartments side by side in a ranked comparison table and visual charts (Offer Price vs. Net Monthly Take-Home value matrix and Rent vs. Fees breakdown bars).
- **Agent & Inspection Notes**: Add categorized, timestamped notes (`Agent Call`, `Inspection`, `Strata / Docs`, `General`) per apartment with inline editing and deletion.
- **Zero Auth, Self-Hosted**: Designed for a couple running on a home server via Docker Compose.

## Quick Start with Docker Compose

1. *(Optional)* Copy `.env.example` to `.env` and customize `APP_PORT` or PostgreSQL credentials:
   ```bash
   cp .env.example .env
   ```

2. Build and start the entire stack (`frontend`, `backend`, and `db`):
   ```bash
   docker compose up -d --build
   ```

3. Open the app in your browser:
   ```
   http://localhost:3000
   ```
   *(Or `http://<your-server-ip>:3000` when hosted on a separate server on your local network.)*

4. To stop the stack (data persists in the `postgres_data` Docker volume):
   ```bash
   docker compose down
   ```

## Architecture

- **Frontend (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS, served by Nginx which also proxies `/api/*` to the backend container.
- **Backend (`backend/`)**: Python FastAPI + SQLAlchemy 2.0 + Pydantic v2 + httpx + BeautifulSoup4.
- **Database (`db`)**: PostgreSQL 16 (`postgres:16-alpine`) with persistent named volume `postgres_data`.

## Local Development & Tests

### Backend Tests
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest
```

### Run Backend Locally (SQLite or Postgres)
```bash
cd backend
DATABASE_URL=sqlite:///./dev.db uvicorn app.main:app --reload --port 8000
```

### Run Frontend Locally
```bash
cd frontend
npm install
npm run dev
```
The Vite dev server runs on `http://localhost:5173` and proxies `/api` requests to `http://localhost:8000`.
