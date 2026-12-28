
from datetime import datetime, timedelta, timezone

from backend.sensor_health_engine import evaluate_sensor_health


NOW = datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc)


def make_sensor(seconds_ago=0, active=True):
    return {
        "id": "test-sensor-001",
        "name": "Test Sensor",
        "is_active": active,
        "last_seen_at": (
            NOW - timedelta(seconds=seconds_ago)
        ).isoformat()
    }


def test_online_sensor():
    result = evaluate_sensor_health(
        make_sensor(10), NOW
    )

    assert result["status"] == "online"
    assert result["is_offline"] is False


def test_offline_sensor():
    result = evaluate_sensor_health(
        make_sensor(120), NOW
    )

    assert result["status"] == "offline"
    assert result["is_offline"] is True


def test_exact_timeout_boundary():
    result = evaluate_sensor_health(
        make_sensor(60), NOW
    )

    assert result["status"] == "online"


def test_above_timeout_boundary():
    result = evaluate_sensor_health(
        make_sensor(61), NOW
    )

    assert result["status"] == "offline"


def test_disabled_sensor():
    result = evaluate_sensor_health(
        make_sensor(120, active=False), NOW
    )

    assert result["status"] == "disabled"
    assert result["is_offline"] is False


def test_sensor_awaiting_data():
    sensor = make_sensor()
    sensor["last_seen_at"] = None

    result = evaluate_sensor_health(sensor, NOW)

    assert result["status"] == "awaiting_data"
    assert result["is_offline"] is False


def test_future_timestamp():
    result = evaluate_sensor_health(
        make_sensor(-30), NOW
    )

    assert result["status"] == "invalid_timestamp"


def test_invalid_timestamp():
    sensor = make_sensor()
    sensor["last_seen_at"] = "invalid"

    result = evaluate_sensor_health(sensor, NOW)

    assert result["status"] == "invalid_timestamp"


def test_missing_timezone():
    sensor = make_sensor()
    sensor["last_seen_at"] = "2026-01-01T11:59:50"

    result = evaluate_sensor_health(sensor, NOW)

    assert result["status"] == "invalid_timestamp"


def test_sensor_reconnection():
    sensor = make_sensor(120)

    before = evaluate_sensor_health(sensor, NOW)

    assert before["status"] == "offline"

    sensor["last_seen_at"] = NOW.isoformat()

    after = evaluate_sensor_health(sensor, NOW)

    assert after["status"] == "online"
    assert after["is_offline"] is False
