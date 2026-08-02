import os
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from backend.app.config import settings

# Import routers
from backend.app.routes.auth import router as auth_router
from backend.app.routes.documents import router as docs_router
from backend.app.routes.chat import router as chat_router
from backend.app.routes.comparison import router as comp_router
from backend.app.routes.analytics import router as analytics_router

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Smart Document Intelligence System API",
    version="1.0.0"
)

# Configure CORS for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allow all origins for dev/hackathon purposes
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(auth_router, prefix="/api")
app.include_router(docs_router, prefix="/api")
app.include_router(chat_router, prefix="/api")
app.include_router(comp_router, prefix="/api")
app.include_router(analytics_router, prefix="/api")

# Mount local storage folder if running in mock mode
# This enables the frontend to fetch/download files directly via URL previews
if settings.USE_LOCAL_MOCK:
    app.mount("/api/storage", StaticFiles(directory=settings.LOCAL_STORAGE_DIR), name="storage")
    print(f"[DocuMind API] Local storage mounted at /api/storage (Dir: {settings.LOCAL_STORAGE_DIR})")

@app.get("/")
def read_root():
    return {
        "message": "Welcome to DocuMind AI API",
        "mode": "LOCAL_MOCK" if settings.USE_LOCAL_MOCK else "SUPABASE_LIVE",
        "gemini_api": "Configured" if settings.GEMINI_API_KEY else "Not Configured (Running with Mock AI responses)"
    }

if __name__ == "__main__":
    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)
