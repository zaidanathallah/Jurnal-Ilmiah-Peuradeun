import React from "react";
import type { Metadata } from "next";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { ResetPasswordFormClient } from "@/components/peuradeun/ResetPasswordFormClient";
import { verifyResetToken } from "@/lib/password-reset";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Reset Password",
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const sp = await searchParams;
  const rawToken = typeof sp.token === "string" ? sp.token.trim() : "";
  let initialInvalidError: string | null = null;

  if (!rawToken) {
    initialInvalidError = "Missing password reset token.";
  } else {
    const check = await verifyResetToken(rawToken);
    if (!check.valid) {
      initialInvalidError = check.error;
    }
  }

  return (
    <OjsShell>
      <ResetPasswordFormClient token={rawToken} initialInvalidError={initialInvalidError} />
    </OjsShell>
  );
}
