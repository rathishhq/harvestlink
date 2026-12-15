
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from uuid import UUID

from app.database import get_user_supabase
from app.routes.auth_routes import get_current_user, security

router = APIRouter(prefix="/api/cart", tags=["Shopping Cart"])


class CartItemCreate(BaseModel):
    listing_id: UUID
    quantity: float = Field(gt=0)


class CartItemUpdate(BaseModel):
    quantity: float = Field(gt=0)


def get_or_create_cart(user_db, user_id: str):
    result = (
        user_db.table("carts")
        .select("id")
        .eq("consumer_id", user_id)
        .limit(1)
        .execute()
    )

    if result.data:
        return result.data[0]["id"]

    created = (
        user_db.table("carts")
        .insert({"consumer_id": user_id})
        .select("id")
        .execute()
    )

    if not created.data:
        raise HTTPException(status_code=400, detail="Unable to create cart.")

    return created.data[0]["id"]


def get_available_listing(user_db, listing_id: str):
    result = (
        user_db.table("listings")
        .select("id, price, quantity, unit, availability, approval_status")
        .eq("id", listing_id)
        .eq("approval_status", "approved")
        .eq("availability", "available")
        .limit(1)
        .execute()
    )

    if not result.data:
        raise HTTPException(
            status_code=404,
            detail="Listing not found or is not currently available."
        )

    return result.data[0]


@router.post("/add")
def add_to_cart(
    data: CartItemCreate,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        profile = (
            user_db.table("profiles")
            .select("role")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )

        if not profile.data or profile.data[0]["role"] != "consumer":
            raise HTTPException(status_code=403, detail="Consumer access required.")

        listing_id = str(data.listing_id)
        listing = get_available_listing(user_db, listing_id)

        cart_id = get_or_create_cart(user_db, user_id)

        existing = (
            user_db.table("cart_items")
            .select("id, quantity")
            .eq("cart_id", cart_id)
            .eq("listing_id", listing_id)
            .limit(1)
            .execute()
        )

        if existing.data:
            new_quantity = float(existing.data[0]["quantity"]) + data.quantity

            if new_quantity > float(listing["quantity"]):
                raise HTTPException(
                    status_code=400,
                    detail="Requested quantity exceeds available stock."
                )

            result = (
                user_db.table("cart_items")
                .update({"quantity": new_quantity})
                .eq("id", existing.data[0]["id"])
                .select("*")
                .execute()
            )
        else:
            if data.quantity > float(listing["quantity"]):
                raise HTTPException(
                    status_code=400,
                    detail="Requested quantity exceeds available stock."
                )

            result = (
                user_db.table("cart_items")
                .insert({
                    "cart_id": cart_id,
                    "listing_id": listing_id,
                    "quantity": data.quantity
                })
                .select("*")
                .execute()
            )

        return {
            "success": True,
            "message": "Item added to cart successfully!",
            "item": result.data[0]
        }

    except HTTPException:
        raise
    except Exception as e:
        print("ADD TO CART ERROR:", repr(e), flush=True)
        raise HTTPException(status_code=400, detail="Unable to add item to cart.")


@router.get("/")
def view_cart(
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        profile = (
            user_db.table("profiles")
            .select("role")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )

        if not profile.data or profile.data[0]["role"] != "consumer":
            raise HTTPException(status_code=403, detail="Consumer access required.")

        cart_id = get_or_create_cart(user_db, user_id)

        result = (
            user_db.table("cart_items")
            .select(
                "id, listing_id, quantity, added_at, "
                "listings!inner(id, price, quantity, unit, availability, "
                "crops(crop_name, category), farmers(village, district))"
            )
            .eq("cart_id", cart_id)
            .execute()
        )

        items = result.data or []
        total = sum(
            float(item["quantity"]) * float(item["listings"]["price"])
            for item in items
        )

        return {
            "success": True,
            "cart_id": cart_id,
            "item_count": len(items),
            "total": round(total, 2),
            "items": items
        }

    except HTTPException:
        raise
    except Exception as e:
        print("VIEW CART ERROR:", repr(e), flush=True)
        raise HTTPException(status_code=400, detail="Unable to retrieve cart.")


@router.put("/items/{item_id}")
def update_cart_item(
    item_id: UUID,
    data: CartItemUpdate,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        profile = (
            user_db.table("profiles")
            .select("role")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )

        if not profile.data or profile.data[0]["role"] != "consumer":
            raise HTTPException(status_code=403, detail="Consumer access required.")

        cart_id = get_or_create_cart(user_db, user_id)

        item = (
            user_db.table("cart_items")
            .select("id, listing_id")
            .eq("id", str(item_id))
            .eq("cart_id", cart_id)
            .limit(1)
            .execute()
        )

        if not item.data:
            raise HTTPException(status_code=404, detail="Cart item not found.")

        listing = get_available_listing(user_db, item.data[0]["listing_id"])

        if data.quantity > float(listing["quantity"]):
            raise HTTPException(
                status_code=400,
                detail="Requested quantity exceeds available stock."
            )

        result = (
            user_db.table("cart_items")
            .update({"quantity": data.quantity})
            .eq("id", str(item_id))
            .eq("cart_id", cart_id)
            .select("*")
            .execute()
        )

        return {
            "success": True,
            "message": "Cart quantity updated successfully!",
            "item": result.data[0]
        }

    except HTTPException:
        raise
    except Exception as e:
        print("UPDATE CART ERROR:", repr(e), flush=True)
        raise HTTPException(status_code=400, detail="Unable to update cart item.")


@router.delete("/items/{item_id}")
def remove_cart_item(
    item_id: UUID,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        profile = (
            user_db.table("profiles")
            .select("role")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )

        if not profile.data or profile.data[0]["role"] != "consumer":
            raise HTTPException(status_code=403, detail="Consumer access required.")

        cart_id = get_or_create_cart(user_db, user_id)

        result = (
            user_db.table("cart_items")
            .delete()
            .eq("id", str(item_id))
            .eq("cart_id", cart_id)
            .select("id")
            .execute()
        )

        if not result.data:
            raise HTTPException(status_code=404, detail="Cart item not found.")

        return {
            "success": True,
            "message": "Item removed from cart successfully!"
        }

    except HTTPException:
        raise
    except Exception as e:
        print("REMOVE CART ITEM ERROR:", repr(e), flush=True)
        raise HTTPException(status_code=400, detail="Unable to remove cart item.")


@router.delete("/")
def clear_cart(
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        profile = (
            user_db.table("profiles")
            .select("role")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )

        if not profile.data or profile.data[0]["role"] != "consumer":
            raise HTTPException(status_code=403, detail="Consumer access required.")

        cart_id = get_or_create_cart(user_db, user_id)

        user_db.table("cart_items").delete().eq("cart_id", cart_id).execute()

        return {
            "success": True,
            "message": "Cart cleared successfully!"
        }

    except HTTPException:
        raise
    except Exception as e:
        print("CLEAR CART ERROR:", repr(e), flush=True)
        raise HTTPException(status_code=400, detail="Unable to clear cart.")
