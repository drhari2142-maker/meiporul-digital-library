import { createHash, randomInt } from "crypto";

export function generateWhatsAppOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashWhatsAppOtp(
  phone: string,
  otp: string
): string {
  return createHash("sha256")
    .update(`${phone}:${otp}`)
    .digest("hex");
}