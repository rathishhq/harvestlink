"""In-app notification endpoints for authenticated FarmConnect users."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import HTTPAuthorizationCredentials

from app.database import get_user_supabase
from app.routes.auth_routes import get_current_user, security

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


def _is_missing_notifications_table_error(exc: Exception) -> bool:
    """Return True only when PostgREST reports that public.notifications is absent (PGRST205)."""
    if getattr(exc, "code", None) == "PGRST205":
        return True
    text = repr(exc)
    return "PGRST205" in text and "notifications" in text


@router.get("/")
def list_my_notifications(
    unread_only: bool = Query(default=False),
    limit: int = Query(default=30, ge=1, le=100),
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return persistent in-app notifications for the signed-in user."""
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        query = (
            user_db.table("notifications")
            .select(
                "id, user_id, event_type, title, message, related_id, is_read, created_at, read_at",
                count="exact",
            )
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(limit)
        )

        if unread_only:
            query = query.eq("is_read", False)

        result = query.execute()
        notifications = result.data or []

        unread_result = (
            user_db.table("notifications")
            .select("id", count="exact")
            .eq("user_id", user_id)
            .eq("is_read", False)
            .execute()
        )
        unread_count = (
            unread_result.count
            if unread_result.count is not None
            else len(unread_result.data or [])
        )

        return {
            "success": True,
            "count": len(notifications),
            "unread_count": unread_count,
            "notifications": notifications,
        }
    except Exception as exc:
        if _is_missing_notifications_table_error(exc):
            return {
                "success": True,
                "count": 0,
                "unread_count": 0,
                "notifications": [],
            }
        print("LIST NOTIFICATIONS ERROR:", repr(exc), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to load notifications.",
        )


@router.patch("/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Mark one notification belonging to the current user as read."""
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        result = (
            user_db.table("notifications")
            .update(
                {
                    "is_read": True,
                    "read_at": datetime.now(timezone.utc).isoformat(),
                }
            )
            .eq("id", notification_id)
            .eq("user_id", user_id)
            .select("id, is_read, read_at")
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Notification not found.",
            )

        return {
            "success": True,
            "notification": result.data[0],
        }
    except HTTPException:
        raise
    except Exception as exc:
        print("MARK NOTIFICATION READ ERROR:", repr(exc), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to update notification.",
        )


@router.patch("/read-all")
def mark_all_notifications_read(
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Mark all unread notifications for the signed-in user as read."""
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        user_db.table("notifications").update(
            {
                "is_read": True,
                "read_at": datetime.now(timezone.utc).isoformat(),
            }
        ).eq("user_id", user_id).eq("is_read", False).execute()

        return {
            "success": True,
            "message": "All notifications marked as read.",
        }
    except Exception as exc:
        print("MARK ALL NOTIFICATIONS READ ERROR:", repr(exc), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to mark notifications as read.",
        )
