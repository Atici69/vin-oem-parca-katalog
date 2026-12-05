import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { catalogRequest } from "@/lib/catalog/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  action: z.enum(["start", "state", "tree", "results", "load"]),
  vin: z.string().trim().length(17).regex(/^[A-HJ-NPR-Z0-9]{17}$/).optional(),
  sessionId: z.string().trim().min(1).max(200).optional(),
  nodeId: z.string().trim().min(1).max(100).optional(),
  nodeIds: z.string().optional(),
  wait: z.coerce.number().int().min(0).max(20).default(10),
});

export async function GET(request: NextRequest) {
  try {
    const input = schema.parse(Object.fromEntries(request.nextUrl.searchParams));
    let data: unknown;
    let estimatedCost = "Free";
    if (input.action === "start") {
      if (!input.vin) return NextResponse.json({ ok: false, error: "VIN gerekli." }, { status: 400 });
      data = await catalogRequest("/oem/sessions", { method: "POST", body: JSON.stringify({ vin: input.vin }) });
      estimatedCost = "VIN katalog oturumu: 200 tokens";
    } else {
      if (!input.sessionId) return NextResponse.json({ ok: false, error: "sessionId gerekli." }, { status: 400 });
      const base = `/oem/sessions/${encodeURIComponent(input.sessionId)}`;
      if (input.action === "state") data = await catalogRequest(`${base}?wait=${input.wait}`);
      else if (input.action === "tree") data = await catalogRequest(`${base}/tree${input.nodeId ? `?node_id=${encodeURIComponent(input.nodeId)}` : ""}`);
      else if (input.action === "results") data = await catalogRequest(`${base}/results`);
      else {
        const ids = (input.nodeIds ?? "").split(",").map(x => x.trim()).filter(Boolean);
        if (!ids.length || ids.length > 20) return NextResponse.json({ ok: false, error: "1–20 node ID girin." }, { status: 400 });
        data = await catalogRequest(`${base}/nodes`, { method: "POST", body: JSON.stringify({ node_ids: ids }) });
        estimatedCost = "20 tokens / başarılı yüklenen düğüm";
      }
    }
    return NextResponse.json({ ok: true, action: input.action, estimatedCost, provider: "plan.parts OEM VIN beta", data });
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ ok: false, error: error.issues[0]?.message ?? "Geçersiz sorgu." }, { status: 400 });
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "OEM katalog sorgusu başarısız." }, { status: 502 });
  }
}
