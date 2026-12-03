import { NextResponse } from "next/server";
import { getAdapters } from "@gw/adapters";
import { getDb, documents, quotes, pos, eq, sql } from "@gw/db";
import { getActor } from "@/lib/session";

/** Serves locally stored files. Only to signed-in users, and only refs the DB knows about (no arbitrary reads). */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!(await getActor())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rel = (await params).path.map(decodeURIComponent).join("/");
  if (!rel || rel.includes("..") || rel.startsWith("/")) return NextResponse.json({ error: "bad path" }, { status: 400 });
  const ref = `local:${rel}`;
  const db = getDb();
  const known =
    (await db.select({ n: sql<number>`count(*)::int` }).from(documents).where(eq(documents.fileRef, ref)))[0]!.n +
    (await db.select({ n: sql<number>`count(*)::int` }).from(quotes).where(eq(quotes.fileRef, ref)))[0]!.n +
    (await db.select({ n: sql<number>`count(*)::int` }).from(pos).where(eq(pos.fileRef, ref)))[0]!.n;
  if (!known) return NextResponse.json({ error: "not found" }, { status: 404 });
  const files = getAdapters().files;
  if (files.mode !== "local") return NextResponse.json({ error: "files are in SharePoint" }, { status: 404 });
  try {
    const bytes = await files.get(ref);
    const name = rel.split("/").pop() ?? "file";
    const mime = name.toLowerCase().endsWith(".pdf") ? "application/pdf" : name.toLowerCase().endsWith(".eml") ? "message/rfc822" : "application/octet-stream";
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `inline; filename="${name.replace(/"/g, "")}"`,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}
