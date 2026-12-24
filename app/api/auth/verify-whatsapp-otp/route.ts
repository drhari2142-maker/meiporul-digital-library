
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { hashWhatsAppOtp } from "@/lib/whatsapp-otp";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const phone =
      typeof body?.phone === "string"
        ? body.phone.trim().replace(/[\s()-]/g, "")
        : "";

    const otp =
      typeof body?.otp === "string" ? body.otp.trim() : "";

    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return NextResponse.json(
        { error: "Enter a valid mobile number." },
        { status: 400 }
      );
    }

    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { error: "Enter the six-digit OTP." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceKey) {
      throw new Error("Supabase server configuration is missing.");
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const otpHash = hashWhatsAppOtp(phone, otp);

    const { data: result, error } = await supabase.rpc(
      "verify_whatsapp_otp",
      {
        p_phone: phone,
        p_otp_hash: otpHash,
      }
    );

    if (error) {
      console.error("WhatsApp verification database error:", error);
      throw new Error("OTP verification could not be completed.");
    }

    switch (result) {
      case "VERIFIED":
      case "ALREADY_VERIFIED":
        return NextResponse.json({
          verified: true,
          phone,
          message: "WhatsApp number verified successfully.",
        });

      case "INVALID":
        return NextResponse.json(
          { error: "Incorrect OTP. Please try again." },
          { status: 400 }
        );

      case "MAX_ATTEMPTS":
        return NextResponse.json(
          {
            error: "Maximum attempts reached. Please request a new OTP.",
          },
          { status: 429 }
        );

      case "EXPIRED":
        return NextResponse.json(
          { error: "OTP has expired. Please request a new OTP." },
          { status: 400 }
        );

      case "NOT_FOUND":
      default:
        return NextResponse.json(
          { error: "No active OTP found. Please request a new OTP." },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error("WhatsApp OTP verification failed:", error);

    return NextResponse.json(
      { error: "Unable to verify OTP. Please try again." },
      { status: 500 }
    );
  }
}
