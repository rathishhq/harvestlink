
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from typing import Literal
from app.database import get_user_supabase
from app.routes.auth_routes import get_current_user, security

router = APIRouter(
    prefix="/api/orders",
    tags=["Orders"]
)


class CheckoutRequest(BaseModel):
    delivery_address: str = Field(min_length=5, max_length=500)
class FarmerOrderItemStatusUpdate(BaseModel):
    item_status: Literal[
        "confirmed",
        "preparing",
        "shipped",
        "delivered",
        "cancelled"
    ]

def verify_consumer(user_db, user_id: str):
    result = (
        user_db.table("profiles")
        .select("role")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )

    if not result.data or result.data[0]["role"] != "consumer":
        raise HTTPException(
            status_code=403,
            detail="Consumer access required."
        )


def get_farmer_id(user_db, user_id: str):
    profile = (
        user_db.table("profiles")
        .select("role")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )

    if not profile.data or profile.data[0]["role"] != "farmer":
        raise HTTPException(
            status_code=403,
            detail="Farmer access required."
        )

    farmer = (
        user_db.table("farmers")
        .select("id")
        .eq("user_id", user_id)
        .limit(1)
        .execute()
    )

    if not farmer.data:
        raise HTTPException(
            status_code=404,
            detail="Farmer profile not found."
        )

    return farmer.data[0]["id"]


@router.post("/checkout")
def checkout(
    data: CheckoutRequest,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        verify_consumer(user_db, user_id)

        result = user_db.rpc(
            "checkout_cart",
            {"p_delivery_address": data.delivery_address}
        ).execute()

        return result.data

    except HTTPException:
        raise
    except Exception as e:
        print("CHECKOUT ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Checkout failed. Please verify your cart and try again."
        )


@router.get("/my-orders")
def get_my_orders(
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        verify_consumer(user_db, user_id)

        result = (
            user_db.table("orders")
            .select(
                "id, delivery_address, total_amount, status, "
                "payment_status, created_at, "
                "order_items(id, listing_id, crop_name, quantity, "
                "unit, unit_price, subtotal, item_status)"
            )
            .eq("consumer_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )

        return {
            "success": True,
            "count": len(result.data or []),
            "orders": result.data or []
        }

    except HTTPException:
        raise
    except Exception as e:
        print("GET MY ORDERS ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to retrieve your orders."
        )


@router.get("/{order_id}")
def get_order_details(
    order_id: str,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        verify_consumer(user_db, user_id)

        result = (
            user_db.table("orders")
            .select(
                "id, delivery_address, total_amount, status, "
                "payment_status, created_at, updated_at, "
                "order_items(id, listing_id, farmer_id, crop_id, "
                "crop_name, quantity, unit, unit_price, subtotal, "
                "item_status)"
            )
            .eq("id", order_id)
            .eq("consumer_id", user_id)
            .limit(1)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Order not found."
            )

        return {
            "success": True,
            "order": result.data[0]
        }

    except HTTPException:
        raise
    except Exception as e:
        print("GET ORDER DETAILS ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to retrieve order details."
        )


# FARMER: VIEW INCOMING ORDERS
@router.get("/farmer/incoming")
def get_farmer_incoming_orders(
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        farmer_id = get_farmer_id(user_db, user_id)

        result = (
            user_db.table("order_items")
            .select(
                "id, order_id, listing_id, crop_id, crop_name, "
                "quantity, unit, unit_price, subtotal, "
                "item_status, created_at, "
                "orders!inner("
                "id, consumer_id, delivery_address, total_amount, "
                "status, payment_status, created_at"
                ")"
            )
            .eq("farmer_id", farmer_id)
            .order("created_at", desc=True)
            .execute()
        )

        return {
            "success": True,
            "count": len(result.data or []),
            "farmer_id": farmer_id,
            "incoming_orders": result.data or []
        }

    except HTTPException:
        raise
    except Exception as e:
        print("FARMER INCOMING ORDERS ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to retrieve incoming orders."
        )

@router.patch("/farmer/items/{item_id}/status")
def update_farmer_order_item_status(
    item_id: str,
    data: FarmerOrderItemStatusUpdate,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        farmer_id = get_farmer_id(user_db, user_id)

        # Find only an order item belonging to this farmer.
        existing = (
            user_db.table("order_items")
            .select("id, order_id, item_status")
            .eq("id", item_id)
            .eq("farmer_id", farmer_id)
            .limit(1)
            .execute()
        )

        if not existing.data:
            raise HTTPException(
                status_code=404,
                detail="Order item not found."
            )

        current_status = existing.data[0]["item_status"]
        new_status = data.item_status

        allowed_transitions = {
            "pending": ["confirmed", "cancelled"],
            "confirmed": ["preparing", "cancelled"],
            "preparing": ["shipped"],
            "shipped": ["delivered"],
            "delivered": [],
            "cancelled": []
        }

        if new_status not in allowed_transitions.get(current_status, []):
            raise HTTPException(
                status_code=409,
                detail=f"Cannot change status from {current_status} to {new_status}."
            )

        result = (
            user_db.table("order_items")
            .update({"item_status": new_status})
            .eq("id", item_id)
            .eq("farmer_id", farmer_id)
            .select("id, order_id, item_status")
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=409,
                detail="Order item could not be updated."
            )

        return {
            "success": True,
            "message": "Order item status updated successfully!",
            "item": result.data[0]
        }

    except HTTPException:
        raise
    except Exception as e:
        print("FARMER ORDER STATUS ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to update order item status."
        )
