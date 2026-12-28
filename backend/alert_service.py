
from datetime import datetime, timezone

from postgrest.exceptions import APIError

from backend.database import supabase
from backend.alert_engine import evaluate_water_alerts
from backend.prediction_service import generate_all_predictions


WATER_ALERT_TYPES = {
    "low_water",
    "critical_water",
    "predicted_shortage"
}


def sync_water_alerts(prediction, tank):
    required_alerts = evaluate_water_alerts(
        prediction, tank
    )

    required_types = {
        alert["alert_type"]
        for alert in required_alerts
    }

    # Retrieve unresolved alerts.
    response = (
        supabase.table("alerts")
        .select("*")
        .eq("tank_id", tank["id"])
        .in_("status", ["active", "acknowledged"])
        .execute()
    )

    existing_alerts = {
        alert["alert_type"]: alert
        for alert in response.data
    }

    summary = {
        "tank_name": tank["name"],
        "created": [],
        "retained": [],
        "resolved": []
    }

    # Create new alerts or retain existing ones.
    for alert in required_alerts:
        alert_type = alert["alert_type"]

        if alert_type in existing_alerts:
            summary["retained"].append(alert_type)
            continue

        try:
            supabase.table("alerts").insert(
                alert
            ).execute()

            summary["created"].append(alert_type)

        except APIError as error:
            # Handle concurrent duplicate inserts.
            if error.code == "23505":
                summary["retained"].append(alert_type)
            else:
                raise

    # Resolve alerts when recovery is confirmed.
    for alert_type, alert in existing_alerts.items():

        if alert_type not in WATER_ALERT_TYPES:
            continue

        if alert_type in required_types:
            continue

        # Resolve shortage only when recovery is supported.
        if alert_type == "predicted_shortage":
            hours = prediction.get(
                "estimated_hours_remaining"
            )

            consumption = prediction.get(
                "consumption_litres_per_hour"
            )

            level = float(
                prediction["water_level_percent"]
            )

            low_threshold = float(
                tank["low_level_threshold"]
            )

            if hours is None:
                recovery_confirmed = (
                    consumption is not None
                    and float(consumption) == 0
                    and level > max(low_threshold, 10)
                )

                if not recovery_confirmed:
                    summary["retained"].append(alert_type)
                    continue

        # Update the alert status.
        result = (
            supabase.table("alerts")
            .update({
                "status": "resolved",
                "resolved_at": datetime.now(
                    timezone.utc
                ).isoformat()
            })
            .eq("id", alert["id"])
            .in_("status", ["active", "acknowledged"])
            .execute()
        )

        if result.data:
            summary["resolved"].append(alert_type)

    return summary


def run_water_alert_cycle():
    predictions = generate_all_predictions()

    results = []

    for prediction in predictions:
        response = (
            supabase.table("tanks")
            .select("*")
            .eq("id", prediction["tank_id"])
            .execute()
        )

        if not response.data:
            continue

        tank = response.data[0]

        result = sync_water_alerts(
            prediction, tank
        )

        results.append(result)

    return results
