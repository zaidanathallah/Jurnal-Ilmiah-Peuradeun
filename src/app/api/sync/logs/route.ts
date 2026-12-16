import { NextRequest } from "next/server";
import { handleDeleteAllSyncLogs, handleGetSyncLogs } from "@/lib/log-cleanup";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  return handleGetSyncLogs(req);
}

export async function DELETE(req: NextRequest) {
  return handleDeleteAllSyncLogs(req);
}
