
from datetime import datetime, timezone


OFFLINE_THRESHOLD_SECONDS = 60


def evaluate_sensor_health(sensor, now=None):
    if now is None:
        now = datetime.now(timezone.utc)

    result = {
        "sensor_id": sensor["id"],
        "sensor_name": sensor["name"],
        "status": None,
        "seconds_since_last_seen": None,
        "is_offline": False
    }

    # Ignore manually disabled sensors.
    if not sensor["is_active"]:
        result["status"] = "disabled"
        return result

    # Sensor has never transmitted.
    if sensor["last_seen_at"] is None:
        result["status"] = "awaiting_data"
        return result

    # Convert the stored heartbeat timestamp.
    try:
        last_seen = datetime.fromisoformat(
            sensor["last_seen_at"].replace(
                "Z", "+00:00"
            )
        )

        if last_seen.tzinfo is None:
            result["status"] = "invalid_timestamp"
            return result

        elapsed_seconds = (
            now - last_seen
        ).total_seconds()

    except (ValueError, TypeError, AttributeError):
        result["status"] = "invalid_timestamp"
        return result

    # Reject future timestamps.
    if elapsed_seconds < 0:
        result["status"] = "invalid_timestamp"
        return result

    result["seconds_since_last_seen"] = round(
        elapsed_seconds, 2
    )

    # Determine sensor connectivity.
    if elapsed_seconds > OFFLINE_THRESHOLD_SECONDS:
        result["status"] = "offline"
        result["is_offline"] = True
    else:
        result["status"] = "online"

    return result
