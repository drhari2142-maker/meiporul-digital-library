
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const supabase = createClient();

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      if (!data.user?.email_confirmed_at) {
        await supabase.auth.signOut();
        throw new Error("Please verify your email before logging in.");
      }

      router.push("/dashboard");
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to log in."
      );
    } finally {
      setLoading(false);
    }
  }

  const inputStyle =
    "w-full rounded-xl border border-[#DCE9E7] bg-white px-4 py-3 text-sm !text-[#173B3D] placeholder:!text-[#718184] caret-[#087F83] outline-none transition focus:border-[#087F83] focus:ring-2 focus:ring-[#087F83]/10";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F4F8F7] px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#DCE9E7] bg-white p-8 shadow-sm sm:p-10">
        <Link href="/library" className="inline-block">
          <span className="text-2xl font-black tracking-tight text-[#087F83]">
            MEIPORUL<span className="text-[#75D7C8]">.</span>
          </span>
          <span className="mt-1 block text-[9px] font-semibold tracking-[0.28em] text-[#718184]">
            DIGITAL LIBRARY
          </span>
        </Link>

        <div className="mt-10">
          <p className="text-xs font-bold tracking-[0.2em] text-[#087F83]">
            STUDENT ACCESS
          </p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#173B3D]">
            Welcome back
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#718184]">
            Log in to access your Meiporul learning resources.
          </p>
        </div>

        <form onSubmit={handleLogin} className="mt-8 space-y-5">
          <div>
            <label className="mb-2 block text-sm font-semibold text-[#344B4E]">
              Email address
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className={inputStyle}
              style={{ color: "#173B3D", backgroundColor: "#FFFFFF", WebkitTextFillColor: "#173B3D" }}
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-[#344B4E]">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className={`${inputStyle} pr-16`}
                style={{ color: "#173B3D", backgroundColor: "#FFFFFF", WebkitTextFillColor: "#173B3D" }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#087F83]"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#087F83] px-5 py-3.5 font-bold text-white shadow-sm transition hover:bg-[#073F43] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Login →"}
          </button>
        </form>

        {message && (
          <div
            role="alert"
            className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700"
          >
            {message}
          </div>
        )}

        <div className="my-7 border-t border-[#E7EFEE]" />

        <p className="text-center text-sm text-[#718184]">
          New student?{" "}
          <Link
            href="/register"
            className="font-bold text-[#087F83] hover:underline"
          >
            Register here
          </Link>
        </p>

        <Link
          href="/library"
          className="mt-6 block text-center text-xs font-medium text-[#718184] hover:text-[#087F83]"
        >
          ← Back to Library
        </Link>
      </div>
    </main>
  );
}
