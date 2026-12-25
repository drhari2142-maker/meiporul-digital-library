
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

export async function POST(request: Request) {
  console.log("[MEIPORUL WEBHOOK] Request received");

  try {
    // 1. Read the original, unmodified request body
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature");

    if (!signature) {
      console.error("[MEIPORUL WEBHOOK] Missing signature");

      return NextResponse.json(
        { error: "Missing webhook signature." },
        { status: 400 }
      );
    }

    // 2. Load webhook secret
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error("[MEIPORUL WEBHOOK] Webhook secret missing");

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
      console.error("[MEIPORUL WEBHOOK] Invalid signature");

      return NextResponse.json(
        { error: "Invalid webhook signature." },
        { status: 400 }
      );
    }

    console.log("[MEIPORUL WEBHOOK] Signature verified");

    // 4. Parse event after signature verification
    const event = JSON.parse(rawBody);

    console.log("[MEIPORUL WEBHOOK] Event:", event.event);

    // 5. Acknowledge failed payment events
    // A failed attempt may be followed by a successful payment.
    if (event.event === "payment.failed") {
      console.log("[MEIPORUL WEBHOOK] Failed payment event acknowledged");

      return NextResponse.json({
        success: true,
        message: "Failed payment event acknowledged.",
      });
    }

    // 6. Ignore events we do not process
    if (event.event !== "payment.captured") {
      console.log("[MEIPORUL WEBHOOK] Event ignored:", event.event);

      return NextResponse.json({
        success: true,
        message: "Event ignored.",
      });
    }

    // 7. Extract captured payment
    const payment = event.payload?.payment?.entity;

    if (!payment) {
      console.error("[MEIPORUL WEBHOOK] Payment information missing");

      return NextResponse.json(
        { error: "Payment information missing." },
        { status: 400 }
      );
    }

    // 8. Validate captured payment
    if (
      payment.status !== "captured" ||
      payment.captured !== true ||
      typeof payment.order_id !== "string" ||
      typeof payment.id !== "string" ||
      payment.currency !== "INR"
    ) {
      console.error("[MEIPORUL WEBHOOK] Invalid captured payment");

      return NextResponse.json(
        { error: "Payment is not a valid captured payment." },
        { status: 400 }
      );
    }

    // 9. Check Supabase configuration
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceKey) {
      console.error("[MEIPORUL WEBHOOK] Supabase configuration missing");

      return NextResponse.json(
        { error: "Database configuration is incomplete." },
        { status: 500 }
      );
    }

    // 10. Create privileged Supabase client
    const admin = createSupabaseClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // 11. Find purchase using Razorpay order ID
    const { data: purchase, error: lookupError } = await admin
      .from("purchases")
      .select(
        "id, amount_inr, razorpay_order_id, razorpay_payment_id, status"
      )
      .eq("razorpay_order_id", payment.order_id)
      .maybeSingle();

    if (lookupError) {
      console.error("[MEIPORUL WEBHOOK] Purchase lookup failed:", lookupError);

      return NextResponse.json(
        { error: "Could not retrieve purchase." },
        { status: 500 }
      );
    }

    if (!purchase) {
      console.error("[MEIPORUL WEBHOOK] Purchase not found");

      return NextResponse.json(
        { error: "Purchase not found." },
        { status: 404 }
      );
    }

    // 12. Verify amount
    const expectedAmount = Number(purchase.amount_inr) * 100;

    if (
      !Number.isSafeInteger(expectedAmount) ||
      payment.amount !== expectedAmount
    ) {
      console.error("[MEIPORUL WEBHOOK] Amount mismatch");

      return NextResponse.json(
        { error: "Payment amount does not match purchase." },
        { status: 400 }
      );
    }

    // 13. Idempotency: avoid processing the same payment twice
    if (purchase.status === "paid") {
      if (purchase.razorpay_payment_id === payment.id) {
        console.log("[MEIPORUL WEBHOOK] Payment already recorded");

        return NextResponse.json({
          success: true,
          message: "Payment already recorded.",
        });
      }

      console.error("[MEIPORUL WEBHOOK] Purchase already paid with another payment");

      return NextResponse.json(
        { error: "Purchase already completed with another payment." },
        { status: 409 }
      );
    }

    if (purchase.status !== "pending") {
      console.error("[MEIPORUL WEBHOOK] Purchase is not pending");

      return NextResponse.json(
        { error: "Purchase is not awaiting payment." },
        { status: 409 }
      );
    }

    // 14. Record successful payment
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
      console.error("[MEIPORUL WEBHOOK] Database update failed:", updateError);

      return NextResponse.json(
        { error: "Could not update purchase." },
        { status: 500 }
      );
    }

    if (!updatedPurchase) {
      // Another verified request may have updated this purchase first.
      const { data: latestPurchase, error: latestError } = await admin
        .from("purchases")
        .select("status, razorpay_payment_id")
        .eq("id", purchase.id)
        .maybeSingle();

      if (
        !latestError &&
        latestPurchase?.status === "paid" &&
        latestPurchase.razorpay_payment_id === payment.id
      ) {
        console.log("[MEIPORUL WEBHOOK] Payment already recorded by another request");

        return NextResponse.json({
          success: true,
          message: "Payment already recorded.",
        });
      }

      console.error("[MEIPORUL WEBHOOK] Purchase update conflict");

      return NextResponse.json(
        { error: "Purchase status changed during processing." },
        { status: 409 }
      );
    }

    console.log("[MEIPORUL WEBHOOK] PAYMENT SUCCESSFULLY RECORDED");

    return NextResponse.json({
      success: true,
      message: "Payment recorded successfully.",
    });
  } catch (error) {
    console.error("[MEIPORUL WEBHOOK] Processing error:", error);

    return NextResponse.json(
      { error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}
