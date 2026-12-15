
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel

from app.database import get_user_supabase, supabase_admin
from app.routes.auth_routes import get_current_user
from app.services.notification_service import create_notification
from typing import Literal


class RejectListingRequest(BaseModel):
    rejection_reason: str | None = None


class AdminRoleUpdateRequest(BaseModel):
    role: Literal["farmer", "consumer", "admin"]

router = APIRouter(
    prefix="/api/admin",
    tags=["Admin"]
)

security = HTTPBearer(auto_error=False)


def get_current_admin(
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    if not credentials:
        raise HTTPException(
            status_code=401,
            detail="Authentication required."
        )

    try:
        user_db = get_user_supabase(credentials.credentials)

        profile = (
            user_db.table("profiles")
            .select("role")
            .eq("id", str(current_user.id))
            .single()
            .execute()
        )

        if profile.data.get("role") != "admin":
            raise HTTPException(
                status_code=403,
                detail="Admin access required."
            )

        return current_user

    except HTTPException:
        raise

    except Exception as e:
        print("ADMIN AUTH ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=403,
            detail="Unable to verify administrator permissions."
        )




@router.get("/listings")
def get_admin_listings(
    status: Literal["pending", "approved", "rejected"] = Query(default="pending"),
    current_admin=Depends(get_current_admin),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    """List listings by moderation status for the admin dashboard."""
    try:
        user_db = get_user_supabase(credentials.credentials)

        result = (
            user_db.table("listings")
            .select(
                """
                id,
                listing_name,
                price,
                quantity,
                unit,
                location,
                harvest_date,
                is_organic,
                description,
                image_url,
                availability,
                approval_status,
                rejection_reason,
                created_at,
                crops (
                    crop_name,
                    category,
                    description
                ),
                farmers (
                    village,
                    district
                )
                """
            )
            .eq("approval_status", status)
            .order("created_at", desc=True)
            .execute()
        )

        return {
            "success": True,
            "count": len(result.data or []),
            "listings": result.data or []
        }

    except Exception as e:
        print("ADMIN LISTINGS ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to load admin listings."
        )

@router.get("/pending-listings")
def get_pending_listings(
    current_admin=Depends(get_current_admin),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)

        result = (
            user_db.table("listings")
            .select("""
                id,
                listing_name,
                price,
                quantity,
                unit,
                location,
                harvest_date,
                is_organic,
                description,
                image_url,
                availability,
                approval_status,
                rejection_reason,
                created_at,
                crops (
                    crop_name,
                    category
                ),
                farmers (
                    village,
                    district
                )
            """)
            .eq("approval_status", "pending")
            .order("created_at", desc=True)
            .execute()
        )

        return {
            "success": True,
            "count": len(result.data),
            "pending_listings": result.data
        }

    except Exception as e:
        print("PENDING LISTINGS ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to load pending listings."
        )

def _notify_listing_farmer(
    listing_id: str,
    event_type: str,
    title: str,
    message: str,
) -> None:
    try:
        listing_res = (
            supabase_admin.table("listings")
            .select("farmer_id, listing_name, farmers(user_id)")
            .eq("id", listing_id)
            .limit(1)
            .execute()
        )
        if not listing_res.data:
            return
        row = listing_res.data[0]
        farmer_info = row.get("farmers")
        farmer_user_id = (
            farmer_info.get("user_id")
            if isinstance(farmer_info, dict)
            else None
        )
        if farmer_user_id:
            create_notification(
                user_id=str(farmer_user_id),
                event_type=event_type,
                title=title,
                message=message,
                related_id=listing_id,
                dedupe_key=f"{event_type}:{listing_id}",
            )
    except Exception:
        pass


@router.patch("/listings/{listing_id}/approve")
def approve_listing(
    listing_id: str,
    current_admin=Depends(get_current_admin),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)

        result = (
            user_db.table("listings")
            .update({"approval_status": "approved", "rejection_reason": None})
            .eq("id", listing_id)
            .eq("approval_status", "pending")
            .select("id, approval_status")
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=409,
                detail="Listing not found or has already been reviewed."
            )

        _notify_listing_farmer(
            listing_id=listing_id,
            event_type="listing_approved",
            title="Listing approved",
            message="Your crop listing has been approved and is now live in the marketplace.",
        )

        return {
            "success": True,
            "message": "Listing approved successfully!",
            "listing": result.data[0]
        }

    except HTTPException:
        raise
    except Exception as e:
        print("APPROVE LISTING ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to approve listing."
        )


@router.patch("/listings/{listing_id}/reject")
def reject_listing(
    listing_id: str,
    data: RejectListingRequest | None = Body(default=None),
    current_admin=Depends(get_current_admin),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        reason = (
            data.rejection_reason.strip()
            if data and data.rejection_reason
            else None
        )
        update_payload: dict[str, str | None] = {"approval_status": "rejected"}
        if reason is not None:
            update_payload["rejection_reason"] = reason

        result = (
            user_db.table("listings")
            .update(update_payload)
            .eq("id", listing_id)
            .eq("approval_status", "pending")
            .select("id, approval_status, rejection_reason")
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=409,
                detail="Listing not found or has already been reviewed."
            )

        msg = (
            f"Your crop listing was rejected: {reason}"
            if reason
            else "Your crop listing was rejected by an administrator."
        )
        _notify_listing_farmer(
            listing_id=listing_id,
            event_type="listing_rejected",
            title="Listing rejected",
            message=msg,
        )

        return {
            "success": True,
            "message": "Listing rejected successfully.",
            "listing": result.data[0]
        }

    except HTTPException:
        raise
    except Exception as e:
        print("REJECT LISTING ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to reject listing."
        )


@router.get("/overview")
def get_admin_overview(current_admin=Depends(get_current_admin)):
    """Return high-level listing, user, and order counts for the admin dashboard."""
    try:
        listings_res = (
            supabase_admin.table("listings")
            .select("approval_status")
            .execute()
        )
        listings_rows = listings_res.data or []
        pending_count = sum(
            1 for r in listings_rows if r.get("approval_status") == "pending"
        )
        approved_count = sum(
            1 for r in listings_rows if r.get("approval_status") == "approved"
        )
        rejected_count = sum(
            1 for r in listings_rows if r.get("approval_status") == "rejected"
        )

        profiles_res = supabase_admin.table("profiles").select("role").execute()
        profile_rows = profiles_res.data or []

        orders_res = (
            supabase_admin.table("orders")
            .select("status, payment_status, total_amount")
            .execute()
        )
        order_rows = orders_res.data or []

        return {
            "success": True,
            "overview": {
                "listings": {
                    "pending": pending_count,
                    "approved": approved_count,
                    "rejected": rejected_count,
                    "total": len(listings_rows),
                },
                "users": {
                    "total": len(profile_rows),
                    "farmers": sum(1 for r in profile_rows if r.get("role") == "farmer"),
                    "consumers": sum(1 for r in profile_rows if r.get("role") == "consumer"),
                    "admins": sum(1 for r in profile_rows if r.get("role") == "admin"),
                },
                "orders": {
                    "total": len(order_rows),
                    "paid": sum(1 for r in order_rows if r.get("payment_status") == "success"),
                    "pending": sum(1 for r in order_rows if r.get("status") == "pending"),
                    "cancelled": sum(1 for r in order_rows if r.get("status") == "cancelled"),
                },
            },
        }
    except Exception as exc:
        print("ADMIN OVERVIEW ERROR:", repr(exc), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to load admin overview.",
        )


@router.get("/users")
def get_admin_users(current_admin=Depends(get_current_admin)):
    """List registered user profiles and farmer metadata for admin review."""
    try:
        profiles_res = (
            supabase_admin.table("profiles")
            .select("id, full_name, phone, role, created_at")
            .order("created_at", desc=True)
            .execute()
        )
        farmers_res = (
            supabase_admin.table("farmers")
            .select("id, user_id, village, district, address")
            .execute()
        )
        farmer_by_uid = {
            str(f["user_id"]): f for f in (farmers_res.data or []) if f.get("user_id")
        }

        users = []
        for p in profiles_res.data or []:
            uid = str(p["id"])
            users.append({**p, "farmer": farmer_by_uid.get(uid)})

        return {
            "success": True,
            "count": len(users),
            "users": users,
        }
    except Exception as exc:
        print("ADMIN USERS ERROR:", repr(exc), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to load users.",
        )


@router.patch("/users/{user_id}/role")
def update_admin_user_role(
    user_id: str,
    data: AdminRoleUpdateRequest,
    current_admin=Depends(get_current_admin),
):
    """Allow an authenticated admin to update another user's role."""
    if str(current_admin.id) == user_id and data.role != "admin":
        raise HTTPException(
            status_code=400,
            detail="You cannot remove your own admin role.",
        )

    try:
        result = (
            supabase_admin.table("profiles")
            .update({"role": data.role})
            .eq("id", user_id)
            .select("id, full_name, phone, role, created_at")
            .execute()
        )
        if not result.data:
            raise HTTPException(status_code=404, detail="User not found.")

        return {
            "success": True,
            "message": "User role updated successfully.",
            "user": result.data[0],
        }
    except HTTPException:
        raise
    except Exception as exc:
        print("ADMIN ROLE UPDATE ERROR:", repr(exc), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to update user role.",
        )


@router.get("/orders")
def get_admin_orders(current_admin=Depends(get_current_admin)):
    """Monitor platform orders, items, and payment statuses."""
    try:
        result = (
            supabase_admin.table("orders")
            .select(
                "id, consumer_id, delivery_address, total_amount, status, "
                "payment_status, payment_method, created_at, "
                "order_items(id, listing_id, farmer_id, crop_name, quantity, unit, unit_price, subtotal, item_status)"
            )
            .order("created_at", desc=True)
            .limit(100)
            .execute()
        )
        orders = result.data or []
        return {
            "success": True,
            "count": len(orders),
            "orders": orders,
        }
    except Exception as exc:
        print("ADMIN ORDERS ERROR:", repr(exc), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to load orders.",
        )
