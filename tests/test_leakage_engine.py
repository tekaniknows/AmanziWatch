
from datetime import datetime, timedelta, timezone

from backend.leakage_engine import detect_potential_leak


def make_readings(levels, interval=10):
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)

    return [
        {
            "water_level_percent": level,
            "recorded_at": (
                start + timedelta(seconds=i * interval)
            ).isoformat()
        }
        for i, level in enumerate(levels)
    ]


def test_normal_consumption():
    readings = make_readings([90, 89, 88, 87, 86, 85])
    result = detect_potential_leak(readings)

    assert result["potential_leak"] is False
    assert result["loss_percent_per_minute"] == 6


def test_peak_consumption():
    readings = make_readings([90, 88, 86, 84, 82, 80])
    result = detect_potential_leak(readings)

    assert result["potential_leak"] is False


def test_water_leakage():
    readings = make_readings([90, 86, 82, 78, 74, 70])
    result = detect_potential_leak(readings)

    assert result["potential_leak"] is True
    assert result["loss_percent_per_minute"] == 24
    assert result["abnormal_intervals"] == 5


def test_stable_water():
    readings = make_readings([80, 80, 80, 80, 80, 80])
    result = detect_potential_leak(readings)

    assert result["potential_leak"] is False


def test_tank_refill():
    readings = make_readings([40, 45, 50, 55, 60, 65])

    assert detect_potential_leak(readings) is None


def test_insufficient_readings():
    readings = make_readings([90, 86, 82])

    assert detect_potential_leak(readings) is None


def test_sensor_interruption():
    readings = make_readings(
        [90, 86, 82, 78, 74, 70],
        interval=60
    )

    assert detect_potential_leak(readings) is None


def test_single_abnormal_reading():
    readings = make_readings([90, 89, 85, 84, 83, 82])
    result = detect_potential_leak(readings)

    assert result["potential_leak"] is False


def test_leakage_threshold():
    readings = make_readings([90, 87, 84, 81, 78, 75])
    result = detect_potential_leak(readings)

    assert result["potential_leak"] is True
    assert result["loss_percent_per_minute"] == 18
