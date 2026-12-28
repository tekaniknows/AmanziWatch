import os
from pathlib import Path
from dotenv import load_dotenv
from supabase import create_client, Client

# Load environment variables
load_dotenv(Path(__file__).resolve().parents[1] / ".env")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY")

if not SUPABASE_URL or not SUPABASE_SECRET_KEY:
    raise RuntimeError("Missing Supabase credentials.")

# Initialise Supabase client
supabase: Client = create_client(
    SUPABASE_URL,
    SUPABASE_SECRET_KEY
)


def test_connection():
    response = supabase.table("communities").select("id").execute()

    print("AmanziWatch database connection successful!")
    print(f"Communities found: {len(response.data)}")


if __name__ == "__main__":
    test_connection()
