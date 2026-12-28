
from datetime import datetime, timedelta
from statistics import linear_regression
from math import isfinite

MODEL_VERSION = "baseline-linear-v1"
MIN_READINGS = 5


def predict_depletion(readings, capacity_litres):
    capacity = float(capacity_litres)

    if not isfinite(capacity) or capacity <= 0:
        raise ValueError("Invalid tank capacity.")

    if not readings:
        return None

    readings = sorted(
        readings,
        key=lambda r: datetime.fromisoformat(
            r["recorded_at"].replace("Z", "+00:00")
        )
    )

    # Use recent readings only.
    readings = readings[-20:]

    # Exclude history before a significant refill
    # or a long interruption in reporting.
    start_index = 0

    for i in range(1, len(readings)):
        previous = float(
            readings[i - 1]["water_level_percent"]
        )
        current = float(
            readings[i]["water_level_percent"]
        )

        previous_time = datetime.fromisoformat(
            readings[i - 1]["recorded_at"].replace("Z", "+00:00")
        )
        current_time = datetime.fromisoformat(
            readings[i]["recorded_at"].replace("Z", "+00:00")
        )

        gap = (current_time - previous_time).total_seconds()

        if current - previous >= 3 or gap > 60:
            start_index = i

    readings = readings[start_index:]

    latest = readings[-1]
    level = float(latest["water_level_percent"])

    latest_time = datetime.fromisoformat(
        latest["recorded_at"].replace("Z", "+00:00")
    )

    remaining_litres = capacity * level / 100

    result = {
        "water_level_percent": level,
        "remaining_litres": round(remaining_litres, 2),
        "consumption_litres_per_hour": None,
        "estimated_hours_remaining": None,
        "predicted_empty_at": None,
        "model_version": MODEL_VERSION
    }

    if level == 0:
        result["estimated_hours_remaining"] = 0
        result["predicted_empty_at"] = latest_time.isoformat()
        return result

    if len(readings) < MIN_READINGS:
        return result

    start_time = datetime.fromisoformat(
        readings[0]["recorded_at"].replace("Z", "+00:00")
    )

    times = []
    volumes = []

    for reading in readings:
        timestamp = datetime.fromisoformat(
            reading["recorded_at"].replace("Z", "+00:00")
        )

        elapsed_hours = (
            timestamp - start_time
        ).total_seconds() / 3600

        volume = (
            float(reading["water_level_percent"])
            / 100
            * capacity
        )

        times.append(elapsed_hours)
        volumes.append(volume)

    if len(set(times)) < 2:
        return result

    slope, intercept = linear_regression(times, volumes)

    consumption_rate = max(0, -slope)

    result["consumption_litres_per_hour"] = round(
        consumption_rate, 2
    )

    # Do not forecast depletion during stable
    # or increasing water levels.
    if consumption_rate < 0.01:
        return result

    hours_remaining = remaining_litres / consumption_rate

    predicted_empty_at = latest_time + timedelta(
        hours=hours_remaining
    )

    result["estimated_hours_remaining"] = round(
        hours_remaining, 4
    )

    result["predicted_empty_at"] = (
        predicted_empty_at.isoformat()
    )

    return result
