# AmanziWatch

An IoT-based water monitoring and early-warning system designed to help communities monitor water availability and identify potential shortages.

## Features

- Live water tank monitoring
- Water depletion forecasting
- Potential leakage detection
- Sensor offline detection
- Automated early-warning alerts
- Secure authentication and community-based access
- Alert acknowledgement
- Water refill recording and history
- Responsive dashboard
- IoT sensor simulation

## Technology Stack

- Frontend: React, TypeScript, Tailwind CSS, Recharts
- Backend: Python, FastAPI
- Database: PostgreSQL, Supabase
- Authentication: Supabase Auth
- Testing: Pytest and API integration tests

## Architecture

Sensor Simulator -> FastAPI -> Supabase PostgreSQL

Monitoring Worker -> Prediction and Alert Engines -> Database

React Dashboard -> Authenticated FastAPI Endpoints

## Getting Started

Create a Python virtual environment and install dependencies:

    python -m venv .venv
    pip install -r backend/requirements.txt

Configure the environment variables using .env.example.

The database schema is available in database/schema.sql.
A Supabase project, demo tanks, sensor credentials and authorised
user accounts must be configured before running the application.

Start the backend:

    python -m uvicorn backend.main:app --reload

Start the monitoring worker:

    python -m backend.monitoring_worker

Start the sensor simulator:

    python simulator/sensor_simulator.py

Start the frontend in a separate terminal:

    cd frontend
    npm install
    npm run dev

Configure frontend/.env.local with VITE_SUPABASE_URL
and VITE_SUPABASE_PUBLISHABLE_KEY.

## Testing

    python -m pytest -q

Development verification:

- 35 automated unit tests passed
- 12 authentication tests passed
- 20 community authorization tests passed
- 10 alert acknowledgement tests passed
- 22 refill management tests passed
- Frontend production build successful

## Project Background

AmanziWatch is an independently developed personal project inspired by my participation in the 2026 MICT SETA National Skills Challenge Hackathon. This implementation was designed and built independently and is separate from the original team project.

## Current Limitations

- Sensor readings are simulated.
- Predictions use a baseline linear forecasting model.
- Real-world sensor calibration is outstanding.
- Refill recording is manual.
- Server-side refill duplicate protection is outstanding.
- Production deployment is pending.

## Author

Tekani Fortune Hlongwane


## Live Deployment

- Live application: https://amanzi-watch-topaz.vercel.app
- Backend API: https://amanziwatch.onrender.com
- API documentation: https://amanziwatch.onrender.com/docs

The frontend is hosted on Vercel, the backend on Render,
and the database on Supabase.

This is a portfolio demonstration using simulated IoT sensors.
The free backend may experience cold-start delays, and live
sensor readings require the simulator to be running.
