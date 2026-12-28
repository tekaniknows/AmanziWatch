
from datetime import datetime, timezone

from backend.database import supabase
from backend.prediction_engine import predict_depletion


def generate_tank_prediction(tank_id):
    # Retrieve tank information.
    tank_response = (
        supabase.table("tanks")
        .select("*")
        .eq("id", tank_id)
        .execute()
    )

    if not tank_response.data:
        return None

    tank = tank_response.data[0]

    # Retrieve active sensors for this tank.
    sensor_response = (
        supabase.table("sensors")
        .select("id, last_seen_at")
        .eq("tank_id", tank_id)
        .eq("is_active", True)
        .order("last_seen_at", desc=True, nullsfirst=False)
        .limit(1)
        .execute()
    )

    if not sensor_response.data:
        return None

    sensor_id = sensor_response.data[0]["id"]

    # Retrieve the latest 20 sensor readings.
    readings_response = (
        supabase.table("sensor_readings")
        .select("water_level_percent, recorded_at")
        .eq("sensor_id", sensor_id)
        .order("recorded_at", desc=True)
        .limit(20)
        .execute()
    )

    # Ensure sensor readings exist.
    if not readings_response.data:
        return None

    # Reject stale sensor readings.
    latest_reading = readings_response.data[0]

    latest_time = datetime.fromisoformat(
        latest_reading["recorded_at"].replace("Z", "+00:00")
    )

    reading_age = (
        datetime.now(timezone.utc) - latest_time
    ).total_seconds()

    if reading_age > 60 or reading_age < 0:
        return None

    # Generate prediction.
    prediction = predict_depletion(
        readings_response.data,
        tank["capacity_litres"]
    )

    if prediction is None:
        return None

    prediction["tank_id"] = tank_id

    # Save prediction to Supabase.
    response = (
        supabase.table("predictions")
        .insert(prediction)
        .execute()
    )

    return response.data[0] if response.data else None


def generate_all_predictions():
    response = (
        supabase.table("tanks")
        .select("id")
        .execute()
    )

    predictions = []

    for tank in response.data:
        prediction = generate_tank_prediction(tank["id"])

        if prediction is not None:
            predictions.append(prediction)

    return predictions
