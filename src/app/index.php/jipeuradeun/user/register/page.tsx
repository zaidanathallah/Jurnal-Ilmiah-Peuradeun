import React from "react";
import type { Metadata } from "next";
import { OjsShell } from "@/components/peuradeun/OjsShell";
import { RegisterFormClient } from "@/components/peuradeun/RegisterFormClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Register",
};

export default function RegisterPage() {
  return (
    <OjsShell>
      <RegisterFormClient />
    </OjsShell>
  );
}
