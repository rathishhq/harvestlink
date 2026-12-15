
import hashlib
import uuid
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Depends, HTTPException

from app.routes.auth_routes import get_current_user
from app.database import supabase_admin
from app.config import (
    PAYU_KEY,
    PAYU_SALT,
    PAYU_BASE_URL,
    PAYU_SUCCESS_URL,
    PAYU_FAILURE_URL,
)

router = APIRouter(
    prefix="/api/payments",
    tags=["Payments"]
)


@router.get("/health")
def payment_health():
    return {
        "success": True,
        "message": "FarmConnect payment module is ready!"
    }


@router.post("/initiate/{order_id}")
def initiate_payment(
    order_id: str,
    current_user=Depends(get_current_user)
):
    # 1. Check PayU configuration
    if not all([
        PAYU_KEY,
        PAYU_SALT,
        PAYU_BASE_URL,
        PAYU_SUCCESS_URL,
        PAYU_FAILURE_URL
    ]):
        raise HTTPException(
            status_code=503,
            detail="Payment gateway configuration is incomplete."
        )

    # 2. Validate order ID
    try:
        uuid.UUID(order_id)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid order ID."
        )

    user_id = str(current_user.id)

    # 3. Fetch the order using the server-side admin client.
    # Ownership is checked explicitly below.
    try:
        order_result = (
            supabase_admin.table("orders")
            .select(
                "id, consumer_id, total_amount, payment_status"
            )
            .eq("id", order_id)
            .execute()
        )

        if not order_result.data:
            raise HTTPException(
                status_code=404,
                detail="Order not found."
            )

        order = order_result.data[0]

        if str(order["consumer_id"]) != user_id:
            raise HTTPException(
                status_code=403,
                detail="You cannot pay for another consumer's order."
            )

        if order["payment_status"] == "success":
            raise HTTPException(
                status_code=409,
                detail="This order has already been paid."
            )

        amount = Decimal(str(order["total_amount"])).quantize(
            Decimal("0.01")
        )

        if amount <= 0:
            raise HTTPException(
                status_code=400,
                detail="Invalid order amount."
            )

        # 4. Check for an already successful payment
        existing = (
            supabase_admin.table("payments")
            .select("id")
            .eq("order_id", order_id)
            .eq("status", "success")
            .execute()
        )

        if existing.data:
            raise HTTPException(
                status_code=409,
                detail="A successful payment already exists for this order."
            )

        # 5. Fetch the consumer profile
        profile_result = (
            supabase_admin.table("profiles")
            .select("full_name, phone")
            .eq("id", user_id)
            .execute()
        )

        if not profile_result.data:
            raise HTTPException(
                status_code=404,
                detail="Consumer profile not found."
            )

        profile = profile_result.data[0]

        email = current_user.email
        firstname = (profile.get("full_name") or "").strip()
        phone = (profile.get("phone") or "").strip()

        if not email or not firstname or not phone:
            raise HTTPException(
                status_code=400,
                detail="Your profile must have a name, phone number and email."
            )

        # 6. Generate a unique transaction ID
        txnid = "FC" + uuid.uuid4().hex[:20]

        amount_string = format(amount, ".2f")
        productinfo = "FarmConnect Order " + order_id[:8]

        # 7. Generate PayU SHA-512 request hash
        hash_parts = [
            PAYU_KEY,
            txnid,
            amount_string,
            productinfo,
            firstname,
            email,
            "", "", "", "", "",
            "", "", "", "", "", "",
            PAYU_SALT
        ]

        hash_string = "|".join(hash_parts)

        payment_hash = hashlib.sha512(
            hash_string.encode("utf-8")
        ).hexdigest()

        # 8. Save the transaction before sending the customer to PayU
        payment_record = {
            "order_id": order_id,
            "consumer_id": user_id,
            "transaction_id": txnid,
            "gateway": "payu",
            "amount": amount_string,
            "status": "initiated"
        }

        supabase_admin.table("payments").insert(
            payment_record
        ).execute()

        # 9. Return the hosted checkout form fields
        checkout_fields = {
            "key": PAYU_KEY,
            "txnid": txnid,
            "amount": amount_string,
            "productinfo": productinfo,
            "firstname": firstname,
            "email": email,
            "phone": phone,
            "surl": PAYU_SUCCESS_URL,
            "furl": PAYU_FAILURE_URL,
            "hash": payment_hash
        }

        return {
            "success": True,
            "message": "Payment initiated successfully.",
            "payment_url": PAYU_BASE_URL,
            "checkout_method": "POST",
            "checkout_fields": checkout_fields
        }

    except HTTPException:
        raise

    except (InvalidOperation, TypeError, KeyError):
        raise HTTPException(
            status_code=400,
            detail="Unable to process the order amount or profile."
        )

    except Exception as e:
        print("PAYMENT INITIATION ERROR:", repr(e), flush=True)

        raise HTTPException(
            status_code=500,
            detail="Unable to initiate payment."
        )
