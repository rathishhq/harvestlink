
from datetime import datetime, timezone
import hashlib
import hmac
import uuid
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel

from app.routes.admin_routes import get_current_admin
from app.routes.auth_routes import get_current_user
from app.database import supabase_admin
from app.config import (
    FRONTEND_URL,
    PAYU_KEY,
    PAYU_SALT,
    PAYU_BASE_URL,
    PAYU_SUCCESS_URL,
    PAYU_FAILURE_URL,
)
from app.services.notification_service import create_notification


class RefundRequest(BaseModel):
    refund_reference: str | None = None
    reason: str | None = None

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
                "id, consumer_id, total_amount, status, payment_status"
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

        if order.get("status") == "cancelled":
            raise HTTPException(
                status_code=409,
                detail="Cannot initiate payment for a cancelled order."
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


def compute_payu_response_hash(form_data: dict[str, str], salt: str) -> str:
    """
    Compute the official PayU reverse SHA-512 response hash.

    Format: [additionalCharges|]SALT|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key
    """
    parts = [
        salt,
        form_data.get("status", ""),
        "", "", "", "", "",
        form_data.get("udf5", ""),
        form_data.get("udf4", ""),
        form_data.get("udf3", ""),
        form_data.get("udf2", ""),
        form_data.get("udf1", ""),
        form_data.get("email", ""),
        form_data.get("firstname", ""),
        form_data.get("productinfo", ""),
        form_data.get("amount", ""),
        form_data.get("txnid", ""),
        form_data.get("key", ""),
    ]
    additional_charges = form_data.get("additionalCharges", "").strip()
    if additional_charges:
        parts.insert(0, additional_charges)

    return hashlib.sha512("|".join(parts).encode("utf-8")).hexdigest().lower()


def verify_payu_response_hash(form_data: dict[str, str], salt: str) -> bool:
    received = (form_data.get("hash") or "").strip().lower()
    if not received or not salt:
        return False
    expected = compute_payu_response_hash(form_data, salt)
    return hmac.compare_digest(expected, received)


async def _extract_callback_fields(request: Request) -> dict[str, str]:
    content_type = request.headers.get("content-type", "")
    if "application/json" in content_type:
        body = await request.json()
        return {str(k): "" if v is None else str(v) for k, v in (body or {}).items()}
    form = await request.form()
    return {str(k): "" if v is None else str(v) for k, v in form.items()}


def _process_verified_payu_callback(fields: dict[str, str]) -> dict:
    if not PAYU_KEY or not PAYU_SALT:
        raise HTTPException(
            status_code=503,
            detail="Payment gateway configuration is incomplete.",
        )

    txnid = (fields.get("txnid") or "").strip()
    posted_key = (fields.get("key") or "").strip()
    status_raw = (fields.get("status") or "").strip().lower()
    amount_raw = (fields.get("amount") or "").strip()

    if not txnid or not fields.get("hash"):
        raise HTTPException(status_code=400, detail="Missing transaction ID or signature.")

    if posted_key and posted_key != PAYU_KEY:
        raise HTTPException(status_code=400, detail="Merchant key mismatch.")

    if not verify_payu_response_hash(fields, PAYU_SALT):
        raise HTTPException(status_code=400, detail="Invalid payment signature.")

    pay_res = (
        supabase_admin.table("payments")
        .select("id, order_id, consumer_id, amount, status")
        .eq("transaction_id", txnid)
        .limit(1)
        .execute()
    )
    if not pay_res.data:
        raise HTTPException(status_code=404, detail="Transaction not found.")

    payment = pay_res.data[0]
    order_id = str(payment["order_id"])

    try:
        expected_amount = Decimal(str(payment["amount"])).quantize(Decimal("0.01"))
        received_amount = Decimal(amount_raw).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError):
        raise HTTPException(status_code=400, detail="Invalid payment amount.")

    if received_amount != expected_amount:
        raise HTTPException(status_code=400, detail="Payment amount mismatch.")

    # Idempotency: if already marked success, return without re-applying side effects
    if payment["status"] == "success":
        return {
            "success": True,
            "duplicate": True,
            "payment_status": "success",
            "order_id": order_id,
            "transaction_id": txnid,
        }

    new_payment_status = "success" if status_raw == "success" else "failed"
    now_iso = datetime.now(timezone.utc).isoformat()

    safe_raw = {k: v for k, v in fields.items() if k != "hash"}
    supabase_admin.table("payments").update(
        {
            "status": new_payment_status,
            "provider_reference": fields.get("mihpayid") or None,
            "payment_mode": fields.get("mode") or None,
            "bank_ref_num": fields.get("bank_ref_num") or None,
            "error_message": fields.get("error_Message") or fields.get("field9") or None,
            "raw_callback": safe_raw,
            "verified_at": now_iso,
            "updated_at": now_iso,
        }
    ).eq("id", payment["id"]).execute()

    order_updates: dict[str, object] = {
        "payment_status": new_payment_status,
        "updated_at": now_iso,
    }
    if new_payment_status == "success":
        order_res = (
            supabase_admin.table("orders")
            .select("status")
            .eq("id", order_id)
            .limit(1)
            .execute()
        )
        if order_res.data and order_res.data[0].get("status") == "pending":
            order_updates["status"] = "confirmed"

    supabase_admin.table("orders").update(order_updates).eq("id", order_id).execute()

    consumer_id = str(payment.get("consumer_id") or "")
    if consumer_id:
        if new_payment_status == "success":
            create_notification(
                user_id=consumer_id,
                event_type="payment_success",
                title="Payment confirmed",
                message=f"Payment for order #{order_id[:8]} succeeded (Txn: {txnid}).",
                related_id=order_id,
                dedupe_key=f"payment_success:{txnid}",
            )
        else:
            create_notification(
                user_id=consumer_id,
                event_type="payment_failed",
                title="Payment failed",
                message=f"Payment for order #{order_id[:8]} failed. You can retry from your orders page.",
                related_id=order_id,
                dedupe_key=f"payment_failed:{txnid}",
            )

    return {
        "success": True,
        "duplicate": False,
        "payment_status": new_payment_status,
        "order_id": order_id,
        "transaction_id": txnid,
    }


def _callback_response(request: Request, outcome: dict):
    accept = request.headers.get("accept", "")
    if "text/html" in accept:
        status_param = outcome["payment_status"]
        redirect_url = (
            f"{FRONTEND_URL}/orders?payment={status_param}&order_id={outcome['order_id']}"
        )
        return RedirectResponse(url=redirect_url, status_code=303)
    return JSONResponse(content=outcome, status_code=200)


@router.post("/payu/callback")
async def payu_callback(request: Request):
    """Verify PayU callback signature and update payment and order records."""
    fields = await _extract_callback_fields(request)
    outcome = _process_verified_payu_callback(fields)
    return _callback_response(request, outcome)


@router.post("/payu/success")
async def payu_success_callback(request: Request):
    """Handle PayU surl POST callbacks with full cryptographic signature verification."""
    fields = await _extract_callback_fields(request)
    outcome = _process_verified_payu_callback(fields)
    return _callback_response(request, outcome)


@router.post("/payu/failure")
async def payu_failure_callback(request: Request):
    """Handle PayU furl POST callbacks with full cryptographic signature verification."""
    fields = await _extract_callback_fields(request)
    outcome = _process_verified_payu_callback(fields)
    return _callback_response(request, outcome)


@router.get("/my-transactions")
def get_my_transactions(current_user=Depends(get_current_user)):
    """Return the signed-in consumer's payment history."""
    try:
        user_id = str(current_user.id)
        result = (
            supabase_admin.table("payments")
            .select(
                "id, order_id, transaction_id, gateway, amount, status, "
                "provider_reference, payment_mode, refund_status, refund_amount, created_at, verified_at"
            )
            .eq("consumer_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
        transactions = result.data or []
        return {
            "success": True,
            "count": len(transactions),
            "transactions": transactions,
        }
    except Exception as exc:
        print("MY TRANSACTIONS ERROR:", repr(exc), flush=True)
        raise HTTPException(status_code=500, detail="Unable to load transactions.")


@router.get("/order/{order_id}")
def get_order_payments(order_id: str, current_user=Depends(get_current_user)):
    """Return payment records for an order owned by the current consumer."""
    try:
        uuid.UUID(order_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid order ID.")

    order_res = (
        supabase_admin.table("orders")
        .select("id, consumer_id, payment_status, status")
        .eq("id", order_id)
        .limit(1)
        .execute()
    )
    if not order_res.data:
        raise HTTPException(status_code=404, detail="Order not found.")

    if str(order_res.data[0]["consumer_id"]) != str(current_user.id):
        raise HTTPException(status_code=403, detail="Access denied.")

    pay_res = (
        supabase_admin.table("payments")
        .select(
            "id, transaction_id, gateway, amount, status, provider_reference, "
            "payment_mode, refund_status, refund_amount, created_at, verified_at"
        )
        .eq("order_id", order_id)
        .order("created_at", desc=True)
        .execute()
    )
    return {
        "success": True,
        "order_payment_status": order_res.data[0]["payment_status"],
        "payments": pay_res.data or [],
    }


@router.post("/{order_id}/refund")
def initiate_or_record_refund(
    order_id: str,
    data: RefundRequest | None = Body(default=None),
    current_admin=Depends(get_current_admin),
):
    """
    Record or initiate a refund for a paid order (Admin only).

    Note: PayU Merchant Refund API credentials are not separate in .env, so
    automated provider refund calls are not fabricated; if no external
    refund_reference is provided, the refund is recorded as 'pending_manual'.
    """
    try:
        uuid.UUID(order_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid order ID.")

    pay_res = (
        supabase_admin.table("payments")
        .select("id, consumer_id, amount, status, refund_status")
        .eq("order_id", order_id)
        .eq("status", "success")
        .limit(1)
        .execute()
    )
    if not pay_res.data:
        raise HTTPException(
            status_code=404,
            detail="No successful payment found for this order.",
        )

    payment = pay_res.data[0]
    if payment.get("refund_status") == "refunded":
        raise HTTPException(status_code=409, detail="Payment has already been refunded.")

    now_iso = datetime.now(timezone.utc).isoformat()
    ref = data.refund_reference.strip() if data and data.refund_reference else None
    new_refund_status = "refunded" if ref else "pending_manual"

    supabase_admin.table("payments").update(
        {
            "refund_status": new_refund_status,
            "refund_id": ref,
            "refund_amount": payment["amount"],
            "refunded_at": now_iso if ref else None,
            "updated_at": now_iso,
        }
    ).eq("id", payment["id"]).execute()

    if payment.get("consumer_id"):
        create_notification(
            user_id=str(payment["consumer_id"]),
            event_type="refund_updated",
            title="Refund update",
            message=(
                f"Your refund for order #{order_id[:8]} has been completed (Ref: {ref})."
                if ref
                else f"A refund for order #{order_id[:8]} has been queued for processing."
            ),
            related_id=order_id,
            dedupe_key=f"refund:{order_id}:{new_refund_status}",
        )

    return {
        "success": True,
        "order_id": order_id,
        "refund_status": new_refund_status,
        "refund_id": ref,
    }
