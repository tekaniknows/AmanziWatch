
from backend.alert_engine import evaluate_water_alerts


TANK = {
    "id": "test-tank-001",
    "name": "Test Tank",
    "low_level_threshold": 20
}


def get_alert_types(level, hours=None):
    prediction = {
        "water_level_percent": level,
        "estimated_hours_remaining": hours
    }

    alerts = evaluate_water_alerts(prediction, TANK)

    return [alert["alert_type"] for alert in alerts]


def test_normal_water():
    assert get_alert_types(80, 48) == []


def test_low_water():
    assert get_alert_types(15) == ["low_water"]


def test_critical_water():
    assert get_alert_types(5) == ["critical_water"]


def test_predicted_shortage():
    assert get_alert_types(70, 12) == [
        "predicted_shortage"
    ]


def test_combined_alerts():
    assert get_alert_types(15, 6) == [
        "low_water",
        "predicted_shortage"
    ]


def test_empty_tank():
    assert get_alert_types(0, 0) == [
        "critical_water"
    ]


def test_low_water_boundary():
    assert get_alert_types(20) == ["low_water"]


def test_critical_water_boundary():
    assert get_alert_types(10) == ["critical_water"]


def test_shortage_boundary():
    assert get_alert_types(80, 24) == [
        "predicted_shortage"
    ]


def test_missing_forecast():
    assert get_alert_types(80, None) == []
