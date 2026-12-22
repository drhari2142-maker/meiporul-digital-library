
import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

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

    const { data, error } = await supabase
      .from("profiles")
      .select("id")
      .eq("phone", phone)
      .limit(1);

    if (error) {
      console.error("Phone availability check failed:", error);

      return NextResponse.json(
        { error: "Unable to check this mobile number. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      exists: Boolean(data && data.length > 0),
    });
  } catch (error) {
    console.error("Check phone API error:", error);

    return NextResponse.json(
      { error: "Unable to check this mobile number. Please try again." },
      { status: 500 }
    );
  }
}
