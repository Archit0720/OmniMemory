# 🧠 OmniMemory

> Your Second Brain powered by AI.

OmniMemory is an AI-powered knowledge management system that allows users to upload documents, generate intelligent summaries, store semantic memories, and chat with their personal knowledge base using Retrieval-Augmented Generation (RAG).

Built with a modern full-stack architecture using FastAPI, Next.js, ChromaDB, Groq LLMs, and HuggingFace Embeddings.

---

## ✨ Features

- 🔐 JWT Authentication
- 📂 Upload PDFs, DOCX and TXT
- 🧠 Automatic AI-generated summaries
- 🏷 Keyword & Topic Extraction
- 😊 Sentiment Analysis
- 🌍 Language Detection
- 🔍 Semantic Search
- 💬 AI Chat with Documents
- 📚 Vector Database using ChromaDB
- ⚡ FastAPI Backend
- 🎨 Beautiful Next.js Frontend
- 🚀 REST APIs
- 🔒 Secure User Isolation

---

## 🏗 Architecture

Frontend (Next.js)

↓

FastAPI Backend

↓

Document Processing Pipeline

↓

Chunking

↓

Embeddings (BAAI bge-small-en-v1.5)

↓

ChromaDB Vector Store

↓

Groq Llama 3.3

↓

AI Chat Response

---

## 🛠 Tech Stack

### Frontend

- Next.js
- TypeScript
- TailwindCSS
- Framer Motion

### Backend

Python 3.11-3.13. Works with no `.env` file: it uses a local SQLite database and an
embedded on-disk vector store (`backend/qdrant_data`).

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # optional, see below
uvicorn app.main:app --reload --port 8000
```

API: http://127.0.0.1:8000 (docs at `/docs`).

Configuration (all optional, in `backend/.env`, see `backend/.env.example`):

- `GROQ_API_KEY` - needed for summaries, document analysis and chat. Without it
  those endpoints return `503` with a clear message; register/login/list still work.
- `DATABASE_URL` - set to your Supabase Postgres connection string to use Supabase
  instead of SQLite.
- `QDRANT_URL` / `QDRANT_API_KEY` - set to use Qdrant Cloud instead of the local store.
- `SECRET_KEY` - JWT signing key; change it outside local development.
- `CORS_ORIGINS` - extra allowed frontend origins (comma separated).

The first run downloads the embedding model from Hugging Face. If you are behind a
proxy that breaks TLS, set `HF_HUB_OFFLINE=1` once the model is cached.

### Frontend

```bash
cd frontend
npm install
npm run dev          # http://localhost:3000
npm run build
npm run lint         # type-check
```

The frontend calls `http://127.0.0.1:8000/api` by default; override with
`NEXT_PUBLIC_API_URL` (see `frontend/.env.example`).

## Deployment

- **Frontend:** GitHub Pages (`.github/workflows/pages.yml`), at `https://<user>.github.io/OmniMemory/`.
  Set the repo variable `NEXT_PUBLIC_API_URL` (for example `https://omnimemory-api.onrender.com/api`),
  and under Settings > Pages choose Source: GitHub Actions.
- **Backend:** Render (`render.yaml`). Free instances have a temporary disk, so set `DATABASE_URL`
  (Supabase), `QDRANT_URL`/`QDRANT_API_KEY` (Qdrant Cloud) and `GROQ_API_KEY` in the Render dashboard.
  Embeddings use fastembed (ONNX), not PyTorch, so the backend fits in 512 MB.
- For a local run, nothing here is needed.

---

## 📂 Folder Structure

```
backend/
frontend/
README.md
SYSTEM_DESIGN.md
```

---

## 🚀 Installation

### Clone

```bash
git clone https://github.com/<username>/OmniMemory.git
```

### Backend

```bash
cd backend

python -m venv venv

source venv/bin/activate

pip install -r requirements.txt

uvicorn app.main:app --reload
```

### Frontend

```bash
cd frontend

npm install

npm run dev
```

---

## 📷 Screenshots

Login

Dashboard

Upload

AI Chat

Analytics

(Add screenshots here)

---

## 📌 Roadmap

- [x] Authentication
- [x] AI Chat
- [x] Document Upload
- [x] ChromaDB
- [x] Semantic Search
- [x] Metadata Extraction
- [ ] OCR Support
- [ ] Voice Assistant
- [ ] Mobile App
- [ ] Multi-user Collaboration

---

## 📈 Future Improvements

- Multi-modal RAG
- Image Understanding
- Graph Memory
- Long-term AI Memory
- MCP Integration
- Local LLM Support

---

## 🤝 Contributing

Pull requests are welcome.

For major changes please open an issue first.

---

## 📜 License

MIT License

---

Made with ❤️ by Archit Dogra
