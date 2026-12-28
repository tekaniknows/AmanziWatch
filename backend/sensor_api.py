import hashlib
import secrets

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field
from postgrest.exceptions import APIError

from backend.database import supabase

router = APIRouter(
    prefix="/api/sensors",
    tags=["Sensors"]
)


class SensorReading(BaseModel):
    water_level_percent: float = Field(
        ge=0,
        le=100,
        allow_inf_nan=False
    )


@router.post("/readings", status_code=201)
def submit_reading(
    reading: SensorReading,
    x_sensor_token: str = Header(default="")
):
    if not x_sensor_token or len(x_sensor_token) > 256:
        raise HTTPException(
            status_code=401,
            detail="Invalid sensor credentials"
        )

    token_hash = hashlib.sha256(
        x_sensor_token.encode("utf-8")
    ).hexdigest()

    try:
        response = supabase.rpc(
            "ingest_sensor_reading",
            {
                "p_token_hash": token_hash,
                "p_water_level_percent":
                    reading.water_level_percent
            }
        ).execute()

        return response.data

    except APIError as error:
        if error.code == "28000":
            raise HTTPException(
                status_code=401,
                detail="Invalid sensor credentials"
            )

        if error.code == "22023":
            raise HTTPException(
                status_code=422,
                detail="Invalid water level"
            )

        raise HTTPException(
            status_code=500,
            detail="Unable to store sensor reading"
        )
