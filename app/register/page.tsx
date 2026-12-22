
"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ConfirmationResult,
  RecaptchaVerifier,
  signInWithPhoneNumber,
} from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase";

export default function RegisterPage() {
  const [form, setForm] = useState({
    full_name: "",
    age: "",
    gender: "",
    phone: "",
    college_name: "",
    mbbs_batch: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [loading, setLoading] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [verifiedPhone, setVerifiedPhone] = useState("");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [duplicatePhoneModal, setDuplicatePhoneModal] = useState(false);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  function normalisePhone(phone: string) {
    return phone.trim().replace(/[\s()-]/g, "");
  }

  function updateField(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    const { name, value } = e.target;

    if (name === "phone") {
      setPhoneVerified(false);
      setVerifiedPhone("");
      setOtpSent(false);
      setOtp("");
      confirmationRef.current = null;
      setMessage("");
      setDuplicatePhoneModal(false);
    }

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  async function handleSendOtp() {
    setMessage("");
    setSuccess(false);
    setDuplicatePhoneModal(false);

    const phone = normalisePhone(form.phone);

    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      setMessage(
        "Enter a valid mobile number with country code, e.g. +91XXXXXXXXXX."
      );
      return;
    }

    if (phoneVerified && verifiedPhone === phone) {
      setMessage("This mobile number is already verified.");
      return;
    }

    setSendingOtp(true);

    try {
      // FIRST: Check whether this phone number is already registered.
      // This happens before Firebase sends any SMS.

      const checkResponse = await fetch("/api/auth/check-phone", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone }),
      });

      const checkData = await checkResponse.json().catch(() => null);

      if (!checkResponse.ok) {
        throw new Error(
          checkData?.error ||
            "Unable to check this mobile number. Please try again."
        );
      }

      if (checkData?.exists === true) {
        confirmationRef.current = null;
        setOtpSent(false);
        setOtp("");
        setPhoneVerified(false);
        setVerifiedPhone("");
        setDuplicatePhoneModal(true);
        return;
      }

      // SECOND: Only unregistered numbers reach Firebase OTP.

      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(
          firebaseAuth,
          "recaptcha-container",
          {
            size: "normal",
          }
        );
      }

      await recaptchaRef.current.render();

      const confirmation = await signInWithPhoneNumber(
        firebaseAuth,
        phone,
        recaptchaRef.current
      );

      confirmationRef.current = confirmation;
      setOtpSent(true);
      setPhoneVerified(false);
      setMessage("OTP sent successfully. Please check your mobile phone.");
    } catch (error) {
      console.error("OTP sending error:", error);

      recaptchaRef.current?.clear();
      recaptchaRef.current = null;
      confirmationRef.current = null;

      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to send OTP. Please try again."
      );
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleVerifyOtp() {
    setMessage("");
    setSuccess(false);

    if (!confirmationRef.current) {
      setMessage("Please request an OTP first.");
      return;
    }

    if (!/^\d{6}$/.test(otp.trim())) {
      setMessage("Enter the six-digit OTP.");
      return;
    }

    setVerifyingOtp(true);

    try {
      const result = await confirmationRef.current.confirm(otp.trim());

      const idToken = await result.user.getIdToken();

      const response = await fetch("/api/auth/verify-phone", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ idToken }),
      });

      const data = await response.json().catch(() => null);

      if (response.status === 409) {
        confirmationRef.current = null;
        setOtpSent(false);
        setOtp("");
        setDuplicatePhoneModal(true);
        return;
      }

      if (!response.ok || data?.verified !== true) {
        throw new Error(
          data?.error || "Phone verification could not be completed."
        );
      }

      const phone = normalisePhone(form.phone);

      if (data.phone !== phone) {
        throw new Error("Verified phone number does not match.");
      }

      setPhoneVerified(true);
      setVerifiedPhone(phone);
      setOtpSent(false);
      setOtp("");
      setMessage("Mobile number verified successfully.");
      confirmationRef.current = null;
    } catch (error) {
      console.error("OTP verification error:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Invalid OTP. Please try again."
      );
    } finally {
      setVerifyingOtp(false);
    }
  }

  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setSuccess(false);

    const phone = normalisePhone(form.phone);

    if (!phoneVerified || verifiedPhone !== phone) {
      setMessage("Please verify your mobile number before registering.");
      return;
    }

    if (form.password !== form.confirmPassword) {
      setMessage("Passwords do not match. Please try again.");
      return;
    }

    if (form.password.length < 8) {
      setMessage("Password must contain at least 8 characters.");
      return;
    }

    if (
      !Number.isInteger(Number(form.age)) ||
      Number(form.age) < 16 ||
      Number(form.age) > 100
    ) {
      setMessage("Enter a valid age.");
      return;
    }

    setLoading(true);

    try {
      const currentUser = firebaseAuth.currentUser;

      if (!currentUser || currentUser.phoneNumber !== verifiedPhone) {
        throw new Error(
          "Your phone verification session has expired. Please verify again."
        );
      }

      const idToken = await currentUser.getIdToken(true);

      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          idToken,
          full_name: form.full_name.trim(),
          age: Number(form.age),
          gender: form.gender,
          phone: verifiedPhone,
          college_name: form.college_name.trim(),
          mbbs_batch: form.mbbs_batch,
          email: form.email.trim(),
          password: form.password,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.success) {
        throw new Error(data?.error || "Registration failed.");
      }

      setSuccess(true);
      setMessage(
        "Registration submitted successfully! Please check your email and click the verification link to activate your account. You can log in after verification."
      );

      setForm({
        full_name: "",
        age: "",
        gender: "",
        phone: "",
        college_name: "",
        mbbs_batch: "",
        email: "",
        password: "",
        confirmPassword: "",
      });

      setPhoneVerified(false);
      setVerifiedPhone("");
      setOtpSent(false);
      setOtp("");
      confirmationRef.current = null;

      await firebaseAuth.signOut();
    } catch (error) {
      console.error("Registration error:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Registration failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-[#DCE9E7] bg-white px-4 py-3 text-[#173B3D] outline-none transition focus:border-[#087F83] focus:ring-2 focus:ring-[#75D7C8]/30";

  return (
    <main className="min-h-screen bg-[#F4F8F7] px-5 py-12">
      <div className="mx-auto max-w-xl">
        <Link href="/library" className="font-bold text-[#087F83]">
          ← MEIPORUL DIGITAL LIBRARY
        </Link>

        <div className="mt-8 rounded-3xl border border-[#DCE9E7] bg-white p-7 shadow-sm sm:p-10">
          <h1 className="text-3xl font-extrabold text-[#073F43]">
            Student Registration
          </h1>

          <p className="mt-2 text-sm text-[#718184]">
            Create your Meiporul student account.
          </p>

          <form onSubmit={handleRegister} className="mt-8 space-y-4">
            <input
              className={inputClass}
              name="full_name"
              placeholder="Full name"
              value={form.full_name}
              onChange={updateField}
              autoComplete="name"
              required
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                className={inputClass}
                name="age"
                type="number"
                min="16"
                max="100"
                placeholder="Age"
                value={form.age}
                onChange={updateField}
                required
              />

              <select
                className={inputClass}
                name="gender"
                value={form.gender}
                onChange={updateField}
                required
              >
                <option value="">Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
                <option value="Prefer not to say">
                  Prefer not to say
                </option>
              </select>
            </div>

            <div className="space-y-3">
              <label className="block text-sm font-semibold text-[#173B3D]">
                Mobile number
              </label>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  className={inputClass}
                  name="phone"
                  type="tel"
                  placeholder="Mobile number (+91...)"
                  value={form.phone}
                  onChange={updateField}
                  autoComplete="tel"
                  disabled={phoneVerified}
                  required
                />

                {!phoneVerified && (
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={sendingOtp || loading}
                    className="shrink-0 rounded-xl bg-[#087F83] px-5 py-3 font-bold text-white transition hover:bg-[#073F43] disabled:opacity-60"
                  >
                    {sendingOtp
                      ? "Checking..."
                      : otpSent
                        ? "Resend OTP"
                        : "Send OTP"}
                  </button>
                )}
              </div>

              <div id="recaptcha-container" />

              {otpSent && !phoneVerified && (
                <div className="space-y-3 rounded-xl border border-[#DCE9E7] bg-[#F4F8F7] p-4">
                  <p className="text-sm font-semibold text-[#173B3D]">
                    Enter the six-digit OTP sent to your mobile.
                  </p>

                  <input
                    className={inputClass}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="Enter OTP"
                    value={otp}
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                  />

                  <button
                    type="button"
                    onClick={handleVerifyOtp}
                    disabled={verifyingOtp || otp.length !== 6}
                    className="w-full rounded-xl bg-[#087F83] px-5 py-3 font-bold text-white transition hover:bg-[#073F43] disabled:opacity-60"
                  >
                    {verifyingOtp ? "Verifying..." : "Verify OTP"}
                  </button>
                </div>
              )}

              {phoneVerified && (
                <div className="rounded-xl border border-[#B7E2D5] bg-[#EAF6F2] p-3 text-sm font-semibold text-[#087F55]">
                  ✓ Mobile number verified: {verifiedPhone}
                  <button
                    type="button"
                    onClick={() => {
                      setPhoneVerified(false);
                      setVerifiedPhone("");
                      setOtpSent(false);
                      setOtp("");
                      confirmationRef.current = null;
                    }}
                    className="ml-3 font-bold underline"
                  >
                    Change
                  </button>
                </div>
              )}
            </div>

            <input
              className={inputClass}
              name="college_name"
              placeholder="Medical college"
              value={form.college_name}
              onChange={updateField}
              required
            />

            <select
              className={inputClass}
              name="mbbs_batch"
              value={form.mbbs_batch}
              onChange={updateField}
              required
            >
              <option value="">Select MBBS batch</option>
              {Array.from({ length: 22 }, (_, i) => 2026 - i).map(
                (year) => (
                  <option key={year} value={String(year)}>
                    {year}
                  </option>
                )
              )}
            </select>

            <input
              className={inputClass}
              name="email"
              type="email"
              placeholder="Email address"
              value={form.email}
              onChange={updateField}
              autoComplete="email"
              required
            />

            <input
              className={inputClass}
              name="password"
              type="password"
              minLength={8}
              placeholder="Create password (minimum 8 characters)"
              value={form.password}
              onChange={updateField}
              autoComplete="new-password"
              required
            />

            <input
              className={inputClass}
              name="confirmPassword"
              type="password"
              minLength={8}
              placeholder="Re-enter password"
              value={form.confirmPassword}
              onChange={updateField}
              autoComplete="new-password"
              required
            />

            <button
              type="submit"
              disabled={loading || !phoneVerified}
              className="w-full rounded-xl bg-[#087F83] px-5 py-3.5 font-bold text-white transition hover:bg-[#073F43] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Creating account..." : "Create Account"}
            </button>

            {!phoneVerified && (
              <p className="text-center text-xs text-[#718184]">
                Verify your mobile number to enable registration.
              </p>
            )}
          </form>

          {message && (
            <div
              className={`mt-5 rounded-xl p-4 text-sm ${
                success
                  ? "bg-[#EAF6F2] text-[#087F55]"
                  : "bg-red-50 text-red-700"
              }`}
              role="status"
            >
              {message}
            </div>
          )}

          <p className="mt-6 text-center text-sm text-[#718184]">
            Already registered?{" "}
            <Link
              href="/login"
              className="font-bold text-[#087F83] hover:underline"
            >
              Student Login
            </Link>
          </p>
        </div>
      </div>

      {duplicatePhoneModal && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="duplicate-phone-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-3xl font-bold text-red-600">
              !
            </div>

            <h2
              id="duplicate-phone-title"
              className="mt-5 text-center text-xl font-bold text-[#073F43]"
            >
              Mobile number already registered
            </h2>

            <p className="mt-3 text-center text-sm leading-6 text-[#718184]">
              This mobile number is already registered with Meiporul.
              Please log in using your existing account.
            </p>

            <button
              type="button"
              onClick={() => setDuplicatePhoneModal(false)}
              className="mt-6 w-full rounded-xl bg-[#087F83] px-5 py-3 font-bold text-white transition hover:bg-[#073F43]"
            >
              Okay
            </button>

            <p className="mt-4 text-center text-sm text-[#718184]">
              Already registered?{" "}
              <Link
                href="/login"
                className="font-bold text-[#087F83] hover:underline"
              >
                Student Login
              </Link>
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
