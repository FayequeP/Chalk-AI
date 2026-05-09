# Chalk-AI Backend

FastAPI backend for Chalk-AI educational platform.

## Tech Stack

- **Framework**: FastAPI 0.136.1
- **Database**: PostgreSQL with asyncpg
- **ORM**: SQLAlchemy 2.0.49 (async)
- **Vector DB**: Qdrant
- **Embeddings**: BGE-M3 (local SentenceTransformers)
- **OCR**: AWS Bedrock Qwen3 VL (for scanned PDFs)
- **Authentication**: Neon Auth (OTP-based)

## Dependencies

Install dependencies:

```bash
pip install -r requirements.txt
```

Key dependencies for embeddings:
- `sentence-transformers==5.4.1` - BGE-M3 model loading
- `torch==2.11.0` - PyTorch for local inference

## Environment Variables

Required environment variables (set in `.env`):

```bash
# Database
DATABASE_URL=postgresql+asyncpg://user:pass@host/db

# Redis
REDIS_URL=redis://localhost:6379

# AWS Bedrock (for OCR only)
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
# OR
AWS_BEARER_TOKEN_BEDROCK=your_bearer_token

# Qdrant Vector DB
QDRANT_URL=http://localhost:6333
QDRANT_API_KEY=your_qdrant_api_key

# Auth
JWT_SECRET=your_jwt_secret
NEON_AUTH_BASE_URL=https://auth.example.com

# Storage
UPLOADS_DIR=./uploads
```

## Embeddings

The backend uses **BGE-M3** (`BAAI/bge-m3`) for local text embeddings via SentenceTransformers.

### Configuration

- **Model ID**: `BAAI/bge-m3`
- **Batch Size**: 8 texts per batch (CPU-optimized)
- **Timeout**: 300 seconds per batch
- **Embedding Dimension**: 1024

### Implementation

- `app/llm/gateway.py` - `embed_texts()` function loads BGE-M3 model once and encodes texts
- `app/rag/embedding.py` - batches document chunks for embedding
- `app/rag/chunking.py` - uses `GatewayBGEEmbedding` wrapper for semantic splitting

### First Run

The first embedding call downloads the BGE-M3 model (~2.27GB). Subsequent calls use the cached model.

## OCR (Vision)

Scanned PDFs and images use **AWS Bedrock Qwen3 VL** for OCR:

- **Model ID**: `qwen.qwen3-vl-235b-a22b`
- **API**: Bedrock `converse` with native image content blocks
- **Authentication**: IAM keys or bearer token (same as above)

## Running the Server

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

## Database Migrations

```bash
alembic upgrade head
```

## Testing

```bash
python -m pytest tests/
```

## Project Structure

```
backend/
├── app/
│   ├── api/           # FastAPI endpoints
│   ├── core/          # Config, database, exceptions
│   ├── llm/           # LLM gateway (BGE-M3, Bedrock)
│   ├── models/        # SQLAlchemy models
│   ├── rag/           # RAG pipeline (extraction, chunking, embeddings, vector store)
│   ├── services/      # Business logic (ingestion, auth)
│   └── main.py        # FastAPI app entry point
├── migrations/        # Alembic migrations
├── tests/             # Unit tests
└── uploads/           # Local file storage
```
