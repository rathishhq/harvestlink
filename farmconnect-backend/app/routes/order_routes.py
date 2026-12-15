
from datetime import datetime, timezone
from decimal import Decimal
import uuid

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from typing import Literal
from app.database import get_user_supabase, supabase_admin
from app.routes.auth_routes import get_current_user, security
from app.services.notification_service import create_notification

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


def _restore_listing_stock(listing_id: str, quantity: float) -> None:
    """Safely add cancelled item quantity back to listings.quantity."""
    if not listing_id or quantity <= 0:
        return
    listing_res = (
        supabase_admin.table("listings")
        .select("id, quantity, availability")
        .eq("id", listing_id)
        .limit(1)
        .execute()
    )
    if not listing_res.data:
        return
    row = listing_res.data[0]
    current_qty = Decimal(str(row.get("quantity") or 0))
    new_qty = float(current_qty + Decimal(str(quantity)))
    update_fields: dict[str, object] = {"quantity": new_qty}
    if new_qty > 0 and row.get("availability") == "unavailable":
        update_fields["availability"] = "available"
    supabase_admin.table("listings").update(update_fields).eq("id", listing_id).execute()


def _sync_parent_order_status(order_id: str) -> str:
    """Derive and persist parent order status from its order_items."""
    items_res = (
        supabase_admin.table("order_items")
        .select("item_status")
        .eq("order_id", order_id)
        .execute()
    )
    statuses = [str(item.get("item_status")) for item in (items_res.data or [])]
    if not statuses:
        return "pending"

    if all(s == "cancelled" for s in statuses):
        derived = "cancelled"
    else:
        active = [s for s in statuses if s != "cancelled"]
        if all(s == "delivered" for s in active):
            derived = "delivered"
        elif any(s == "shipped" for s in active):
            derived = "shipped"
        elif any(s == "preparing" for s in active):
            derived = "preparing"
        elif any(s == "confirmed" for s in active):
            derived = "confirmed"
        else:
            derived = "pending"

    update_payload: dict[str, object] = {
        "status": derived,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if derived == "cancelled":
        update_payload["cancelled_at"] = datetime.now(timezone.utc).isoformat()

    supabase_admin.table("orders").update(update_payload).eq("id", order_id).execute()
    return derived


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

        payload = result.data
        order_id = (
            payload.get("order_id")
            if isinstance(payload, dict)
            else None
        )
        if order_id:
            create_notification(
                user_id=user_id,
                event_type="order_created",
                title="Order placed",
                message=f"Your order #{str(order_id)[:8]} has been placed. Complete payment to confirm fulfillment.",
                related_id=str(order_id),
                dedupe_key=f"order_created:{order_id}",
            )
            try:
                items_res = (
                    supabase_admin.table("order_items")
                    .select("farmer_id, crop_name, farmers(user_id)")
                    .eq("order_id", str(order_id))
                    .execute()
                )
                notified_farmers: set[str] = set()
                for item in items_res.data or []:
                    farmer_info = item.get("farmers")
                    farmer_uid = (
                        farmer_info.get("user_id")
                        if isinstance(farmer_info, dict)
                        else None
                    )
                    if farmer_uid and farmer_uid not in notified_farmers:
                        notified_farmers.add(str(farmer_uid))
                        create_notification(
                            user_id=str(farmer_uid),
                            event_type="new_order_received",
                            title="New order received",
                            message=f"You received a new order (#{str(order_id)[:8]}).",
                            related_id=str(order_id),
                            dedupe_key=f"new_order_received:{order_id}:{farmer_uid}",
                        )
            except Exception:
                pass

        return payload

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


@router.post("/{order_id}/cancel")
def cancel_consumer_order(
    order_id: str,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Cancel a consumer's order when permitted and restore item inventory once."""
    try:
        uuid.UUID(order_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid order ID.")

    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)
        verify_consumer(user_db, user_id)

        order_res = (
            supabase_admin.table("orders")
            .select("id, consumer_id, status, payment_status")
            .eq("id", order_id)
            .limit(1)
            .execute()
        )
        if not order_res.data:
            raise HTTPException(status_code=404, detail="Order not found.")

        order = order_res.data[0]
        if str(order["consumer_id"]) != user_id:
            raise HTTPException(
                status_code=403,
                detail="You cannot cancel another consumer's order.",
            )

        if order["status"] == "cancelled":
            raise HTTPException(
                status_code=409,
                detail="This order has already been cancelled.",
            )

        if order["status"] in ("shipped", "delivered"):
            raise HTTPException(
                status_code=409,
                detail=f"Cannot cancel an order that is already {order['status']}.",
            )

        items_res = (
            supabase_admin.table("order_items")
            .select("id, listing_id, farmer_id, quantity, item_status")
            .eq("order_id", order_id)
            .execute()
        )
        items = items_res.data or []
        if any(i.get("item_status") in ("shipped", "delivered") for i in items):
            raise HTTPException(
                status_code=409,
                detail="Cannot cancel order because one or more items have already shipped.",
            )

        now_iso = datetime.now(timezone.utc).isoformat()
        for item in items:
            if item.get("item_status") == "cancelled":
                continue
            updated_item = (
                supabase_admin.table("order_items")
                .update({"item_status": "cancelled"})
                .eq("id", item["id"])
                .neq("item_status", "cancelled")
                .select("id")
                .execute()
            )
            if updated_item.data:
                _restore_listing_stock(
                    str(item.get("listing_id") or ""),
                    float(item.get("quantity") or 0),
                )

        supabase_admin.table("orders").update(
            {
                "status": "cancelled",
                "cancelled_at": now_iso,
                "updated_at": now_iso,
            }
        ).eq("id", order_id).execute()

        refund_note = None
        if order.get("payment_status") == "success":
            supabase_admin.table("payments").update(
                {
                    "refund_status": "pending_manual",
                    "updated_at": now_iso,
                }
            ).eq("order_id", order_id).eq("status", "success").execute()
            refund_note = "Refund queued for processing."

        create_notification(
            user_id=user_id,
            event_type="order_cancelled",
            title="Order cancelled",
            message=f"Order #{order_id[:8]} was cancelled.{' ' + refund_note if refund_note else ''}",
            related_id=order_id,
            dedupe_key=f"order_cancelled:{order_id}:{user_id}",
        )

        return {
            "success": True,
            "message": "Order cancelled and inventory restored.",
            "order_id": order_id,
            "status": "cancelled",
            "refund_status": "pending_manual" if refund_note else None,
        }
    except HTTPException:
        raise
    except Exception as exc:
        print("CANCEL ORDER ERROR:", repr(exc), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to cancel order.",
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
            .select("id, order_id, listing_id, quantity, item_status, crop_name")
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

        item_row = existing.data[0]
        current_status = item_row["item_status"]
        new_status = data.item_status
        order_id = str(item_row["order_id"])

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

        order_res = (
            supabase_admin.table("orders")
            .select("id, consumer_id, payment_status, payment_method, status")
            .eq("id", order_id)
            .limit(1)
            .execute()
        )
        order_row = order_res.data[0] if order_res.data else None
        if (
            new_status != "cancelled"
            and order_row
            and order_row.get("payment_status") != "success"
            and order_row.get("payment_method") != "cod"
        ):
            raise HTTPException(
                status_code=409,
                detail="Order payment must be completed before confirming or fulfilling items.",
            )

        result = (
            user_db.table("order_items")
            .update({"item_status": new_status})
            .eq("id", item_id)
            .eq("farmer_id", farmer_id)
            .eq("item_status", current_status)
            .select("id, order_id, item_status")
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=409,
                detail="Order item could not be updated."
            )

        if new_status == "cancelled":
            _restore_listing_stock(
                str(item_row.get("listing_id") or ""),
                float(item_row.get("quantity") or 0),
            )

        parent_status = _sync_parent_order_status(order_id)

        if order_row and order_row.get("consumer_id"):
            crop_label = item_row.get("crop_name") or "Order item"
            create_notification(
                user_id=str(order_row["consumer_id"]),
                event_type=f"order_{new_status}",
                title=f"Order item {new_status}",
                message=f"{crop_label} in order #{order_id[:8]} is now {new_status}.",
                related_id=order_id,
                dedupe_key=f"order_item_status:{item_id}:{new_status}",
            )

        return {
            "success": True,
            "message": "Order item status updated successfully!",
            "item": result.data[0],
            "order_status": parent_status,
        }

    except HTTPException:
        raise
    except Exception as e:
        print("FARMER ORDER STATUS ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to update order item status."
        )
