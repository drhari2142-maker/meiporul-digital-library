
import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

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
        { error: "Please log in to purchase this PDF." },
        { status: 401 }
      );
    }

    // 2. Validate product ID
    const body = await request.json();
    const productId = body?.productId;

    if (typeof productId !== "string" || !productId.trim()) {
      return NextResponse.json(
        { error: "Invalid PDF selection." },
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
      console.error("Payment server configuration is incomplete.");

      return NextResponse.json(
        { error: "Payment service is temporarily unavailable." },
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

    // 5. Retrieve published product and actual database price
    const { data: product, error: productError } = await admin
      .from("pdf_products")
      .select("id, title, price_inr, is_published")
      .eq("id", productId)
      .eq("is_published", true)
      .maybeSingle();

    if (productError) {
      console.error("PRODUCT LOOKUP ERROR:", productError);

      return NextResponse.json(
        { error: "Could not retrieve PDF details." },
        { status: 500 }
      );
    }

    if (!product) {
      return NextResponse.json(
        { error: "PDF not found or not published." },
        { status: 404 }
      );
    }

    const priceInRupees = Number(product.price_inr);

    if (
      !Number.isSafeInteger(priceInRupees) ||
      priceInRupees <= 0
    ) {
      return NextResponse.json(
        { error: "This PDF does not require a paid checkout." },
        { status: 400 }
      );
    }

    const amountInPaise = priceInRupees * 100;

    if (!Number.isSafeInteger(amountInPaise)) {
      return NextResponse.json(
        { error: "Invalid product price." },
        { status: 400 }
      );
    }

    // 6. Initialise Razorpay on the server
    const razorpay = new Razorpay({
      key_id: razorpayKeyId,
      key_secret: razorpayKeySecret,
    });

    // 7. Create Razorpay order
    const receipt = `mp_${Date.now()}_${user.id.slice(0, 8)}`;

    const order = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt,
      notes: {
        user_id: user.id,
        product_id: product.id,
      },
    });

    // 8. Save pending purchase in Supabase
    const { data: purchase, error: purchaseError } = await admin
      .from("purchases")
      .insert({
        user_id: user.id,
        product_id: product.id,
        amount_inr: priceInRupees,
        razorpay_order_id: order.id,
        status: "pending",
      })
      .select("id")
      .single();

    if (purchaseError || !purchase) {
      console.error("PURCHASE RECORD ERROR:", purchaseError);

      return NextResponse.json(
        { error: "Could not initialise your purchase. Please try again." },
        { status: 500 }
      );
    }

    // 9. Return checkout details
    return NextResponse.json({
      success: true,
      purchaseId: purchase.id,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: razorpayKeyId,
      productTitle: product.title,
    });
  } catch (error) {
    console.error("RAZORPAY ORDER CREATION ERROR:", error);

    return NextResponse.json(
      { error: "Unable to start payment. Please try again." },
      { status: 500 }
    );
  }
}
