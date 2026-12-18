import { NextResponse } from "next/server";

import { apiContext, jsonError } from "@/lib/api";
import { getNotifications, getUnreadNotificationCount } from "@/lib/data";

export async function GET() {
  const { supabase, userId } = await apiContext();
  if (!userId) return jsonError("unauthorized", 401);

  const [notifications, unread] = await Promise.all([
    getNotifications(supabase, userId),
    getUnreadNotificationCount(supabase, userId),
  ]);

  return NextResponse.json({ notifications, unread });
}

export async function POST() {
  const { supabase, userId } = await apiContext();
  if (!userId) return jsonError("unauthorized", 401);

  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", userId)
    .is("read_at", null);

  if (error) return jsonError(error.message, 400);
  return NextResponse.json({ ok: true });
}
