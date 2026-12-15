"""Reusable notification service and optional email adapter for FarmConnect."""

from datetime import datetime, timezone
import logging
import smtplib
from email.message import EmailMessage

from app.config import (
    SMTP_FROM_EMAIL,
    SMTP_HOST,
    SMTP_PASSWORD,
    SMTP_PORT,
    SMTP_USER,
)
from app.database import supabase_admin

logger = logging.getLogger("farmconnect.notifications")


def is_email_configured() -> bool:
    """Return True only when real SMTP credentials are configured."""
    return bool(SMTP_HOST and SMTP_FROM_EMAIL and SMTP_USER and SMTP_PASSWORD)


def send_email_if_configured(
    to_email: str | None, subject: str, body: str
) -> bool:
    """Send a transactional email when SMTP is configured; otherwise skip honestly."""
    if not to_email or not is_email_configured():
        return False

    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = SMTP_FROM_EMAIL
        msg["To"] = to_email
        msg.set_content(body)

        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as server:
            server.starttls()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("Email delivery failed for %s: %r", to_email, exc)
        return False


def create_notification(
    user_id: str,
    event_type: str,
    title: str,
    message: str,
    related_id: str | None = None,
    dedupe_key: str | None = None,
) -> dict | None:
    """
    Persist an in-app notification for a user.

    Uses dedupe_key to avoid duplicate notifications when retries occur.
    Fails gracefully if the notifications table migration has not been applied yet.
    """
    if not user_id:
        return None

    try:
        if dedupe_key:
            existing = (
                supabase_admin.table("notifications")
                .select("id")
                .eq("user_id", user_id)
                .eq("dedupe_key", dedupe_key)
                .limit(1)
                .execute()
            )
            if existing.data:
                return existing.data[0]

        payload = {
            "user_id": user_id,
            "event_type": event_type,
            "title": title,
            "message": message,
            "related_id": related_id,
            "dedupe_key": dedupe_key,
            "is_read": False,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        result = supabase_admin.table("notifications").insert(payload).execute()
        return result.data[0] if result.data else None
    except Exception as exc:
        logger.warning("Notification insert skipped/failed: %r", exc)
        return None
