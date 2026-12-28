
from datetime import datetime, timedelta, timezone

from backend.prediction_engine import predict_depletion


def make_readings(levels):
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)

    return [
        {
            "water_level_percent": level,
            "recorded_at": (
                start + timedelta(seconds=i * 10)
            ).isoformat()
        }
        for i, level in enumerate(levels)
    ]


def test_normal_consumption():
    readings = make_readings([90, 89, 88, 87, 86])
    result = predict_depletion(readings, 5000)

    assert result["remaining_litres"] == 4300
    assert result["consumption_litres_per_hour"] == 18000
    assert result["estimated_hours_remaining"] == 0.2389


def test_stable_water():
    readings = make_readings([80, 80, 80, 80, 80])
    result = predict_depletion(readings, 5000)

    assert result["consumption_litres_per_hour"] == 0
    assert result["estimated_hours_remaining"] is None


def test_refill():
    readings = make_readings([40, 39, 38, 60, 80])
    result = predict_depletion(readings, 5000)

    assert result["remaining_litres"] == 4000
    assert result["estimated_hours_remaining"] is None


def test_insufficient_readings():
    readings = make_readings([90, 89])
    result = predict_depletion(readings, 5000)

    assert result["remaining_litres"] == 4450
    assert result["estimated_hours_remaining"] is None


def test_empty_tank():
    readings = make_readings([4, 3, 2, 1, 0])
    result = predict_depletion(readings, 5000)

    assert result["remaining_litres"] == 0
    assert result["estimated_hours_remaining"] == 0


def test_no_readings():
    assert predict_depletion([], 5000) is None
