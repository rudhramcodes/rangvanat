import { createHmac, timingSafeEqual } from "node:crypto";
import { RESERVATION_MS, expiredReservation } from './reservations.js';
import { Order } from "./order.model.js";
import { authorizedOrder } from "./order.controller.js";
import { fail } from "../../utils/validate.js";
import { cents } from "./quote.js";
import { env } from "../../config/env.js";

export const razorpayEnabled = () => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
const sign = (secret, data) => createHmac("sha256", secret).update(data).digest("hex");
const sameSig = (a, b) => typeof b === "string" && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const expired = (res) => res.status(409).json({ success: false, code: 'CHECKOUT_EXPIRED', message: 'Your checkout reservation expired. Please retry to check current stock.' });

// Idempotent: only the first successful capture flips the order; later calls just return it.
async function markPaid(gatewayOrderId, paymentId) {
  // One pipeline update so a concurrent verify/webhook never sees "paid" without the fulfillment move.
  // A capture after the reservation expired stays "cancelled + paid" so the studio sees it needs a refund.
  await Order.updateOne(
    { "payment.gateway": "razorpay", "payment.gatewayOrderId": gatewayOrderId, "payment.status": { $ne: "paid" } },
    [
      {
        $set: {
          "payment.status": "paid",
          "payment.transactionId": paymentId,
          "payment.paidAt": "$$NOW",
          "fulfillment.status": { $cond: [{ $eq: ["$fulfillment.status", "received"] }, "in_stitching", "$fulfillment.status"] },
        },
      },
      { $unset: "reservationExpiresAt" },
    ],
  );
  return Order.findOne({ "payment.gateway": "razorpay", "payment.gatewayOrderId": gatewayOrderId });
}

export async function createRazorpayOrder(req, res, next) {
  try {
    if (!razorpayEnabled()) fail("Online payments are not available yet", 503);
    const order = await authorizedOrder(req);
    if (order.payment.gateway !== "razorpay" || order.payment.status === "paid" || !order.stockReserved ||
        order.fulfillment.status !== "received")
      fail("This order cannot be paid online", 409);
    if (order.reservationExpiredAt || await Order.exists({ _id: order._id, ...expiredReservation() })) return expired(res);
    const amount = cents(order.financials.totalAmount);
    let gatewayOrderId = order.payment.gatewayOrderId;
    if (!gatewayOrderId) {
      const r = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: "Basic " + Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64"),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ amount, currency: "INR", receipt: order.orderNumber, notes: { orderNumber: order.orderNumber } }),
      });
      const rz = await r.json().catch(() => ({}));
      if (!r.ok || !rz.id) {
        console.error("Razorpay order create failed:", r.status, rz?.error?.description);
        fail("Payment gateway is unavailable. Please try again or choose Cash on Delivery.", 502);
      }
      // Concurrent retries: the first stored Razorpay order wins and everyone reuses it.
      await Order.updateOne({ _id: order._id, "payment.gatewayOrderId": { $in: ["", null] } }, { $set: { "payment.gatewayOrderId": rz.id } });
      gatewayOrderId = (await Order.findById(order._id).lean()).payment.gatewayOrderId;
    }
    const left = order.reservationExpiresAt ? new Date(order.reservationExpiresAt) - Date.now() : RESERVATION_MS;
    res.json({
      success: true,
      data: {
        keyId: env.RAZORPAY_KEY_ID,
        razorpayOrderId: gatewayOrderId,
        amount,
        currency: "INR",
        expiresInSeconds: Math.max(60, Math.floor(left / 1000)),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyRazorpayPayment(req, res, next) {
  try {
    if (!razorpayEnabled()) fail("Online payments are not available yet", 503);
    const order = await authorizedOrder(req);
    const { razorpay_order_id: rzOrder, razorpay_payment_id: rzPay, razorpay_signature: sig } = req.body || {};
    if (typeof rzOrder !== "string" || typeof rzPay !== "string" || !order.payment.gatewayOrderId ||
        rzOrder !== order.payment.gatewayOrderId ||
        !sameSig(sign(env.RAZORPAY_KEY_SECRET, `${rzOrder}|${rzPay}`), sig))
      fail("Payment could not be verified", 400);
    const paid = await markPaid(rzOrder, rzPay);
    res.json({
      success: true,
      message: "Payment received.",
      data: {
        orderNumber: paid.orderNumber,
        paymentStatus: paid.payment.status,
        fulfillmentStatus: paid.fulfillment.status,
        gateway: "razorpay",
      },
    });
  } catch (err) {
    next(err);
  }
}

// Backstop for customers who close the tab before verify runs. Subscribe to payment.captured.
export async function handleRazorpayWebhook(req, res, next) {
  try {
  if (!env.RAZORPAY_WEBHOOK_SECRET || !req.rawBody ||
      !sameSig(sign(env.RAZORPAY_WEBHOOK_SECRET, req.rawBody), req.headers["x-razorpay-signature"]))
    return res.status(400).json({ success: false, message: "Invalid signature" });
  const p = req.body?.payload?.payment?.entity;
  if (req.body?.event === "payment.captured" && p?.order_id) {
    const order = await Order.findOne({ "payment.gateway": "razorpay", "payment.gatewayOrderId": p.order_id }).lean();
    if (order && p.amount === cents(order.financials.totalAmount) && p.currency === "INR") await markPaid(p.order_id, p.id);
    else console.error("Razorpay webhook: no matching order or amount mismatch for", p.order_id);
  }
  res.json({ success: true });
  } catch (err) {
    next(err); // non-2xx makes Razorpay retry the webhook
  }
}

export async function confirmCodOrder(req, res, next) {
  try {
    const owned = await authorizedOrder(req);
    if (owned.reservationExpiredAt || (owned.fulfillment.status === 'received' &&
        owned.payment.status !== 'paid' && await Order.exists({ _id: owned._id, ...expiredReservation() })))
      return res.status(409).json({ success: false, code: 'CHECKOUT_EXPIRED', message: 'Your checkout reservation expired. Please retry to check current stock.' });
    const order = await Order.findOneAndUpdate(
      {
        _id: owned._id,
        $nor: [expiredReservation()],
        "payment.gateway": { $in: ["none", "cod"] },
        "payment.status": "pending",
        "payment.gatewayOrderId": { $in: ["", null] },
        "payment.transactionId": { $in: ["", null] },
        stockReserved: true,
        "fulfillment.status": "received",
      },
      { $set: { "payment.gateway": "cod", "fulfillment.status": "in_stitching" }, $unset: { reservationExpiresAt: 1 } },
      { new: true },
    );
    const confirmed = order || await Order.findById(owned._id);
    // Retries succeed without changing a confirmed order or rewinding fulfillment.
    if (!confirmed || confirmed.payment.gateway !== "cod" ||
        confirmed.payment.status !== "pending" ||
        confirmed.payment.gatewayOrderId || confirmed.payment.transactionId ||
        !confirmed.stockReserved ||
        !["in_stitching", "dispatched", "delivered"].includes(confirmed.fulfillment.status))
      fail("This order cannot be confirmed for Cash on Delivery", 409);
    return res.json({
      success: true,
      message: "Order confirmed via Cash on Delivery.",
      data: {
        orderNumber: confirmed.orderNumber,
        paymentStatus: confirmed.payment.status,
        fulfillmentStatus: confirmed.fulfillment.status,
        gateway: "cod",
      },
    });
  } catch (err) {
    next(err);
  }
}
