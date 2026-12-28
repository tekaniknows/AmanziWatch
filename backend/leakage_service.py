
from datetime import datetime, timezone

from postgrest.exceptions import APIError

from backend.database import supabase
from backend.leakage_engine import detect_potential_leak


def check_tank_leakage(tank):
    summary = {
        "tank_name": tank["name"],
        "status": "insufficient_data"
    }

    # Retrieve the most recently active sensor.
    sensors = (
        supabase.table("sensors")
        .select("id, last_seen_at")
        .eq("tank_id", tank["id"])
        .eq("is_active", True)
        .order("last_seen_at", desc=True, nullsfirst=False)
        .limit(1)
        .execute()
    )

    if not sensors.data:
        return summary

    sensor_id = sensors.data[0]["id"]

    # Retrieve recent sensor readings.
    readings = (
        supabase.table("sensor_readings")
        .select("water_level_percent, recorded_at")
        .eq("sensor_id", sensor_id)
        .order("recorded_at", desc=True)
        .limit(6)
        .execute()
    )

    if not readings.data:
        return summary

    # Reject stale readings.
    latest_time = datetime.fromisoformat(
        readings.data[0]["recorded_at"].replace(
            "Z", "+00:00"
        )
    )

    reading_age = (
        datetime.now(timezone.utc) - latest_time
    ).total_seconds()

    if reading_age > 60 or reading_age < 0:
        summary["status"] = "stale_readings"
        return summary

    # Evaluate potential leakage.
    detection = detect_potential_leak(readings.data)

    if detection is None:
        return summary

    summary.update(detection)

    # Retrieve existing unresolved leakage alerts.
    existing = (
        supabase.table("alerts")
        .select("id, status")
        .eq("tank_id", tank["id"])
        .eq("alert_type", "potential_leak")
        .in_("status", ["active", "acknowledged"])
        .execute()
    )

    if detection["potential_leak"]:

        if existing.data:
            summary["status"] = "alert_retained"
            return summary

        rate = detection["loss_percent_per_minute"]

        alert = {
            "tank_id": tank["id"],
            "alert_type": "potential_leak",
            "severity": "warning",
            "status": "active",
            "message": (
                f"{tank['name']} is experiencing abnormal "
                f"water loss of approximately {rate} "
                "percentage points per minute. "
                "Potential leakage detected."
            )
        }

        try:
            supabase.table("alerts").insert(
                alert
            ).execute()

            summary["status"] = "alert_created"

        except APIError as error:
            if error.code == "23505":
                summary["status"] = "alert_retained"
            else:
                raise

    elif existing.data:

        # Require a fully normal observation window
        # before resolving a potential leakage alert.
        if detection["abnormal_intervals"] > 0:
            summary["status"] = "alert_retained"
            return summary

        result = (
            supabase.table("alerts")
            .update({
                "status": "resolved",
                "resolved_at": datetime.now(
                    timezone.utc
                ).isoformat()
            })
            .eq("id", existing.data[0]["id"])
            .in_("status", ["active", "acknowledged"])
            .execute()
        )

        summary["status"] = (
            "alert_resolved"
            if result.data
            else "alert_already_closed"
        )

    else:
        summary["status"] = "normal"

    return summary


def run_leakage_cycle():
    response = (
        supabase.table("tanks")
        .select("id, name")
        .execute()
    )

    results = []

    for tank in response.data:
        results.append(check_tank_leakage(tank))

    return results
