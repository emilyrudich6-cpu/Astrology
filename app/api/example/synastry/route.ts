import { NextResponse } from "next/server";
import { ensureExample } from "@/lib/example-synastry";

export const maxDuration = 300; // the example report takes a minute or two to write, once

/** Writes the public Mara & Theo example report once (called by the server itself, with the cron secret) */
export async function POST(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  try { return NextResponse.json({ ok: true, state: await ensureExample() }); }
  catch (e) { console.error("example synastry", e); return NextResponse.json({ error: "failed" }, { status: 500 }); }
}
