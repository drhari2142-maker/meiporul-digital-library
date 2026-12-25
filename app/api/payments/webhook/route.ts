
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // 1. Read the original request body
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature");

    if (!signature) {
      return NextResponse.json(
        { error: "Missing webhook signature." },
        { status: 400 }
      );
    }

    // 2. Get webhook secret
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error("Razorpay webhook secret is missing.");

      return NextResponse.json(
        { error: "Webhook configuration is incomplete." },
        { status: 500 }
      );
    }

    // 3. Verify Razorpay signature
    const expectedSignature = createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature, "hex");
    const receivedBuffer = Buffer.from(signature, "hex");

    if (
      receivedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      return NextResponse.json(
        { error: "Invalid webhook signature." },
        { status: 400 }
      );
    }

    // 4. Parse verified event
    const event = JSON.parse(rawBody);

    // 5. Acknowledge failed attempts.
    // Keep the order pending because another attempt may succeed.
    if (event.event === "payment.failed") {
      return NextResponse.json({
        success: true,
        message: "Failed payment event acknowledged.",
      });
    }

    // Only process payment.captured in this handler
    if (event.event !== "payment.captured") {
      return NextResponse.json({
        success: true,
        message: "Event ignored.",
      });
    }

    const payment = event.payload?.payment?.entity;

    if (!payment) {
      return NextResponse.json(
        { error: "Payment information missing." },
        { status: 400 }
      );
    }

    // 6. Validate captured payment
    if (
      payment.status !== "captured" ||
      payment.captured !== true ||
      typeof payment.order_id !== "string" ||
      typeof payment.id !== "string" ||
      payment.currency !== "INR"
    ) {
      return NextResponse.json(
        { error: "Invalid captured payment details." },
        { status: 400 }
      );
    }

    // 7. Check Supabase configuration
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceKey) {
      console.error("Supabase webhook configuration is incomplete.");

      return NextResponse.json(
        { error: "Database configuration is incomplete." },
        { status: 500 }
      );
    }

    const admin = createSupabaseClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // 8. Find matching purchase
    const { data: purchase, error: lookupError } = await admin
      .from("purchases")
      .select(
        "id, amount_inr, razorpay_order_id, razorpay_payment_id, status"
      )
      .eq("razorpay_order_id", payment.order_id)
      .maybeSingle();

    if (lookupError) {
      console.error("WEBHOOK PURCHASE LOOKUP ERROR:", lookupError);

      return NextResponse.json(
        { error: "Could not retrieve purchase." },
        { status: 500 }
      );
    }

    if (!purchase) {
      console.error("Unknown Razorpay order:", payment.order_id);

      return NextResponse.json(
        { error: "Purchase not found." },
        { status: 404 }
      );
    }

    // 9. Verify amount
    const expectedAmount = Number(purchase.amount_inr) * 100;

    if (
      !Number.isSafeInteger(expectedAmount) ||
      payment.amount !== expectedAmount
    ) {
      console.error("WEBHOOK AMOUNT MISMATCH:", payment.order_id);

      return NextResponse.json(
        { error: "Payment amount does not match purchase." },
        { status: 400 }
      );
    }

    // 10. Idempotency: repeated delivery of the same event
    if (purchase.status === "paid") {
      if (purchase.razorpay_payment_id === payment.id) {
        return NextResponse.json({
          success: true,
          message: "Payment already recorded.",
        });
      }

      console.error("Different payment received for paid purchase.");

      return NextResponse.json(
        { error: "Purchase already completed with another payment." },
        { status: 409 }
      );
    }

    if (purchase.status !== "pending") {
      return NextResponse.json(
        { error: "Purchase is not awaiting payment." },
        { status: 409 }
      );
    }

    // 11. Update purchase atomically from pending to paid
    const { data: updatedPurchase, error: updateError } = await admin
      .from("purchases")
      .update({
        status: "paid",
        razorpay_payment_id: payment.id,
        paid_at: new Date().toISOString(),
      })
      .eq("id", purchase.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (updateError) {
      console.error("WEBHOOK PURCHASE UPDATE ERROR:", updateError);

      return NextResponse.json(
        { error: "Could not update purchase." },
        { status: 500 }
      );
    }

    if (!updatedPurchase) {
      // Another request may have completed verification simultaneously.
      // Razorpay can retry this event safely.
      return NextResponse.json(
        { error: "Purchase status changed during processing." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Payment recorded successfully.",
    });
  } catch (error) {
    console.error("RAZORPAY WEBHOOK ERROR:", error);

    return NextResponse.json(
      { error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}
