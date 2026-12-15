"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Edit3,
  Package,
  Save,
  ShoppingBag,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { submitPayUCheckoutForm } from "@/lib/payu";
import {
  cancelOrder,
  fetchMyOrders,
  fetchMyTransactions,
  initiatePayment,
  isBackendConfigured,
  updateConsumerProfile,
} from "@/services/api";
import type { Order, PaymentRecord } from "@/types/database";

function OrdersContent() {
  const searchParams = useSearchParams();
  const { user, loading: authLoading, setUser } = useAuth();

  const [orders, setOrders] = useState<Order[]>([]);
  const [transactions, setTransactions] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const [editingProfile, setEditingProfile] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const paymentParam = searchParams.get("payment");
  const payErrorParam = searchParams.get("payError");

  const loadOrders = useCallback(async () => {
    if (!user || user.role !== "consumer" || !isBackendConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [ordersRes, txRes] = await Promise.all([
        fetchMyOrders(),
        fetchMyTransactions().catch(() => ({ transactions: [] as PaymentRecord[] })),
      ]);
      setOrders(ordersRes.orders ?? []);
      setTransactions(txRes.transactions ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load your orders."
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      void loadOrders();
    }
  }, [authLoading, loadOrders]);

  const handlePayNow = async (orderId: string) => {
    setBusyOrderId(orderId);
    setError(null);
    try {
      const payRes = await initiatePayment(orderId);
      submitPayUCheckoutForm(payRes.payment_url, payRes.checkout_fields);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to initiate payment."
      );
      setBusyOrderId(null);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setBusyOrderId(orderId);
    setError(null);
    setFeedback(null);
    try {
      const res = await cancelOrder(orderId);
      setFeedback(res.message);
      await loadOrders();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to cancel this order."
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    setError(null);
    try {
      const res = await updateConsumerProfile({
        full_name: fullName.trim(),
        phone: phone.trim(),
      });
      setUser({
        ...user,
        full_name: res.profile.full_name ?? user.full_name,
        phone: res.profile.phone ?? user.phone,
      });
      setEditingProfile(false);
      setFeedback("Consumer profile updated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update profile."
      );
    } finally {
      setSavingProfile(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="h-64 animate-pulse rounded-3xl border border-stone-200 bg-white" />
      </div>
    );
  }

  if (!user || user.role !== "consumer") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-xs">
          <Package className="mx-auto h-10 w-10 text-emerald-700" />
          <h1 className="mt-4 text-2xl font-bold text-stone-900">
            Consumer Sign-In Required
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Sign in as a Consumer to view your order history and profile.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-block rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  const paidOrdersCount = orders.filter(
    (o) => o.payment_status === "success"
  ).length;
  const txByOrder = new Map<string, PaymentRecord>();
  for (const tx of transactions) {
    if (!txByOrder.has(tx.order_id)) txByOrder.set(tx.order_id, tx);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-stone-900">
            My Orders &amp; Account
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Track deliveries, manage payments, and update your contact details.
          </p>
        </div>
        <Link
          href="/marketplace"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          <ShoppingBag className="h-4 w-4" />
          Shop Marketplace
        </Link>
      </div>

      {paymentParam === "success" && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Payment verified successfully! Your order is confirmed.</span>
        </div>
      )}

      {paymentParam === "failed" && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Payment did not complete. You can retry payment below.</span>
        </div>
      )}

      {payErrorParam && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Order created, but payment could not start: {payErrorParam}</span>
        </div>
      )}

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary + Consumer Profile */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs lg:col-span-4">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Consumer Profile
              </span>
              <h2 className="mt-1 text-lg font-bold text-stone-900">
                {user.full_name}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!editingProfile) {
                  setFullName(user.full_name);
                  setPhone(user.phone);
                }
                setEditingProfile((p) => !p);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <Edit3 className="h-3.5 w-3.5" />
              {editingProfile ? "Cancel" : "Edit"}
            </button>
          </div>

          {editingProfile ? (
            <form onSubmit={handleSaveProfile} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-600">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600">
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2 text-sm font-semibold text-white"
              >
                <Save className="h-4 w-4" />
                {savingProfile ? "Saving..." : "Save Changes"}
              </button>
            </form>
          ) : (
            <div className="mt-4 space-y-2 text-sm text-stone-600">
              <p>Email: {user.email}</p>
              <p>Phone: {user.phone || "Not set"}</p>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-stone-100 pt-4">
                <div>
                  <p className="text-xs text-stone-500">Total Orders</p>
                  <p className="text-xl font-bold text-stone-900">
                    {orders.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-stone-500">Paid Orders</p>
                  <p className="text-xl font-bold text-emerald-700">
                    {paidOrdersCount}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4 lg:col-span-8">
          {loading ? (
            <div className="h-48 animate-pulse rounded-3xl border border-stone-200 bg-white" />
          ) : orders.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center">
              <Package className="mx-auto h-10 w-10 text-emerald-600" />
              <p className="mt-3 text-base font-semibold text-stone-900">
                No orders yet
              </p>
              <p className="mt-1 text-sm text-stone-500">
                Your placed orders and payment receipts will appear here.
              </p>
            </div>
          ) : (
            orders.map((order) => {
              const latestTx = txByOrder.get(order.id);
              const canPay =
                order.payment_status !== "success" &&
                order.status !== "cancelled";
              const canCancel =
                order.status !== "cancelled" &&
                order.status !== "shipped" &&
                order.status !== "delivered";

              return (
                <div
                  key={order.id}
                  className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                        Order #{order.id.slice(0, 8)}
                      </p>
                      <p className="mt-0.5 text-xs text-stone-500">
                        Deliver to: {order.delivery_address}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold capitalize text-stone-800">
                        Status: {order.status}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                          order.payment_status === "success"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        Payment: {order.payment_status}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {(order.order_items ?? []).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-sm"
                      >
                        <div>
                          <span className="font-medium text-stone-900">
                            {item.crop_name}
                          </span>{" "}
                          <span className="text-stone-500">
                            × {item.quantity} {item.unit}
                          </span>
                          <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] capitalize text-stone-600">
                            {item.item_status}
                          </span>
                        </div>
                        <span className="font-semibold text-stone-900">
                          ₹{Number(item.subtotal).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {latestTx?.refund_status && (
                    <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                      Refund Status:{" "}
                      <span className="capitalize">
                        {latestTx.refund_status.replace("_", " ")}
                      </span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
                    <p className="text-base font-bold text-stone-900">
                      Total: ₹{Number(order.total_amount).toFixed(2)}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {canPay && (
                        <button
                          type="button"
                          disabled={busyOrderId === order.id}
                          onClick={() => void handlePayNow(order.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Pay Now
                        </button>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          disabled={busyOrderId === order.id}
                          onClick={() => void handleCancelOrder(order.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel Order
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="h-64 animate-pulse rounded-3xl border border-stone-200 bg-white" />
        </div>
      }
    >
      <OrdersContent />
    </Suspense>
  );
}
