# ⚡ SubtitleAI – Auto Subtitle Generator

A fullstack web app that takes a video as input, transcribes speech using OpenAI Whisper, generates subtitles, and burns them into the video using FFmpeg.

---

## Stack

| Layer     | Tech                                |
|-----------|-------------------------------------|
| Frontend  | React 18 + Vite + Nginx             |
| Backend   | Node.js + Express                   |
| AI        | Groq Whisper API (`whisper-large-v3-turbo`) — **Free** |
| Video     | FFmpeg (audio extraction + subtitle burn) |
| Subtitles | SRT → ASS with styled bottom captions |
| Deploy    | Docker + Docker Compose / Render    |

---

## Prerequisites

1. **Node.js** ≥ 18
2. **FFmpeg** installed and on your PATH
   - macOS: `brew install ffmpeg`
   - Ubuntu: `sudo apt install ffmpeg`
   - Windows: https://ffmpeg.org/download.html
3. **Groq API key (FREE)** — https://console.groq.com (sign up, go to API Keys, create one)

---

## 🚀 Quick Start (Local)

### 1. Clone and set up environment

```bash
git clone https://github.com/Shaariq2005/subtitleai
cd subtitleai
cp .env.example .env
# Edit .env and add your GROQ_API_KEY (free from console.groq.com)
```

### 2. Backend

```bash
cd backend
npm install
node server.js
# Runs on http://localhost:3001
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
# Open http://localhost:3000
```

---

## 🐳 Deploy with Docker Compose (Recommended)

```bash
# 1. Copy env and add your key
cp .env.example .env
# Edit OPENAI_API_KEY in .env

# 2. Build and start
docker compose up --build

# Frontend → http://localhost:3000
# Backend  → http://localhost:3001
```

---

## ☁️ Deploy to Render (Cloud)

1. Push this project to your GitHub account
2. Go to https://dashboard.render.com → **New → Blueprint**
3. Connect your repo — Render will detect `render.yaml` automatically
4. Set `GROQ_API_KEY` as a secret environment variable in the Render dashboard
5. Click **Apply** — both services deploy automatically

> **Note:** On Render's free tier, services spin down after inactivity. Use the paid tier for production.

---

## 🌐 Deploy to Railway

1. Push to GitHub
2. Go to https://railway.app → **New Project → Deploy from GitHub repo**
3. Add two services: `backend` and `frontend` directories
4. Set `GROQ_API_KEY` environment variable on the backend service
5. Set `VITE_API_URL` to your backend Railway URL on the frontend service

---

## Environment Variables

| Variable        | Required | Description                          |
|-----------------|----------|--------------------------------------|
| `GROQ_API_KEY`  | ✅ Yes   | Your free Groq API key               |
| `PORT`          | No       | Backend port (default `3001`)        |
| `FRONTEND_URL`  | No       | CORS origin (default `*`)            |
| `VITE_API_URL`  | No       | Frontend → backend URL               |

---

## How It Works

```
User drops video
      │
      ▼
Express receives file (multer)
      │
      ▼
FFmpeg extracts audio → MP3 (16 kHz mono)
      │
      ▼
OpenAI Whisper transcribes audio → SRT
      │
      ▼
SRT converted to styled ASS (bottom captions)
      │
      ▼
FFmpeg burns ASS subtitles into video → MP4
      │
      ▼
Frontend displays subtitled video + export options
```

---

## Subtitle Style

Subtitles are rendered in **white bold Arial 52pt** with a semi-transparent black background box, positioned at the bottom of the frame — matching standard broadcast subtitle style.

---

## Export Formats

| Format | Description        | Status    |
|--------|--------------------|-----------|
| SRT    | SubRip Text        | ✅ Ready  |
| MP4    | Burned-in subtitles| ✅ Ready  |
| VTT    | WebVTT             | 🔜 Soon   |

---

## File Structure

```
subtitleai/
├── backend/
│   ├── server.js          # Express + Whisper + FFmpeg pipeline
│   ├── package.json
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── App.jsx        # React UI
│   │   ├── App.css        # Dark theme styles
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   ├── nginx.conf         # Nginx SPA config
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml     # Full stack Docker deploy
├── render.yaml            # Render.com blueprint
├── .env.example
└── README.md
```
