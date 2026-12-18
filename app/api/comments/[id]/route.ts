import { NextResponse, type NextRequest } from "next/server";

import { apiContext, jsonError } from "@/lib/api";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { supabase, userId } = await apiContext();

  if (!userId) return jsonError("unauthorized", 401);

  const { error } = await supabase.from("comments").delete().eq("id", id);
  if (error) return jsonError(error.message, 400);

  return NextResponse.json({ ok: true });
}
