"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { submitPayUCheckoutForm } from "@/lib/payu";
import {
  checkoutCart,
  clearCart,
  fetchCart,
  initiatePayment,
  isBackendConfigured,
  removeCartItem,
  updateCartItem,
} from "@/services/api";
import type { CartItem } from "@/types/database";

export default function CartPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [items, setItems] = useState<CartItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [checkingOut, setCheckingOut] = useState(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const loadCart = useCallback(async () => {
    if (!user || user.role !== "consumer" || !isBackendConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCart();
      setItems(res.items ?? []);
      setTotal(res.total ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load cart.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      void loadCart();
    }
  }, [authLoading, loadCart]);

  const handleQtyChange = async (item: CartItem, nextQty: number) => {
    if (nextQty <= 0) {
      await handleRemove(item.id);
      return;
    }
    if (nextQty > item.listings.quantity) {
      setError(
        `Only ${item.listings.quantity} ${item.listings.unit} available in stock.`
      );
      return;
    }
    setBusyItemId(item.id);
    setError(null);
    try {
      await updateCartItem(item.id, nextQty);
      await loadCart();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update quantity."
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleRemove = async (itemId: string) => {
    setBusyItemId(itemId);
    setError(null);
    try {
      await removeCartItem(itemId);
      setFeedback("Item removed from cart.");
      await loadCart();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove item."
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleClear = async () => {
    setError(null);
    try {
      await clearCart();
      setItems([]);
      setTotal(0);
      setFeedback("Cart cleared.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to clear cart.");
    }
  };

  const handleCheckoutAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkingOut) return;
    setError(null);
    setFeedback(null);

    const trimmedAddress = deliveryAddress.trim();
    if (trimmedAddress.length < 5) {
      setError("Please enter a valid delivery address (at least 5 characters).");
      return;
    }

    setCheckingOut(true);
    try {
      const checkoutRes = await checkoutCart(trimmedAddress);
      const orderId = checkoutRes.order_id;
      if (!orderId) {
        setFeedback("Order placed! Redirecting to your orders...");
        router.push("/orders");
        return;
      }

      try {
        const payRes = await initiatePayment(orderId);
        submitPayUCheckoutForm(payRes.payment_url, payRes.checkout_fields);
      } catch (payErr) {
        // Order is already created; send consumer to /orders to complete payment or inspect status
        router.push(
          `/orders?created=${encodeURIComponent(orderId)}&payError=${encodeURIComponent(
            payErr instanceof Error ? payErr.message : "Payment initiation pending"
          )}`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Checkout failed. Please check item availability."
      );
      setCheckingOut(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="h-64 animate-pulse rounded-3xl border border-stone-200 bg-white" />
      </div>
    );
  }

  if (!user || user.role !== "consumer") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-xs">
          <ShoppingCart className="mx-auto h-10 w-10 text-emerald-700" />
          <h1 className="mt-4 text-2xl font-bold text-stone-900">
            Consumer Sign-In Required
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Sign in with a Consumer account to view your cart and place orders.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-block rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-stone-900">
            Shopping Cart
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Review fresh produce quantities and complete checkout securely.
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => void handleClear()}
            className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            Clear Cart
          </button>
        )}
      </div>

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

      {loading ? (
        <div className="h-64 animate-pulse rounded-3xl border border-stone-200 bg-white" />
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <ShoppingBag className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 text-lg font-semibold text-stone-900">
            Your cart is empty
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            Browse verified local harvests and add produce to your cart.
          </p>
          <Link
            href="/marketplace"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Browse Marketplace
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            {items.map((item) => {
              const listing = item.listings;
              const cropName = listing.crops?.crop_name ?? "Crop Listing";
              const farmerLoc = listing.farmers
                ? `${listing.farmers.village}, ${listing.farmers.district}`
                : "Local Farm";
              const unavailable =
                listing.availability !== "available" || listing.quantity <= 0;
              const lineTotal =
                Number(item.quantity) * Number(listing.price);

              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center"
                >
                  <div>
                    <h2 className="text-base font-bold text-stone-900">
                      {cropName}
                    </h2>
                    <p className="text-xs text-stone-500">{farmerLoc}</p>
                    <p className="mt-1 text-sm font-semibold text-emerald-800">
                      ₹{listing.price} / {listing.unit}
                    </p>
                    {unavailable && (
                      <p className="mt-1 text-xs font-semibold text-rose-700">
                        Currently unavailable — remove before checkout
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center rounded-xl border border-stone-200 bg-stone-50">
                      <button
                        type="button"
                        disabled={busyItemId === item.id}
                        onClick={() =>
                          void handleQtyChange(item, Number(item.quantity) - 1)
                        }
                        className="p-2 text-stone-600 hover:text-stone-900"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-10 text-center text-sm font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busyItemId === item.id}
                        onClick={() =>
                          void handleQtyChange(item, Number(item.quantity) + 1)
                        }
                        className="p-2 text-stone-600 hover:text-stone-900"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <p className="min-w-20 text-right text-sm font-bold text-stone-900">
                      ₹{lineTotal.toFixed(2)}
                    </p>

                    <button
                      type="button"
                      disabled={busyItemId === item.id}
                      onClick={() => void handleRemove(item.id)}
                      className="rounded-lg border border-rose-200 p-2 text-rose-700 hover:bg-rose-50"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-5">
            <form
              onSubmit={handleCheckoutAndPay}
              className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs space-y-5"
            >
              <h2 className="text-lg font-bold text-stone-900">
                Checkout Summary
              </h2>

              <div className="flex items-center justify-between border-b border-stone-100 pb-4">
                <span className="text-sm text-stone-600">
                  Order Total ({items.length}{" "}
                  {items.length === 1 ? "item" : "items"})
                </span>
                <span className="text-2xl font-bold text-emerald-800">
                  ₹{total.toFixed(2)}
                </span>
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-700">
                  Delivery Address
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  maxLength={500}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="House/Flat No., Street, Landmark, City, PIN..."
                  className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <button
                type="submit"
                disabled={checkingOut}
                className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
              >
                {checkingOut
                  ? "Processing Checkout..."
                  : "Place Order & Pay with PayU"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
