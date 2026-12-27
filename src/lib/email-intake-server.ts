import "server-only";
import { intakeOrigin } from "@/lib/email-intake";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const intakeEnabled = () => process.env.KSW_EMAIL_INTAKE_ENABLED === "true";

export function intakeHost(host: string | null) {
  if (!host) return null;
  if ("https://" + host === intakeOrigin) return intakeOrigin;
  // The isolated production-build fixture has no hosted environment.
  if (/^127\.0\.0\.1:\d+$/.test(host) && /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""))
    return "http://" + host;
  return null;
}

export async function intakeStatus() {
  if (!intakeEnabled()) return null;
  try {
    const result = await getSupabaseAdmin()?.rpc("club_intake_status")
      .single<{ accepting: boolean; revision: string }>();
    return result?.error ? null : result?.data ?? null;
  } catch { return null; }
}
