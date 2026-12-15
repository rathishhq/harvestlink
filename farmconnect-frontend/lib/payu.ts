"use client";

/**
 * Submit a PayU hosted-checkout form using server-signed checkout_fields.
 * No PayU key/salt computation happens on the frontend.
 */
export function submitPayUCheckoutForm(
  paymentUrl: string,
  checkoutFields: Record<string, string>
): void {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = paymentUrl;

  for (const [key, value] of Object.entries(checkoutFields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = key;
    input.value = value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}
