import { NextRequest } from "next/server";
import { handleDeleteAllEmailLogs, handleGetEmailLogs } from "@/lib/log-cleanup";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  return handleGetEmailLogs(req);
}

export async function DELETE(req: NextRequest) {
  return handleDeleteAllEmailLogs(req);
}
