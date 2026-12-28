
import os
import time
import random
from pathlib import Path
from datetime import datetime

import httpx
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

SENSOR_TOKEN = os.getenv("SENSOR_TOKEN")
API_BASE_URL = os.getenv("API_BASE_URL", "http://127.0.0.1:8000")
INTERVAL = int(os.getenv("SIMULATOR_INTERVAL_SECONDS", "10"))

if not SENSOR_TOKEN:
    raise RuntimeError("Missing sensor token.")

URL = f"{API_BASE_URL.rstrip('/')}/api/sensors/readings"

SCENARIOS = {
    "1": "Normal consumption",
    "2": "Peak consumption",
    "3": "Water leakage",
    "4": "Tank refill",
    "5": "Sensor offline"
}

print("=" * 50)
print("AmanziWatch IoT Simulator v2.0")
print("=" * 50)

for key, name in SCENARIOS.items():
    print(f"{key}. {name}")

choice = input("\nSelect scenario (1-5): ").strip()

if choice not in SCENARIOS:
    raise SystemExit("Invalid scenario.")

water_level = float(input("Starting water level (0-100): "))

if not 0 <= water_level <= 100:
    raise SystemExit("Invalid water level.")

print(f"\nScenario: {SCENARIOS[choice]}")
print(f"Reporting interval: {INTERVAL} seconds")
print("Press CTRL+C to stop.\n")

try:
    with httpx.Client(timeout=10) as client:
        while True:
            timestamp = datetime.now().strftime("%H:%M:%S")

            if choice == "5":
                print(f"[{timestamp}] [OFFLINE] No reading sent.")
                time.sleep(INTERVAL)
                continue

            if choice == "1":
                change = -random.uniform(0.2, 1.5)

            elif choice == "2":
                change = -random.uniform(1.5, 3.0)

            elif choice == "3":
                change = -random.uniform(3.0, 6.0)

            else:
                change = random.uniform(4.0, 8.0)

            water_level = round(
                min(100, max(0, water_level + change)), 2
            )

            try:
                response = client.post(
                    URL,
                    headers={"x-sensor-token": SENSOR_TOKEN},
                    json={"water_level_percent": water_level}
                )

                if response.status_code == 201:
                    print(
                        f"[{timestamp}] [SUCCESS] "
                        f"{SCENARIOS[choice]} | "
                        f"Water level: {water_level}%"
                    )
                else:
                    print(
                        f"[ERROR] {response.status_code}: "
                        f"{response.text}"
                    )

            except httpx.RequestError as error:
                print(f"[CONNECTION ERROR] {error}")

            time.sleep(INTERVAL)

except KeyboardInterrupt:
    print("\nAmanziWatch simulator stopped.")
