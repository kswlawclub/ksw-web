import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { parseMemberTarget, type MemberTarget } from "@/lib/member-target";
import { cookies } from "next/headers";

const name = "ksw-member-otp-flow";
const maxAge = 600;
const options = () => ({
  httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/member",
} as const);

type MemberOtpFlow = { email: string; id: string; target?: MemberTarget };

function flowKey() {
  const secret = process.env.KSW_ADMIN_SESSION_SECRET;
  return secret ? createHmac("sha256", secret).update("ksw/member-otp-flow/aes-256-gcm/v1").digest() : null;
}

function normalizedEmail(input: unknown) {
  if (typeof input !== "string") return null;
  const email = input.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@\p{Cc}]+@[^\s@\p{Cc}]+\.[^\s@\p{Cc}]+$/u.test(email) ? email : null;
}

export async function startMemberOtpFlow(input: unknown, target?: MemberTarget): Promise<MemberOtpFlow | null> {
  const email = normalizedEmail(input);
  const key = flowKey();
  const destination = parseMemberTarget(target);
  if (!email || !key || (target !== undefined && !destination)) return null;
  const flow = { email, id: randomBytes(16).toString("hex"), ...(destination && { target: destination }) };
  const expires = Date.now() + maxAge * 1000;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = cipher.update(JSON.stringify({ ...flow, expires }), "utf8");
  const value = Buffer.concat([iv, body, cipher.final(), cipher.getAuthTag()]).toString("base64url");
  (await cookies()).set(name, value, { ...options(), maxAge, expires: new Date(expires) });
  return flow;
}

export async function readMemberOtpFlow(): Promise<MemberOtpFlow | null> {
  const value = (await cookies()).get(name)?.value;
  const key = flowKey();
  if (!key || !value || value.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    // Fixed envelope: 96-bit nonce, ciphertext, 128-bit authentication tag.
    const bytes = Buffer.from(value, "base64url");
    if (bytes.length <= 28 || bytes.toString("base64url") !== value) return null;
    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(bytes.subarray(-16));
    const plain = Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]);
    const { email, id, expires, target } = JSON.parse(plain.toString("utf8"));
    const now = Date.now();
    if (typeof email !== "string" || normalizedEmail(email) !== email ||
        typeof id !== "string" || !/^[0-9a-f]{32}$/.test(id) ||
        !Number.isSafeInteger(expires) || expires <= now || expires > now + maxAge * 1000) return null;
    // Pre-Hub envelopes have no target and retain the original redirect.
    if (target === undefined) return { email, id };
    const destination = parseMemberTarget(target);
    return destination ? { email, id, target: destination } : null;
  } catch {
    return null;
  }
}

export async function clearMemberOtpFlow() {
  (await cookies()).set(name, "", { ...options(), maxAge: 0 });
}
