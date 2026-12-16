import React from "react";
import type { Metadata } from "next";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { LostPasswordClient } from "@/components/peuradeun/LostPasswordClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Reset Password",
};

export default async function LostPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const sp = await searchParams;
  return (
    <OjsShell>
      <LostPasswordClient token={sp.token} />
    </OjsShell>
  );
}
