
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const {
      full_name,
      age,
      gender,
      phone,
      college_name,
      mbbs_batch,
      email,
      password,
    } = body;

    const verifiedPhone =
      typeof phone === "string"
        ? phone.trim().replace(/[\s()-]/g, "")
        : "";

    if (
      !full_name ||
      !age ||
      !gender ||
      !verifiedPhone ||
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

    if (!/^\+[1-9]\d{7,14}$/.test(verifiedPhone)) {
      return NextResponse.json(
        { error: "Enter a valid mobile number with country code." },
        { status: 400 }
      );
    }

    if (String(password).length < 8) {
      return NextResponse.json(
        { error: "Password must contain at least 8 characters." },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(Number(age)) ||
      Number(age) < 16 ||
      Number(age) > 100
    ) {
      return NextResponse.json(
        { error: "Enter a valid age." },
        { status: 400 }
      );
    }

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
      {
        error:
          "Registration failed. Please verify your details and try again.",
      },
      { status: 400 }
    );
  }
}
