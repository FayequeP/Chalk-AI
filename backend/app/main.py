from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.classes import router as classes_router
from app.api.content import router as content_router
from app.api.chatbot import router as chatbot_router
from app.api.grading import router as grading_router
from app.api.health import router as health_router
from app.api.knowledge import router as knowledge_router
from app.api.rubrics import router as rubrics_router
from app.api.student import router as student_router
from app.api.users import router as users_router
from app.core.config import get_settings
from app.core.middleware import RequestIdMiddleware, register_exception_handlers

settings = get_settings()

app = FastAPI(title="Chalk-AI API", debug=settings.app_debug)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RequestIdMiddleware)
register_exception_handlers(app)
app.include_router(health_router)
app.include_router(users_router)
app.include_router(classes_router)
app.include_router(knowledge_router)
app.include_router(rubrics_router)
app.include_router(grading_router)
app.include_router(content_router)
app.include_router(student_router)
app.include_router(chatbot_router)

