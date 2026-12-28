import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException

from backend.database import supabase
from backend.sensor_api import router as sensor_router
from backend.dashboard_api import router as dashboard_router
from backend.monitoring_worker import (
    run_monitoring_cycle,
    MONITORING_INTERVAL_SECONDS,
)

logger = logging.getLogger("uvicorn.error")


async def monitoring_loop(stop_event):
    logger.info("AmanziWatch cloud monitoring started")

    while not stop_event.is_set():
        try:
            await asyncio.to_thread(run_monitoring_cycle)
            logger.info("Monitoring cycle completed")

        except Exception:
            logger.exception("Monitoring cycle failed")

        try:
            await asyncio.wait_for(
                stop_event.wait(),
                timeout=MONITORING_INTERVAL_SECONDS,
            )
        except asyncio.TimeoutError:
            pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    stop_event = asyncio.Event()
    task = asyncio.create_task(monitoring_loop(stop_event))

    try:
        yield
    finally:
        stop_event.set()
        await task


app = FastAPI(
    title="AmanziWatch API",
    description="Water monitoring and early-warning system",
    version="1.0.0",
    lifespan=lifespan,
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