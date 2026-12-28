from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


AlertStatus = Literal["active", "acknowledged", "resolved"]
AlertSeverity = Literal["critical", "warning"]


class DashboardOverview(BaseModel):
    total_communities: int = Field(ge=0)
    total_tanks: int = Field(ge=0)
    total_capacity_litres: float = Field(ge=0)
    total_sensors: int = Field(ge=0)
    online_sensors: int = Field(ge=0)
    offline_sensors: int = Field(ge=0)
    other_sensor_statuses: int = Field(ge=0)
    active_alerts: int = Field(ge=0)
    critical_alerts: int = Field(ge=0)
    warning_alerts: int = Field(ge=0)
    updated_at: datetime


class CommunitySummary(BaseModel):
    id: UUID
    name: str
    province: str | None = None
    location: str | None = None
    total_tanks: int = Field(ge=0)
    total_capacity_litres: float = Field(ge=0)
    created_at: datetime


class PredictionSummary(BaseModel):
    id: int
    tank_id: UUID

    water_level_percent: float = Field(ge=0, le=100)
    remaining_litres: float = Field(ge=0)

    consumption_litres_per_hour: float | None = None
    estimated_hours_remaining: float | None = Field(
        default=None, ge=0
    )

    predicted_empty_at: datetime | None = None

    model_version: str
    created_at: datetime


class TankSummary(BaseModel):
    id: UUID
    community_id: UUID

    community_name: str | None = None
    province: str | None = None

    name: str
    location: str | None = None

    capacity_litres: float = Field(gt=0)
    low_level_threshold: float = Field(ge=0, le=100)

    water_level_percent: float | None = Field(
        default=None, ge=0, le=100
    )

    remaining_litres: float | None = Field(
        default=None, ge=0
    )

    water_status: Literal[
        "normal",
        "low",
        "critical",
        "stale",
        "unknown"
    ]

    last_reading_at: datetime | None = None
    reading_is_fresh: bool

    total_sensors: int = Field(ge=0)
    online_sensors: int = Field(ge=0)
    offline_sensors: int = Field(ge=0)

    prediction_is_fresh: bool
    latest_prediction: PredictionSummary | None = None

    active_alerts: int = Field(ge=0)
    critical_alerts: int = Field(ge=0)
    warning_alerts: int = Field(ge=0)

    created_at: datetime
    updated_at: datetime


class AlertSummary(BaseModel):
    id: UUID
    tank_id: UUID
    tank_name: str

    community_id: UUID
    community_name: str | None = None
    province: str | None = None

    alert_type: Literal[
        "low_water",
        "critical_water",
        "predicted_shortage",
        "potential_leak",
        "sensor_offline"
    ]

    severity: AlertSeverity
    message: str
    status: AlertStatus

    acknowledged_by: UUID | None = None
    acknowledged_at: datetime | None = None
    resolved_at: datetime | None = None

    created_at: datetime


class WaterReadingSummary(BaseModel):
    id: int
    sensor_id: UUID
    tank_id: UUID

    water_level_percent: float = Field(ge=0, le=100)
    remaining_litres: float = Field(ge=0)

    recorded_at: datetime


class AlertAcknowledgementResponse(BaseModel):
    success: bool
    already_acknowledged: bool
    alert_id: UUID
    status: Literal["acknowledged"]
    acknowledged_by: UUID
    acknowledged_at: datetime


class RefillRequest(BaseModel):
    previous_level_percent: float = Field(
        ge=0, le=100, allow_inf_nan=False
    )
    new_level_percent: float = Field(
        ge=0, le=100, allow_inf_nan=False
    )
    notes: str | None = Field(
        default=None, max_length=500
    )


class RefillSummary(BaseModel):
    id: UUID
    tank_id: UUID
    tank_name: str

    previous_level_percent: float = Field(ge=0, le=100)
    new_level_percent: float = Field(ge=0, le=100)
    estimated_litres_added: float = Field(gt=0)

    detection_method: Literal["automatic", "manual"]

    recorded_by: UUID | None = None
    notes: str | None = None

    refilled_at: datetime
    created_at: datetime


class RefillHistorySummary(RefillSummary):
    community_id: UUID
    community_name: str | None = None
    province: str | None = None


class RefillResponse(RefillSummary):
    success: bool
