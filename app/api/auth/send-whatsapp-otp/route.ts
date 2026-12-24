
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  generateWhatsAppOtp,
  hashWhatsAppOtp,
} from "@/lib/whatsapp-otp";

export const runtime = "nodejs";

const OTP_EXPIRY_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const phone =
      typeof body?.phone === "string"
        ? body.phone.trim().replace(/[\s()-]/g, "")
        : "";

    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return NextResponse.json(
        { error: "Enter a valid mobile number with country code." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

    if (!supabaseUrl || !serviceKey || !accessToken || !phoneNumberId) {
      throw new Error("Required server configuration is missing.");
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: existingProfile, error: profileError } = await supabase
      .from("profiles")
      .select("id")
      .eq("phone", phone)
      .limit(1);

    if (profileError) throw profileError;

    if (existingProfile && existingProfile.length > 0) {
      return NextResponse.json(
        { error: "This mobile number is already registered." },
        { status: 409 }
      );
    }

    const { data: previousOtp, error: lookupError } = await supabase
      .from("whatsapp_otp_verifications")
      .select("last_sent_at, consumed_at")
      .eq("phone", phone)
      .maybeSingle();

    if (lookupError) throw lookupError;

    if (previousOtp && !previousOtp.consumed_at) {
      const elapsedSeconds =
        (Date.now() - new Date(previousOtp.last_sent_at).getTime()) / 1000;

      if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
        const retryAfter = Math.ceil(
          RESEND_COOLDOWN_SECONDS - elapsedSeconds
        );

        return NextResponse.json(
          {
            error: `Please wait ${retryAfter} seconds before requesting another OTP.`,
            retryAfter,
          },
          { status: 429 }
        );
      }
    }

    const otp = generateWhatsAppOtp();
    const otpHash = hashWhatsAppOtp(phone, otp);

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000
    ).toISOString();

    const { error: storeError } = await supabase
      .from("whatsapp_otp_verifications")
      .upsert(
        {
          phone,
          otp_hash: otpHash,
          expires_at: expiresAt,
          attempts: 0,
          last_sent_at: now.toISOString(),
          verified_at: null,
          consumed_at: null,
          created_at: now.toISOString(),
        },
        { onConflict: "phone" }
      );

    if (storeError) throw storeError;

    let whatsappResponse: Response;

    try {
      whatsappResponse = await fetch(
        `https://graph.facebook.com/v26.0/${phoneNumberId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: phone.replace("+", ""),
            type: "template",
            template: {
              name: "meiporul_otp",
              language: { code: "en" },
              components: [
                {
                  type: "body",
                  parameters: [{ type: "text", text: otp }],
                },
                {
                  type: "button",
                  sub_type: "url",
                  index: "0",
                  parameters: [{ type: "text", text: otp }],
                },
              ],
            },
          }),
        }
      );
    } catch (sendError) {
      console.error("WhatsApp network error:", sendError);

      await supabase
        .from("whatsapp_otp_verifications")
        .update({ expires_at: new Date().toISOString() })
        .eq("phone", phone)
        .eq("otp_hash", otpHash);

      return NextResponse.json(
        { error: "WhatsApp could not send the OTP. Please try again later." },
        { status: 502 }
      );
    }

    const whatsappData = await whatsappResponse.json();

    if (!whatsappResponse.ok) {
      console.error("WhatsApp API error:", whatsappData);

      await supabase
        .from("whatsapp_otp_verifications")
        .update({ expires_at: new Date().toISOString() })
        .eq("phone", phone)
        .eq("otp_hash", otpHash);

      return NextResponse.json(
        { error: "WhatsApp could not send the OTP. Please try again later." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "OTP sent successfully to your WhatsApp number.",
      expiresIn: OTP_EXPIRY_MINUTES * 60,
      retryAfter: RESEND_COOLDOWN_SECONDS,
    });
  } catch (error) {
    console.error("WhatsApp OTP sending failed:", error);

    return NextResponse.json(
      { error: "Unable to send OTP. Please try again." },
      { status: 500 }
    );
  }
}
