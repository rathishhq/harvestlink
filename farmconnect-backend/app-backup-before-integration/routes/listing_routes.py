
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from typing import Literal

from app.database import get_user_supabase
from app.routes.auth_routes import get_current_user, security

router = APIRouter(prefix="/api/listings", tags=["Farmer Listings"])


class ListingUpdate(BaseModel):
    crop_id: int | None = Field(default=None, gt=0)
    price: float | None = Field(default=None, gt=0)
    quantity: float | None = Field(default=None, ge=0)
    unit: str | None = None
    image_url: str | None = None
    availability: Literal["available", "unavailable"] | None = None

class ListingCreate(BaseModel):
    crop_id: int = Field(gt=0)
    price: float = Field(gt=0)
    quantity: float = Field(ge=0)
    unit: str = "kg"
    image_url: str | None = None
    availability: Literal["available", "unavailable"] = "available"


@router.put("/{listing_id}")
def update_listing(
    listing_id: str,
    data: ListingUpdate,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        farmer_result = (
            user_db.table("farmers")
            .select("id")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )

        if not farmer_result.data:
            raise HTTPException(
                status_code=404,
                detail="Farmer profile not found."
            )

        farmer_id = farmer_result.data[0]["id"]

        updates = data.model_dump(exclude_unset=True)

        if not updates:
            raise HTTPException(
                status_code=400,
                detail="No update details provided."
            )

        result = (
            user_db.table("listings")
            .update(updates)
            .eq("id", listing_id)
            .eq("farmer_id", farmer_id)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Listing not found or could not be updated."
            )

        return {
            "success": True,
            "message": "Product listing updated successfully!",
            "listing": result.data[0]
        }

    except HTTPException:
        raise

    except Exception as e:
        print("UPDATE LISTING ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to update product listing."
        )

@router.post("/")
def create_listing(
    data: ListingCreate,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        # Find the farmer's database ID
        farmer_result = (
            user_db.table("farmers")
            .select("id")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )

        if not farmer_result.data:
            raise HTTPException(
                status_code=404,
                detail="Farmer profile not found."
            )

        farmer_id = farmer_result.data[0]["id"]

        # Create the listing
        listing_data = data.model_dump()
        listing_data["farmer_id"] = farmer_id

        result = (
            user_db.table("listings")
            .insert(listing_data)
            .execute()
        )

        return {
            "success": True,
            "message": "Product listing created successfully!",
            "listing": result.data[0] if result.data else None
        }

    except HTTPException:
        raise

    except Exception as e:
        print("CREATE LISTING ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to create product listing."
        )

@router.get("/my-listings")
def get_my_listings(
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        # Find the farmer's ID
        farmer_result = (
            user_db.table("farmers")
            .select("id")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )

        if not farmer_result.data:
            raise HTTPException(
                status_code=404,
                detail="Farmer profile not found."
            )

        farmer_id = farmer_result.data[0]["id"]

        # Retrieve this farmer's listings
        result = (
            user_db.table("listings")
            .select("*")
            .eq("farmer_id", farmer_id)
            .order("created_at", desc=True)
            .execute()
        )

        return {
            "success": True,
            "count": len(result.data),
            "listings": result.data
        }

    except HTTPException:
        raise

    except Exception as e:
        print("GET MY LISTINGS ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to retrieve your listings."
        )

@router.get("/{listing_id}")
def get_listing(
    listing_id: str,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        # Find the farmer's ID
        farmer_result = (
            user_db.table("farmers")
            .select("id")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )

        if not farmer_result.data:
            raise HTTPException(
                status_code=404,
                detail="Farmer profile not found."
            )

        farmer_id = farmer_result.data[0]["id"]

        # Retrieve only this farmer's requested listing
        result = (
            user_db.table("listings")
            .select("*")
            .eq("id", listing_id)
            .eq("farmer_id", farmer_id)
            .limit(1)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Listing not found."
            )

        return {
            "success": True,
            "listing": result.data[0]
        }

    except HTTPException:
        raise

    except Exception as e:
        print("GET LISTING ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to retrieve listing."
        )
@router.delete("/{listing_id}")
def delete_listing(
    listing_id: str,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        # Find the farmer's ID
        farmer_result = (
            user_db.table("farmers")
            .select("id")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )

        if not farmer_result.data:
            raise HTTPException(
                status_code=404,
                detail="Farmer profile not found."
            )

        farmer_id = farmer_result.data[0]["id"]

        # Delete only this farmer's listing
        result = (
            user_db.table("listings")
            .delete()
            .eq("id", listing_id)
            .eq("farmer_id", farmer_id)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Listing not found or could not be deleted."
            )

        return {
            "success": True,
            "message": "Product listing deleted successfully!"
        }

    except HTTPException:
        raise

    except Exception as e:
        print("DELETE LISTING ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to delete product listing."
        )