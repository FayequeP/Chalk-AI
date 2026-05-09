# Chalk-AI

Chalk-AI is a full-stack education platform with a FastAPI backend and a Next.js frontend.

## Repository Layout

- `backend/` - FastAPI API, RAG pipeline, services, models, migrations, and backend tests
- `frontend/` - Next.js application, UI components, and frontend tests

## Tech Stack

- Backend: FastAPI, SQLAlchemy, PostgreSQL, Redis, Qdrant, AWS Bedrock, SentenceTransformers
- Frontend: Next.js 16, React 19, TypeScript, Tailwind CSS, Biome

## Prerequisites

- Python 3.12+
- Node.js 20+
- PostgreSQL
- Redis
- Qdrant
- AWS credentials for OCR features, if you use scanned document processing

## Getting Started

### 1. Backend

```bash
cd backend
pip install -r requirements.txt
```

Set the required environment variables in a local `.env` file. The backend README contains the full list and explains the embedding and OCR configuration in more detail.

Run the API:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Run migrations:

```bash
alembic upgrade head
```

Run backend tests:

```bash
python -m pytest tests/
```

### 2. Frontend

```bash
cd frontend
pnpm install
```

Run the development server:

```bash
pnpm dev
```

Other useful scripts:

```bash
pnpm build
pnpm start
pnpm lint
pnpm format
pnpm test
```

## Environment Variables

The backend requires database, Redis, storage, auth, and optional Bedrock/Qdrant settings. See [backend/README.md](backend/README.md) for the complete list.

The frontend currently uses its own app-level configuration and scripts. See [frontend/README.md](frontend/README.md) for the default Next.js notes and project-specific commands.

## Testing

- Backend: `python -m pytest tests/`
- Frontend: `pnpm test`

## Notes

- The backend uses local BGE-M3 embeddings through SentenceTransformers.
- Scanned PDFs and images are processed through AWS Bedrock Qwen3 VL when OCR is enabled.
- The repository is split into separate backend and frontend apps, so run commands from the matching subdirectory.
