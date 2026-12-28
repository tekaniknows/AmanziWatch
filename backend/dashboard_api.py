import logging
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Depends
from postgrest.exceptions import APIError

from backend.auth import require_community_membership

from backend.dashboard_service import (
    get_dashboard_overview,
    get_communities,
    get_tanks,
    get_tank_details,
    get_alerts,
    get_tank_readings,
    get_refills,
    record_tank_refill
)

from backend.dashboard_schemas import (
    DashboardOverview,
    CommunitySummary,
    TankSummary,
    AlertSummary,
    AlertStatus,
    AlertSeverity,
    WaterReadingSummary,
    AlertAcknowledgementResponse,
    RefillRequest,
    RefillResponse,
    RefillHistorySummary
)


logger = logging.getLogger(__name__)


router = APIRouter(
    prefix="/api/dashboard",
    tags=["Dashboard"]
)


@router.get("/overview", response_model=DashboardOverview)
def dashboard_overview(
    client=Depends(require_community_membership)
):
    try:
        return get_dashboard_overview(client)

    except Exception:
        logger.exception("Failed to retrieve dashboard overview")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve dashboard overview"
        )


@router.get("/communities", response_model=list[CommunitySummary])
def dashboard_communities(
    client=Depends(require_community_membership)
):
    try:
        return get_communities(client)

    except Exception:
        logger.exception("Failed to retrieve communities")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve communities"
        )


@router.get("/tanks", response_model=list[TankSummary])
def dashboard_tanks(
    community_id: UUID | None = None,
    client=Depends(require_community_membership)
):
    try:
        return get_tanks(client, community_id=community_id)

    except Exception:
        logger.exception("Failed to retrieve tanks")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve tanks"
        )


@router.get("/alerts", response_model=list[AlertSummary])
def dashboard_alerts(
    status: AlertStatus | None = None,
    severity: AlertSeverity | None = None,
    community_id: UUID | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    client=Depends(require_community_membership)
):
    try:
        return get_alerts(
            client,
            status=status,
            severity=severity,
            community_id=community_id,
            limit=limit,
            offset=offset
        )

    except Exception:
        logger.exception("Failed to retrieve alerts")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve alerts"
        )


@router.post(
    "/alerts/{alert_id}/acknowledge",
    response_model=AlertAcknowledgementResponse
)
def dashboard_acknowledge_alert(
    alert_id: UUID,
    client=Depends(require_community_membership)
):
    try:
        result = client.rpc(
            "acknowledge_alert",
            {
                "p_alert_id": str(alert_id)
            }
        ).execute()

        return AlertAcknowledgementResponse.model_validate(
            result.data
        )

    except APIError as exc:

        if exc.code == "42501":
            raise HTTPException(
                status_code=403,
                detail="Alert not found or access denied."
            ) from exc

        if exc.code == "22023":
            raise HTTPException(
                status_code=409,
                detail="Resolved alerts cannot be acknowledged."
            ) from exc

        logger.exception("Alert acknowledgement database error")

        raise HTTPException(
            status_code=500,
            detail="Unable to acknowledge alert."
        ) from exc

    except Exception as exc:
        logger.exception("Failed to acknowledge alert")

        raise HTTPException(
            status_code=500,
            detail="Unable to acknowledge alert."
        ) from exc


@router.get(
    "/tanks/{tank_id}/readings",
    response_model=list[WaterReadingSummary]
)
def dashboard_tank_readings(
    tank_id: UUID,
    limit: int = Query(default=200, ge=1, le=1000),
    client=Depends(require_community_membership)
):
    try:
        readings = get_tank_readings(
            client,
            tank_id=tank_id,
            limit=limit
        )

        if readings is None:
            raise HTTPException(
                status_code=404,
                detail="Tank not found"
            )

        return readings

    except HTTPException:
        raise

    except Exception:
        logger.exception("Failed to retrieve water readings")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve water readings"
        )


@router.get(
    "/tanks/{tank_id}",
    response_model=TankSummary
)
def dashboard_tank_details(
    tank_id: UUID,
    client=Depends(require_community_membership)
):
    try:
        tank = get_tank_details(client, tank_id)

        if tank is None:
            raise HTTPException(
                status_code=404,
                detail="Tank not found"
            )

        return tank

    except HTTPException:
        raise

    except Exception:
        logger.exception("Failed to retrieve tank details")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve tank details"
        )


@router.post(
    "/tanks/{tank_id}/refills",
    response_model=RefillResponse,
    status_code=201
)
def dashboard_record_refill(
    tank_id: UUID,
    payload: RefillRequest,
    client=Depends(require_community_membership)
):
    if (
        payload.new_level_percent
        <= payload.previous_level_percent
    ):
        raise HTTPException(
            status_code=422,
            detail="New water level must exceed previous level."
        )

    try:
        result = record_tank_refill(
            client,
            tank_id=tank_id,
            previous_level_percent=payload.previous_level_percent,
            new_level_percent=payload.new_level_percent,
            notes=payload.notes
        )

        return RefillResponse.model_validate(result)

    except APIError as exc:
        if exc.code == "42501":
            raise HTTPException(
                status_code=403,
                detail="Tank not found or access denied."
            ) from exc

        if exc.code in ("22023", "23514"):
            raise HTTPException(
                status_code=422,
                detail="Invalid refill information."
            ) from exc

        logger.exception("Refill recording database error")

        raise HTTPException(
            status_code=500,
            detail="Unable to record refill."
        ) from exc

    except Exception as exc:
        logger.exception("Failed to record refill")

        raise HTTPException(
            status_code=500,
            detail="Unable to record refill."
        ) from exc


@router.get(
    "/tanks/{tank_id}/refills",
    response_model=list[RefillHistorySummary]
)
def dashboard_tank_refills(
    tank_id: UUID,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    client=Depends(require_community_membership)
):
    try:
        refills = get_refills(
            client,
            tank_id=tank_id,
            limit=limit,
            offset=offset
        )

        if refills is None:
            raise HTTPException(
                status_code=404,
                detail="Tank not found."
            )

        return refills

    except HTTPException:
        raise

    except Exception as exc:
        logger.exception("Failed to retrieve tank refills")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve tank refills."
        ) from exc


@router.get(
    "/refills",
    response_model=list[RefillHistorySummary]
)
def dashboard_refills(
    community_id: UUID | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    client=Depends(require_community_membership)
):
    try:
        return get_refills(
            client,
            community_id=community_id,
            limit=limit,
            offset=offset
        )

    except Exception as exc:
        logger.exception("Failed to retrieve refill history")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve refill history."
        ) from exc
