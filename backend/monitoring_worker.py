
import logging
import time

from backend.alert_service import run_water_alert_cycle
from backend.leakage_service import run_leakage_cycle
from backend.sensor_health_service import run_sensor_health_cycle


MONITORING_INTERVAL_SECONDS = 30

logger = logging.getLogger("amanziwatch.monitoring")


def run_monitoring_cycle():
    services = [
        ("Water predictions and alerts", run_water_alert_cycle),
        ("Leakage detection", run_leakage_cycle),
        ("Sensor health", run_sensor_health_cycle)
    ]

    results = {}

    for service_name, service_function in services:
        try:
            result = service_function()

            results[service_name] = {
                "success": True,
                "results": result
            }

            logger.info(
                "%s completed successfully",
                service_name
            )

        except Exception:
            results[service_name] = {
                "success": False
            }

            logger.exception(
                "%s failed",
                service_name
            )

    return results


def start_monitoring():
    logger.info("AmanziWatch monitoring worker started")

    logger.info(
        "Monitoring interval: %s seconds",
        MONITORING_INTERVAL_SECONDS
    )

    try:
        while True:
            started_at = time.monotonic()

            run_monitoring_cycle()

            elapsed = time.monotonic() - started_at

            sleep_seconds = max(
                0,
                MONITORING_INTERVAL_SECONDS - elapsed
            )

            time.sleep(sleep_seconds)

    except KeyboardInterrupt:
        logger.info(
            "AmanziWatch monitoring worker stopped"
        )


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s"
    )

    start_monitoring()
