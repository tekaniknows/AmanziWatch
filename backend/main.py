
from fastapi import FastAPI, HTTPException

from backend.database import supabase
from backend.sensor_api import router as sensor_router
from backend.dashboard_api import router as dashboard_router


app = FastAPI(
    title="AmanziWatch API",
    description="Water monitoring and early-warning system",
    version="1.0.0"
)


app.include_router(sensor_router)
app.include_router(dashboard_router)


@app.get("/")
def home():
    return {
        "application": "AmanziWatch",
        "version": "1.0.0",
        "status": "running"
    }


@app.get("/health")
def health_check():
    try:
        supabase.table("communities").select("id").limit(1).execute()

        return {
            "status": "healthy",
            "database": "connected"
        }

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database unavailable"
        )
