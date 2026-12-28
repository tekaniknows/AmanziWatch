
from datetime import datetime, timezone

from postgrest.exceptions import APIError

from backend.database import supabase
from backend.sensor_health_engine import evaluate_sensor_health


def check_tank_sensor_health(tank):
    now = datetime.now(timezone.utc)

    response = (
        supabase.table("sensors")
        .select("id, name, is_active, last_seen_at")
        .eq("tank_id", tank["id"])
        .execute()
    )

    sensor_results = [
        evaluate_sensor_health(sensor, now)
        for sensor in response.data
    ]

    active_sensors = [
        sensor for sensor in sensor_results
        if sensor["status"] != "disabled"
    ]

    offline_sensors = [
        sensor for sensor in active_sensors
        if sensor["is_offline"]
    ]

    summary = {
        "tank_name": tank["name"],
        "active_sensors": len(active_sensors),
        "offline_sensors": len(offline_sensors),
        "sensors": sensor_results,
        "status": None
    }

    # Retrieve existing unresolved offline alerts.
    response = (
        supabase.table("alerts")
        .select("id, status, message")
        .eq("tank_id", tank["id"])
        .eq("alert_type", "sensor_offline")
        .in_("status", ["active", "acknowledged"])
        .execute()
    )

    existing_alert = (
        response.data[0]
        if response.data else None
    )

    # Create or retain an offline alert.
    if offline_sensors:
        sensor_names = ", ".join(
            sensor["sensor_name"]
            for sensor in offline_sensors
        )

        message = (
            f"{tank['name']} has offline sensors: "
            f"{sensor_names}. "
            "Water monitoring may be unreliable."
        )

        if existing_alert:
            if existing_alert["message"] != message:
                (
                    supabase.table("alerts")
                    .update({"message": message})
                    .eq("id", existing_alert["id"])
                    .in_("status", ["active", "acknowledged"])
                    .execute()
                )

            summary["status"] = "alert_retained"
            return summary

        try:
            (
                supabase.table("alerts")
                .insert({
                    "tank_id": tank["id"],
                    "alert_type": "sensor_offline",
                    "severity": "warning",
                    "message": message,
                    "status": "active"
                })
                .execute()
            )

            summary["status"] = "alert_created"

        except APIError as error:
            if error.code == "23505":
                summary["status"] = "alert_retained"
            else:
                raise

        return summary

    # No active sensors means recovery cannot
    # be confirmed.
    if not active_sensors:
        summary["status"] = "no_active_sensors"
        return summary

    # Resolve only when every active sensor
    # is confirmed online.
    all_online = all(
        sensor["status"] == "online"
        for sensor in active_sensors
    )

    if not all_online:
        summary["status"] = "health_unconfirmed"
        return summary

    if existing_alert:
        result = (
            supabase.table("alerts")
            .update({
                "status": "resolved",
                "resolved_at": now.isoformat()
            })
            .eq("id", existing_alert["id"])
            .in_("status", ["active", "acknowledged"])
            .execute()
        )

        summary["status"] = (
            "alert_resolved"
            if result.data else "alert_changed"
        )

    else:
        summary["status"] = "healthy"

    return summary


def run_sensor_health_cycle():
    response = (
        supabase.table("tanks")
        .select("id, name")
        .execute()
    )

    results = []

    for tank in response.data:
        results.append(
            check_tank_sensor_health(tank)
        )

    return results
