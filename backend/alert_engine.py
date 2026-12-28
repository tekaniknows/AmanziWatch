
CRITICAL_WATER_THRESHOLD = 10
SHORTAGE_WARNING_HOURS = 24


def evaluate_water_alerts(prediction, tank):
    alerts = []

    level = float(prediction["water_level_percent"])
    tank_name = tank["name"]
    tank_id = tank["id"]

    low_threshold = float(
        tank["low_level_threshold"]
    )

    hours_remaining = prediction.get(
        "estimated_hours_remaining"
    )

    # Critical water alert.
    if level <= CRITICAL_WATER_THRESHOLD:
        alerts.append({
            "tank_id": tank_id,
            "alert_type": "critical_water",
            "severity": "critical",
            "message": (
                f"{tank_name} has reached a critical "
                f"water level of {level:.2f}%."
            )
        })

    # Low water alert.
    elif level <= low_threshold:
        alerts.append({
            "tank_id": tank_id,
            "alert_type": "low_water",
            "severity": "warning",
            "message": (
                f"{tank_name} water level is low "
                f"at {level:.2f}%."
            )
        })

    # Predicted shortage alert.
    if hours_remaining is not None:
        hours_remaining = float(hours_remaining)

        if 0 < hours_remaining <= SHORTAGE_WARNING_HOURS:
            alerts.append({
                "tank_id": tank_id,
                "alert_type": "predicted_shortage",
                "severity": "warning",
                "message": (
                    f"{tank_name} may run out of water "
                    f"in approximately "
                    f"{hours_remaining:.2f} hours."
                )
            })

    return alerts
