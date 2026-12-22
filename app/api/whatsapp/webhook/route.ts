
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (
    verifyToken &&
    mode === "subscribe" &&
    token === verifyToken &&
    challenge
  ) {
    return new Response(challenge, { status: 200 });
  }

  return NextResponse.json(
    { error: "Webhook verification failed" },
    { status: 403 }
  );
}

export async function POST(request: Request) {
  try {
    const appSecret = process.env.WHATSAPP_APP_SECRET;

    if (!appSecret) {
      console.error("WhatsApp App Secret is not configured.");
      return NextResponse.json(
        { error: "Webhook configuration error" },
        { status: 500 }
      );
    }

    // Read the original request body before parsing JSON.
    const rawBody = await request.text();

    const signature = request.headers.get(
      "x-hub-signature-256"
    );

    if (!signature || !signature.startsWith("sha256=")) {
      return NextResponse.json(
        { error: "Missing or invalid signature" },
        { status: 401 }
      );
    }

    const receivedHash = signature.slice(7);

    if (!/^[a-f0-9]{64}$/i.test(receivedHash)) {
      return NextResponse.json(
        { error: "Invalid signature format" },
        { status: 401 }
      );
    }

    const expectedHash = createHmac("sha256", appSecret)
      .update(rawBody)
      .digest("hex");

    const receivedBuffer = Buffer.from(receivedHash, "hex");
    const expectedBuffer = Buffer.from(expectedHash, "hex");

    if (!timingSafeEqual(receivedBuffer, expectedBuffer)) {
      return NextResponse.json(
        { error: "Signature verification failed" },
        { status: 401 }
      );
    }

    const payload = JSON.parse(rawBody);

    if (payload.object !== "whatsapp_business_account") {
      return NextResponse.json(
        { error: "Unexpected webhook object" },
        { status: 400 }
      );
    }

    // Signature verified. Event processing will be added next.
    console.log("Verified WhatsApp webhook received.");

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("WhatsApp webhook processing error.");

    return NextResponse.json(
      { error: "Invalid webhook request" },
      { status: 400 }
    );
  }
}
