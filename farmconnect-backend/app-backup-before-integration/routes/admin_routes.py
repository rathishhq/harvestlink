
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.database import get_user_supabase
from app.routes.auth_routes import get_current_user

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
                price,
                quantity,
                unit,
                image_url,
                availability,
                approval_status,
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
            .update({"approval_status": "approved"})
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
    current_admin=Depends(get_current_admin),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)

        result = (
            user_db.table("listings")
            .update({"approval_status": "rejected"})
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
