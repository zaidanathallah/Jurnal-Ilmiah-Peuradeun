import React from "react";
import type { Metadata } from "next";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { LoginFormClient } from "@/components/peuradeun/LoginFormClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Login",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; source?: string }>;
}) {
  const sp = await searchParams;
  const nextPath = sp.next || sp.source;

  return (
    <OjsShell>
      <LoginFormClient nextPath={nextPath} />
    </OjsShell>
  );
}
