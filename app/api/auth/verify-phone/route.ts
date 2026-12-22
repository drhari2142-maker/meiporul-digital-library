
import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { firebaseAdminAuth } from "@/lib/firebase-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const idToken = body?.idToken;

    if (typeof idToken !== "string" || !idToken.trim()) {
      return NextResponse.json(
        { error: "Firebase verification token is required." },
        { status: 400 }
      );
    }

    const decoded = await firebaseAdminAuth.verifyIdToken(idToken);
    const phone = decoded.phone_number;
    const authTime = decoded.auth_time;

    if (!phone || typeof authTime !== "number") {
      return NextResponse.json(
        { error: "Valid phone verification is required." },
        { status: 400 }
      );
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !key) {
      throw new Error("Supabase server credentials are missing.");
    }

    const supabase = createSupabaseClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: existingProfile, error: profileError } =
      await supabase
        .from("profiles")
        .select("id")
        .eq("phone", phone)
        .maybeSingle();

    if (profileError) throw profileError;

    if (existingProfile) {
      return NextResponse.json(
        { error: "This mobile number is already registered." },
        { status: 409 }
      );
    }

    const expiresAt = new Date(
      Date.now() + 10 * 60 * 1000
    ).toISOString();

    const { data: stored, error: storeError } = await supabase.rpc(
      "store_phone_verification",
      {
        p_phone: phone,
        p_auth_time: authTime,
        p_expires_at: expiresAt,
      }
    );

    if (storeError) throw storeError;

    if (stored !== true) {
      return NextResponse.json(
        {
          error:
            "This verification has already been used. Please request a new OTP.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      verified: true,
      phone,
      expiresAt,
    });
  } catch (error) {
    console.error("Phone verification failed:", error);

    return NextResponse.json(
      { error: "Phone verification failed. Please try again." },
      { status: 401 }
    );
  }
}
