import { NextRequest } from "next/server";
import { handleDeleteSingleSyncLog } from "@/lib/log-cleanup";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleDeleteSingleSyncLog(req, id);
}
