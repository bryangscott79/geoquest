import { NextResponse } from "next/server";
import { getDb, sql } from "@gw/db";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await getDb().execute(sql`select 1`);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
