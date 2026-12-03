import { NextResponse } from "next/server";
import { getActor } from "@/lib/session";
import { searchAll } from "@/lib/queries";

export async function GET(req: Request) {
  if (!(await getActor())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return NextResponse.json(await searchAll(q.slice(0, 100)));
}
