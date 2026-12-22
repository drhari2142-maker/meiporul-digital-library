
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { firebaseAdminAuth } from "@/lib/firebase-admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const {
      idToken,
      full_name,
      age,
      gender,
      phone,
      college_name,
      mbbs_batch,
      email,
      password,
    } = body;

    // Validate required fields.
    if (
      !idToken ||
      !full_name ||
      !age ||
      !gender ||
      !phone ||
      !college_name ||
      !mbbs_batch ||
      !email ||
      !password
    ) {
      return NextResponse.json(
        { error: "Please complete all registration fields." },
        { status: 400 }
      );
    }

    if (String(password).length < 8) {
      return NextResponse.json(
        { error: "Password must contain at least 8 characters." },
        { status: 400 }
      );
    }

    // Verify Firebase token on the server.
    const decoded = await firebaseAdminAuth.verifyIdToken(idToken);

    const verifiedPhone = decoded.phone_number;

    if (!verifiedPhone || verifiedPhone !== phone.trim()) {
      return NextResponse.json(
        { error: "Mobile number verification does not match." },
        { status: 403 }
      );
    }

    // Use the public Supabase key for normal sign-up.
    // The database trigger independently enforces phone verification.
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !anonKey) {
      throw new Error("Supabase configuration is missing.");
    }

    const supabase = createClient(supabaseUrl, anonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const callbackUrl = new URL(
      "/auth/callback?next=/dashboard",
      request.url
    ).toString();

    const { data, error } = await supabase.auth.signUp({
      email: String(email).trim(),
      password: String(password),
      options: {
        emailRedirectTo: callbackUrl,
        data: {
          full_name: String(full_name).trim(),
          age: Number(age),
          gender: String(gender),
          phone: verifiedPhone,
          college_name: String(college_name).trim(),
          mbbs_batch: String(mbbs_batch),
        },
      },
    });

    if (error) {
      console.error("Supabase registration error:", error.message);

      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "Registration submitted. Please verify your email to activate your account.",
      email: data.user?.email,
    });
  } catch (error) {
    console.error("Registration failed:", error);

    return NextResponse.json(
      { error: "Registration failed. Please verify your details and try again." },
      { status: 400 }
    );
  }
}
