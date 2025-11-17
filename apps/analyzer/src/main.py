"""
CoherenceLab Analyzer Service
Main FastAPI application
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from datetime import datetime

from .config import settings
from .database import test_connection
from .api.routes import router as analysis_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifecycle management"""
    # Startup
    print("Starting Analyzer Service...")
    print(f"Database: {settings.database_url.split('@')[1]}")  # Print without password

    # Test database connection
    if test_connection():
        print("Database connection successful")
    else:
        print("WARNING: Database connection failed")

    yield

    # Shutdown
    print("Shutting down Analyzer Service...")


# Create FastAPI app
app = FastAPI(
    title="CoherenceLab Analyzer",
    description="Statistical analysis service for entropy data",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, restrict to specific origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routes
app.include_router(analysis_router, prefix="/analysis", tags=["analysis"])


@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "name": "CoherenceLab Analyzer",
        "version": "0.1.0",
        "status": "running",
    }


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    db_status = "ok" if test_connection() else "error"

    return {
        "status": "ok" if db_status == "ok" else "degraded",
        "database": db_status,
        "timestamp": datetime.now().isoformat(),
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=settings.port,
        reload=True,
        log_level="info",
    )
