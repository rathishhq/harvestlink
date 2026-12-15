
from supabase import create_client
from app.config import (
    SUPABASE_URL,
    SUPABASE_KEY,
    SUPABASE_SERVICE_ROLE_KEY
)

# Regular application client
supabase = create_client(
    SUPABASE_URL,
    SUPABASE_KEY
)

# Trusted backend-only client
supabase_admin = create_client(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY
)

print("Supabase clients initialized successfully!")


def get_user_supabase(access_token: str):
    """Create a client authenticated as the current user."""
    user_client = create_client(
        SUPABASE_URL,
        SUPABASE_KEY
    )

    user_client.postgrest.auth(access_token)

    return user_client
