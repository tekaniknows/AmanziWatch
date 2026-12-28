
from datetime import datetime
from statistics import median


MIN_INTERVALS = 5
LEAK_THRESHOLD_PERCENT_PER_MINUTE = 18
MAX_READING_GAP_SECONDS = 30


def detect_potential_leak(readings):
    if len(readings) < MIN_INTERVALS + 1:
        return None

    readings = sorted(
        readings,
        key=lambda r: datetime.fromisoformat(
            r["recorded_at"].replace("Z", "+00:00")
        )
    )

    readings = readings[-(MIN_INTERVALS + 1):]

    loss_rates = []

    for previous, current in zip(
        readings, readings[1:]
    ):
        previous_time = datetime.fromisoformat(
            previous["recorded_at"].replace("Z", "+00:00")
        )

        current_time = datetime.fromisoformat(
            current["recorded_at"].replace("Z", "+00:00")
        )

        elapsed_seconds = (
            current_time - previous_time
        ).total_seconds()

        # Reject invalid or interrupted readings.
        if (
            elapsed_seconds <= 0
            or elapsed_seconds > MAX_READING_GAP_SECONDS
        ):
            return None

        previous_level = float(
            previous["water_level_percent"]
        )

        current_level = float(
            current["water_level_percent"]
        )

        # Refilling interrupts leakage evaluation.
        if current_level > previous_level:
            return None

        water_loss = previous_level - current_level

        loss_per_minute = (
            water_loss / elapsed_seconds
        ) * 60

        loss_rates.append(loss_per_minute)

    median_loss_rate = median(loss_rates)

    abnormal_intervals = sum(
        rate >= LEAK_THRESHOLD_PERCENT_PER_MINUTE
        for rate in loss_rates
    )

    potential_leak = (
        median_loss_rate >= LEAK_THRESHOLD_PERCENT_PER_MINUTE
        and abnormal_intervals >= 4
    )

    return {
        "potential_leak": potential_leak,
        "loss_percent_per_minute": round(
            median_loss_rate, 2
        ),
        "abnormal_intervals": abnormal_intervals,
        "intervals_analysed": len(loss_rates),
        "water_level_percent": float(
            readings[-1]["water_level_percent"]
        )
    }
