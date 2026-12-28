
from datetime import datetime, timezone


from backend.sensor_health_engine import evaluate_sensor_health
from backend.alert_engine import CRITICAL_WATER_THRESHOLD


def classify_water_status(
    water_level,
    low_threshold,
    reading_is_fresh
):
    if water_level is None:
        return "unknown"

    if not reading_is_fresh:
        return "stale"

    if water_level <= CRITICAL_WATER_THRESHOLD:
        return "critical"

    if water_level <= low_threshold:
        return "low"

    return "normal"


def get_dashboard_overview(client):
    now = datetime.now(timezone.utc)

    communities = (
        client.table("communities")
        .select("id", count="exact")
        .limit(1)
        .execute()
    )

    tanks = (
        client.table("tanks")
        .select("id, name, capacity_litres")
        .execute()
    ).data

    sensors = (
        client.table("sensors")
        .select("id, name, is_active, last_seen_at")
        .execute()
    ).data

    alerts = (
        client.table("alerts")
        .select("id, severity, alert_type")
        .in_("status", ["active", "acknowledged"])
        .execute()
    ).data

    sensor_health = [
        evaluate_sensor_health(sensor, now)
        for sensor in sensors
    ]

    total_capacity = sum(
        float(tank["capacity_litres"])
        for tank in tanks
    )

    online_sensors = sum(
        sensor["status"] == "online"
        for sensor in sensor_health
    )

    offline_sensors = sum(
        sensor["status"] == "offline"
        for sensor in sensor_health
    )

    critical_alerts = sum(
        alert["severity"] == "critical"
        for alert in alerts
    )

    warning_alerts = sum(
        alert["severity"] == "warning"
        for alert in alerts
    )

    return {
        "total_communities": communities.count,
        "total_tanks": len(tanks),
        "total_capacity_litres": total_capacity,
        "total_sensors": len(sensors),
        "online_sensors": online_sensors,
        "offline_sensors": offline_sensors,
        "other_sensor_statuses": (
            len(sensors)
            - online_sensors
            - offline_sensors
        ),
        "active_alerts": len(alerts),
        "critical_alerts": critical_alerts,
        "warning_alerts": warning_alerts,
        "updated_at": now.isoformat()
    }


def get_communities(client):
    communities = (
        client.table("communities")
        .select("id, name, province, location, created_at")
        .order("name")
        .execute()
    ).data

    tanks = (
        client.table("tanks")
        .select("id, community_id, capacity_litres")
        .execute()
    ).data

    results = []

    for community in communities:
        community_tanks = [
            tank for tank in tanks
            if tank["community_id"] == community["id"]
        ]

        total_capacity = sum(
            float(tank["capacity_litres"])
            for tank in community_tanks
        )

        results.append({
            "id": community["id"],
            "name": community["name"],
            "province": community["province"],
            "location": community["location"],
            "total_tanks": len(community_tanks),
            "total_capacity_litres": total_capacity,
            "created_at": community["created_at"]
        })

    return results


def get_tanks(client, community_id=None, tank_id=None):
    query = client.table("tanks").select(
        "id, community_id, name, capacity_litres, "
        "location, low_level_threshold, created_at"
    )

    if community_id is not None:
        query = query.eq(
            "community_id", str(community_id)
        )

    if tank_id is not None:
        query = query.eq(
            "id", str(tank_id)
        )

    tanks = query.order("name").execute().data

    if not tanks:
        return []

    community_ids = list({
        tank["community_id"]
        for tank in tanks
    })

    communities = (
        client.table("communities")
        .select("id, name, province")
        .in_("id", community_ids)
        .execute()
    ).data

    community_map = {
        community["id"]: community
        for community in communities
    }

    results = []

    for tank in tanks:
        current_tank_id = tank["id"]
        capacity = float(tank["capacity_litres"])
        threshold = float(tank["low_level_threshold"])

        community = community_map.get(
            tank["community_id"], {}
        )

        sensors = (
            client.table("sensors")
            .select("id, name, is_active, last_seen_at")
            .eq("tank_id", current_tank_id)
            .execute()
        ).data

        active_sensor_ids = [
            sensor["id"]
            for sensor in sensors
            if sensor["is_active"]
        ]

        latest_reading = None

        if active_sensor_ids:
            readings = (
                client.table("sensor_readings")
                .select(
                    "sensor_id, water_level_percent, "
                    "recorded_at"
                )
                .in_("sensor_id", active_sensor_ids)
                .order("recorded_at", desc=True)
                .order("id", desc=True)
                .limit(1)
                .execute()
            ).data

            if readings:
                latest_reading = readings[0]

        predictions = (
            client.table("predictions")
            .select("*")
            .eq("tank_id", current_tank_id)
            .order("created_at", desc=True)
            .order("id", desc=True)
            .limit(1)
            .execute()
        ).data

        prediction = (
            predictions[0]
            if predictions else None
        )

        alerts = (
            client.table("alerts")
            .select("id, alert_type, severity, status")
            .eq("tank_id", current_tank_id)
            .in_("status", ["active", "acknowledged"])
            .execute()
        ).data

        now = datetime.now(timezone.utc)

        health = [
            evaluate_sensor_health(sensor, now)
            for sensor in sensors
        ]

        online_sensors = sum(
            sensor["status"] == "online"
            for sensor in health
        )

        offline_sensors = sum(
            sensor["status"] == "offline"
            for sensor in health
        )

        water_level = None
        remaining_litres = None
        last_reading_at = None
        reading_is_fresh = False

        if latest_reading:
            water_level = float(
                latest_reading["water_level_percent"]
            )

            remaining_litres = round(
                capacity * water_level / 100, 2
            )

            last_reading_at = latest_reading["recorded_at"]

            recorded_at = datetime.fromisoformat(
                last_reading_at.replace("Z", "+00:00")
            )

            reading_age = (
                now - recorded_at
            ).total_seconds()

            reading_is_fresh = (
                0 <= reading_age <= 60
            )

        water_status = classify_water_status(
            water_level,
            threshold,
            reading_is_fresh
        )

        prediction_is_fresh = False

        if prediction and reading_is_fresh:
            prediction_time = datetime.fromisoformat(
                prediction["created_at"].replace(
                    "Z", "+00:00"
                )
            )

            prediction_age = (
                now - prediction_time
            ).total_seconds()

            prediction_is_fresh = (
                0 <= prediction_age <= 60
            )

        current_prediction = (
            prediction if prediction_is_fresh else None
        )

        results.append({
            "id": current_tank_id,
            "community_id": tank["community_id"],
            "community_name": community.get("name"),
            "province": community.get("province"),
            "name": tank["name"],
            "location": tank["location"],
            "capacity_litres": capacity,
            "low_level_threshold": threshold,
            "water_level_percent": water_level,
            "remaining_litres": remaining_litres,
            "water_status": water_status,
            "last_reading_at": last_reading_at,
            "reading_is_fresh": reading_is_fresh,
            "total_sensors": len(sensors),
            "online_sensors": online_sensors,
            "offline_sensors": offline_sensors,
            "prediction_is_fresh": prediction_is_fresh,
            "latest_prediction": current_prediction,
            "active_alerts": len(alerts),
            "critical_alerts": sum(
                alert["severity"] == "critical"
                for alert in alerts
            ),
            "warning_alerts": sum(
                alert["severity"] == "warning"
                for alert in alerts
            ),
            "created_at": tank["created_at"],
            "updated_at": now.isoformat()
        })

    return results


def get_tank_details(client, tank_id):
    tanks = get_tanks(client, tank_id=tank_id)

    return tanks[0] if tanks else None


def get_alerts(
    client,
    status=None,
    severity=None,
    community_id=None,
    limit=50,
    offset=0
):
    tanks_query = client.table("tanks").select(
        "id, name, community_id"
    )

    if community_id is not None:
        tanks_query = tanks_query.eq(
            "community_id", str(community_id)
        )

    tanks = tanks_query.execute().data

    if not tanks:
        return []

    tank_map = {
        tank["id"]: tank
        for tank in tanks
    }

    communities = (
        client.table("communities")
        .select("id, name, province")
        .execute()
    ).data

    community_map = {
        community["id"]: community
        for community in communities
    }

    query = (
        client.table("alerts")
        .select(
            "id, tank_id, alert_type, severity, "
            "message, status, acknowledged_by, "
            "acknowledged_at, resolved_at, created_at"
        )
        .in_("tank_id", list(tank_map.keys()))
    )

    if status is not None:
        query = query.eq("status", status)

    if severity is not None:
        query = query.eq("severity", severity)

    alerts = (
        query
        .order("created_at", desc=True)
        .order("id", desc=True)
        .range(offset, offset + limit - 1)
        .execute()
    ).data

    results = []

    for alert in alerts:
        tank = tank_map[alert["tank_id"]]

        community = community_map.get(
            tank["community_id"], {}
        )

        results.append({
            "id": alert["id"],
            "tank_id": alert["tank_id"],
            "tank_name": tank["name"],
            "community_id": tank["community_id"],
            "community_name": community.get("name"),
            "province": community.get("province"),
            "alert_type": alert["alert_type"],
            "severity": alert["severity"],
            "message": alert["message"],
            "status": alert["status"],
            "acknowledged_by": alert["acknowledged_by"],
            "acknowledged_at": alert["acknowledged_at"],
            "resolved_at": alert["resolved_at"],
            "created_at": alert["created_at"]
        })

    return results


def get_tank_readings(client, tank_id, limit=200):
    tanks = (
        client.table("tanks")
        .select("id, capacity_litres")
        .eq("id", str(tank_id))
        .limit(1)
        .execute()
    ).data

    if not tanks:
        return None

    capacity = float(tanks[0]["capacity_litres"])

    sensors = (
        client.table("sensors")
        .select("id")
        .eq("tank_id", str(tank_id))
        .execute()
    ).data

    sensor_ids = [
        sensor["id"]
        for sensor in sensors
    ]

    if not sensor_ids:
        return []

    readings = (
        client.table("sensor_readings")
        .select(
            "id, sensor_id, water_level_percent, recorded_at"
        )
        .in_("sensor_id", sensor_ids)
        .order("recorded_at", desc=True)
        .order("id", desc=True)
        .limit(limit)
        .execute()
    ).data

    return [
        {
            "id": reading["id"],
            "sensor_id": reading["sensor_id"],
            "tank_id": str(tank_id),
            "water_level_percent": float(
                reading["water_level_percent"]
            ),
            "remaining_litres": round(
                capacity * float(
                    reading["water_level_percent"]
                ) / 100, 2
            ),
            "recorded_at": reading["recorded_at"]
        }
        for reading in reversed(readings)
    ]



def get_refills(
    client,
    tank_id=None,
    community_id=None,
    limit=50,
    offset=0
):
    tanks_query = client.table("tanks").select(
        "id, name, community_id"
    )

    if tank_id is not None:
        tanks_query = tanks_query.eq(
            "id", str(tank_id)
        )

    if community_id is not None:
        tanks_query = tanks_query.eq(
            "community_id", str(community_id)
        )

    tanks = tanks_query.execute().data

    if not tanks:
        return None if tank_id is not None else []

    tank_map = {
        tank["id"]: tank
        for tank in tanks
    }

    communities = (
        client.table("communities")
        .select("id, name, province")
        .execute()
    ).data

    community_map = {
        community["id"]: community
        for community in communities
    }

    refills = (
        client.table("refill_events")
        .select(
            "id, tank_id, previous_level_percent, "
            "new_level_percent, estimated_litres_added, "
            "detection_method, recorded_by, notes, "
            "refilled_at, created_at"
        )
        .in_("tank_id", list(tank_map.keys()))
        .order("refilled_at", desc=True)
        .order("id", desc=True)
        .range(offset, offset + limit - 1)
        .execute()
    ).data

    results = []

    for refill in refills:
        tank = tank_map[refill["tank_id"]]

        community = community_map.get(
            tank["community_id"], {}
        )

        results.append({
            **refill,
            "tank_name": tank["name"],
            "community_id": tank["community_id"],
            "community_name": community.get("name"),
            "province": community.get("province")
        })

    return results


def record_tank_refill(
    client,
    tank_id,
    previous_level_percent,
    new_level_percent,
    notes=None
):
    result = client.rpc(
        "record_refill",
        {
            "p_tank_id": str(tank_id),
            "p_previous_level_percent": previous_level_percent,
            "p_new_level_percent": new_level_percent,
            "p_notes": notes
        }
    ).execute()

    return result.data
