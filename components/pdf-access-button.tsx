
"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";

const NOTICE_VERSION = "2026-12-16-v1";

const CONSENT_NOTICE =
  "I understand that this PDF will be personalised with my full name, mobile number and unique Meiporul ID. These details will appear on the cover page and as identification watermarks throughout the PDF. I agree to use this personalised material for my individual study and understand that I must not share, upload, reproduce, sell or distribute it without authorisation.";

export default function PdfAccessButton({
  productId,
  isLoggedIn,
  price,
}: {
  productId: string;
  isLoggedIn: boolean;
  price: number;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showConsent, setShowConsent] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Mount portal only in the browser.
  useEffect(() => {
    setMounted(true);
  }, []);

  async function downloadPdf() {
    if (!consentChecked || loading) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/library/download", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          productId,
          consentAccepted: true,
          noticeVersion: NOTICE_VERSION,
          noticeText: CONSENT_NOTICE,
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(
          result.error || "Could not download PDF."
        );
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = "Meiporul-Personalised-Notes.pdf";

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);

      setShowConsent(false);
      setConsentChecked(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Download failed."
      );
    } finally {
      setLoading(false);
    }
  }

  function openConsent() {
    setError("");
    setConsentChecked(false);
    setShowConsent(true);
  }

  function closeConsent() {
    if (loading) return;

    setShowConsent(false);
    setConsentChecked(false);
    setError("");
  }

  if (!isLoggedIn) {
    return (
      <Link
        href="/login"
        className="rounded-lg bg-[#087F83] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#06696D]"
      >
        Login to access
      </Link>
    );
  }

  if (price > 0) {
    return (
      <button
        type="button"
        disabled
        title="Payment access will be enabled when Razorpay is connected."
        className="cursor-not-allowed rounded-lg bg-gray-300 px-4 py-2.5 text-sm font-bold text-gray-600"
      >
        Purchase
      </button>
    );
  }

  return (
    <>
      {/* DOWNLOAD BUTTON */}
      <div className="flex flex-col items-end">
        <button
          type="button"
          onClick={openConsent}
          disabled={loading}
          className="rounded-lg bg-[#087F83] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#06696D] disabled:opacity-60"
        >
          Download PDF
        </button>

        {error && !showConsent && (
          <p className="mt-2 max-w-52 text-right text-xs text-red-600">
            {error}
          </p>
        )}
      </div>

      {/* CONSENT MODAL PORTAL */}
      {mounted &&
        showConsent &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="consent-title"
          >
            {/* LANDSCAPE MODAL */}
            <div className="w-full max-w-5xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">

              {/* HEADER */}
              <div className="bg-[#073F43] px-6 py-5 sm:px-8">
                <p className="text-xs font-bold tracking-[0.2em] text-[#75D7C8]">
                  MEIPORUL DIGITAL LIBRARY
                </p>

                <h2
                  id="consent-title"
                  className="mt-2 text-xl font-bold text-white sm:text-2xl"
                >
                  Personalisation Consent
                </h2>

                <p className="mt-2 text-sm leading-6 text-[#C3DAD7]">
                  Please read this notice before downloading your
                  personalised study material.
                </p>
              </div>

              {/* TWO-COLUMN BODY */}
              <div className="grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-2">

                {/* LEFT COLUMN */}
                <div className="space-y-5">
                  <div className="rounded-xl border border-[#DCE9E7] bg-[#F4F8F7] p-5">
                    <h3 className="font-bold text-[#173B3D]">
                      What information will appear?
                    </h3>

                    <ul className="mt-4 space-y-3 text-sm leading-6 text-[#526568]">
                      <li>• Your full name</li>
                      <li>• Your registered mobile number</li>
                      <li>• Your unique Meiporul student ID</li>
                    </ul>

                    <p className="mt-4 border-t border-[#DCE9E7] pt-4 text-sm leading-6 text-[#526568]">
                      These details will appear on the personalised
                      cover page and as identification watermarks
                      throughout the PDF.
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#DCE9E7] p-5">
                    <h3 className="font-bold text-[#173B3D]">
                      Personal use only
                    </h3>

                    <p className="mt-3 text-sm leading-6 text-[#718184]">
                      Your personalised PDF is intended for your
                      individual study. You must not share, upload,
                      reproduce, sell or distribute it without
                      authorisation. Unauthorised distribution may
                      result in suspension of access and/or legal
                      action where applicable.
                    </p>
                  </div>
                </div>

                {/* RIGHT COLUMN */}
                <div className="flex flex-col justify-between gap-6">
                  <div className="rounded-xl border border-[#B8DCD5] bg-[#F0F8F6] p-5 sm:p-6">
                    <h3 className="font-bold text-[#173B3D]">
                      Your acknowledgement
                    </h3>

                    <p className="mt-1 text-xs text-[#718184]">
                      Required before downloading
                    </p>

                    <label className="mt-5 flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={consentChecked}
                        disabled={loading}
                        onChange={(event) =>
                          setConsentChecked(event.target.checked)
                        }
                        className="mt-1 h-5 w-5 shrink-0 accent-[#087F83]"
                      />

                      <span className="text-sm font-medium leading-7 text-[#173B3D]">
                        I have read and understood this notice.
                        I voluntarily agree to the personalisation
                        of my PDF using the information described
                        above.
                      </span>
                    </label>
                  </div>

                  {error && (
                    <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                      {error}
                    </p>
                  )}

                  {/* ACTION BUTTONS */}
                  <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={closeConsent}
                      disabled={loading}
                      className="rounded-lg border border-[#DCE9E7] px-6 py-3 text-sm font-bold text-[#526568] transition hover:bg-[#F4F8F7] disabled:opacity-50"
                    >
                      Decline
                    </button>

                    <button
                      type="button"
                      onClick={downloadPdf}
                      disabled={!consentChecked || loading}
                      className="rounded-lg bg-[#087F83] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#06696D] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {loading
                        ? "Preparing PDF..."
                        : "Agree & Continue"}
                    </button>
                  </div>

                  <p className="text-center text-xs text-[#718184]">
                    Your consent will be recorded securely by Meiporul.
                  </p>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
