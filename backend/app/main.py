"""
NeMo Guardrails UI - FastAPI Backend
Main application entry point
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.api.v1 import detectors, llms, guardrails, testing

app = FastAPI(
    title="NeMo Guardrails UI API",
    description="API for managing NeMo Guardrails deployments in Kubernetes",
    version="0.1.0"
)

# CORS middleware for frontend access
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Health check endpoint
@app.get("/health")
async def health_check():
    """Health check endpoint for Kubernetes probes"""
    return {"status": "healthy"}

# API v1 routers
app.include_router(detectors.router, prefix="/api/v1", tags=["detectors"])
app.include_router(llms.router, prefix="/api/v1", tags=["llms"])
app.include_router(guardrails.router, prefix="/api/v1", tags=["guardrails"])
app.include_router(testing.router, prefix="/api/v1", tags=["testing"])

@app.get("/")
async def root():
    """Root endpoint with API information"""
    return {
        "message": "NeMo Guardrails UI API",
        "version": "0.1.0",
        "docs": "/docs"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
