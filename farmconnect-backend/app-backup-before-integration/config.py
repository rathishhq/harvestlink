
import os
from dotenv import load_dotenv

# Load environment variables from .env
load_dotenv()

# Supabase configuration
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise ValueError(
        "Supabase credentials are missing. Check your .env file."
    )

# PayU Test Mode configuration
PAYU_KEY = os.getenv("PAYU_KEY")
PAYU_SALT = os.getenv("PAYU_SALT")

PAYU_BASE_URL = os.getenv(
    "PAYU_BASE_URL",
    "https://test.payu.in/_payment"
)
SUPABASE_SERVICE_ROLE_KEY = os.getenv(
    "SUPABASE_SERVICE_ROLE_KEY"
)

if not SUPABASE_SERVICE_ROLE_KEY:
    raise ValueError(
        "Supabase service role key is missing."
    )
# PayU callback URLs
PAYU_SUCCESS_URL = os.getenv("PAYU_SUCCESS_URL")
PAYU_FAILURE_URL = os.getenv("PAYU_FAILURE_URL")