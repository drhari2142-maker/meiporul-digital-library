
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import Razorpay from "razorpay";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // 1. Authenticate student
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to verify your payment." },
        { status: 401 }
      );
    }

    // 2. Read payment details
    const body = await request.json();

    const orderId = body?.razorpay_order_id;
    const paymentId = body?.razorpay_payment_id;
    const signature = body?.razorpay_signature;

    if (
      typeof orderId !== "string" ||
      typeof paymentId !== "string" ||
      typeof signature !== "string" ||
      !orderId.trim() ||
      !paymentId.trim() ||
      !signature.trim()
    ) {
      return NextResponse.json(
        { error: "Invalid payment verification details." },
        { status: 400 }
      );
    }

    // 3. Check server configuration
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const razorpayKeyId = process.env.RAZORPAY_KEY_ID;
    const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET;

    if (
      !supabaseUrl ||
      !serviceKey ||
      !razorpayKeyId ||
      !razorpayKeySecret
    ) {
      console.error("Payment verification configuration is incomplete.");

      return NextResponse.json(
        { error: "Payment verification is temporarily unavailable." },
        { status: 500 }
      );
    }

    // 4. Create privileged Supabase client
    const admin = createSupabaseClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // 5. Find purchase belonging to this student and order
    const { data: purchase, error: purchaseError } = await admin
      .from("purchases")
      .select("id, user_id, product_id, amount_inr, razorpay_order_id, razorpay_payment_id, status")
      .eq("razorpay_order_id", orderId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (purchaseError) {
      console.error("PURCHASE LOOKUP ERROR:", purchaseError);

      return NextResponse.json(
        { error: "Could not retrieve purchase details." },
        { status: 500 }
      );
    }

    if (!purchase) {
      return NextResponse.json(
        { error: "Purchase not found." },
        { status: 404 }
      );
    }

    // 6. Handle an already verified purchase safely
    if (purchase.status === "paid") {
      if (purchase.razorpay_payment_id === paymentId) {
        return NextResponse.json({
          success: true,
          message: "Payment already verified.",
        });
      }

      return NextResponse.json(
        { error: "This purchase has already been completed." },
        { status: 409 }
      );
    }

    if (purchase.status !== "pending") {
      return NextResponse.json(
        { error: "This purchase is not awaiting payment." },
        { status: 409 }
      );
    }

    // 7. Verify Razorpay signature using HMAC-SHA256
    const expectedSignature = createHmac(
      "sha256",
      razorpayKeySecret
    )
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature, "hex");
    const receivedBuffer = Buffer.from(signature, "hex");

    if (
      receivedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      return NextResponse.json(
        { error: "Payment signature verification failed." },
        { status: 400 }
      );
    }

    // 8. Fetch payment directly from Razorpay
    const razorpay = new Razorpay({
      key_id: razorpayKeyId,
      key_secret: razorpayKeySecret,
    });

    const payment = await razorpay.payments.fetch(paymentId);

    // 9. Verify payment matches the stored purchase
    const expectedAmount = Number(purchase.amount_inr) * 100;

    if (
      payment.order_id !== orderId ||
      payment.amount !== expectedAmount ||
      payment.currency !== "INR"
    ) {
      return NextResponse.json(
        { error: "Payment details do not match this purchase." },
        { status: 400 }
      );
    }

    if (payment.status !== "captured") {
      return NextResponse.json(
        {
          error:
            "Payment has not yet been captured. Please wait and try again.",
        },
        { status: 409 }
      );
    }

    // 10. Mark purchase as paid
    const { data: updatedPurchase, error: updateError } = await admin
      .from("purchases")
      .update({
        status: "paid",
        razorpay_payment_id: paymentId,
        paid_at: new Date().toISOString(),
      })
      .eq("id", purchase.id)
      .eq("user_id", user.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (updateError) {
      console.error("PURCHASE UPDATE ERROR:", updateError);

      return NextResponse.json(
        { error: "Payment was received but purchase confirmation failed. Please contact support." },
        { status: 500 }
      );
    }

    if (!updatedPurchase) {
      return NextResponse.json(
        { error: "Purchase status changed. Please refresh and check your purchase." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Payment verified successfully.",
    });
  } catch (error) {
    console.error("RAZORPAY VERIFICATION ERROR:", error);

    return NextResponse.json(
      { error: "Unable to verify payment. Please try again." },
      { status: 500 }
    );
  }
}
