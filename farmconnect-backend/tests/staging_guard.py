"""Mandatory staging safety guard for FarmConnect E2E database tests.

Strictly blocks any automated writes against the protected development project
(acbjdqbiiiiaufgeqdzi). No force-bypass flag exists.
"""

import os
from pathlib import Path
import re
from urllib.parse import urlparse


PROTECTED_PROJECT_REF = "acbjdqbiiiiaufgeqdzi"


class StagingSafetyError(RuntimeError):
    """Raised when staging prerequisites are missing or target is protected."""


def _load_e2e_env_file() -> None:
    env_path = Path(__file__).resolve().parent.parent / ".env.e2e.local"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def extract_supabase_project_ref(url: str) -> str:
    parsed = urlparse(url.strip())
    host = parsed.hostname or ""
    match = re.match(r"^([a-z0-9-]+)\.supabase\.co$", host, re.IGNORECASE)
    return match.group(1).lower() if match else ""


def validate_staging_environment() -> tuple[bool, str]:
    """Validate all staging prerequisites without exposing any secrets."""
    _load_e2e_env_file()

    url = (os.getenv("E2E_SUPABASE_URL") or "").strip()
    configured_ref = (os.getenv("E2E_SUPABASE_PROJECT_REF") or "").strip().lower()
    anon_key = (os.getenv("E2E_SUPABASE_ANON_KEY") or "").strip()
    service_key = (os.getenv("E2E_SUPABASE_SERVICE_ROLE_KEY") or "").strip()
    allow_writes = (os.getenv("E2E_ALLOW_DATABASE_WRITES") or "").strip().lower()
    confirmed_staging = (
        os.getenv("E2E_CONFIRMED_STAGING_PROJECT") or ""
    ).strip().lower()

    if not url or "<your-staging-project-ref>" in url:
        return False, "E2E_SUPABASE_URL is not configured."

    detected_ref = extract_supabase_project_ref(url)
    if not detected_ref:
        return False, "Could not detect a valid Supabase project ref from E2E_SUPABASE_URL."

    if detected_ref == PROTECTED_PROJECT_REF or configured_ref == PROTECTED_PROJECT_REF:
        return (
            False,
            f"BLOCKED: Protected development project '{PROTECTED_PROJECT_REF}' cannot be used for automated database writes.",
        )

    if not configured_ref or detected_ref != configured_ref:
        return (
            False,
            "E2E_SUPABASE_PROJECT_REF does not match the project reference in E2E_SUPABASE_URL.",
        )

    if not anon_key or "<your-staging" in anon_key:
        return False, "E2E_SUPABASE_ANON_KEY is missing or still a placeholder."

    if not service_key or "<your-staging" in service_key:
        return False, "E2E_SUPABASE_SERVICE_ROLE_KEY is missing or still a placeholder."

    if allow_writes != "true":
        return False, "E2E_ALLOW_DATABASE_WRITES=true is not set."

    if confirmed_staging != "true":
        return False, "E2E_CONFIRMED_STAGING_PROJECT=true is not set."

    return True, f"Staging guard passed for isolated project '{detected_ref}'."
