import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { catalogRequest } from "@/lib/catalog/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  op: z.enum(["brands", "vehicles", "analogs", "fitment", "article-detail", "vag-vin", "toyota-vin"]),
  brand: z.preprocess((value) => typeof value === "string" && value.trim() === "" ? undefined : value, z.string().trim().min(1).max(80).optional()),
  model: z.preprocess((value) => typeof value === "string" && value.trim() === "" ? undefined : value, z.string().trim().min(1).max(100).optional()),
  year: z.coerce.number().int().min(1950).max(2100).optional(),
  article: z.string().trim().min(2).max(64).optional(),
  art_id: z.coerce.number().int().positive().optional(),
  vin: z.string().trim().length(17).regex(/^[A-HJ-NPR-Z0-9]{17}$/).optional(),
  page: z.coerce.number().int().min(1).max(100).default(1),
});

export async function GET(request: NextRequest) {
  try {
    const input = querySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    let path = "";
    let cost = "";
    if (input.op === "vag-vin" && input.vin) {
      const wmi = input.vin.slice(0, 3);
      const allowed = ["WVW", "WVG", "WV1", "WV2", "WAU", "WUA", "TMB", "VSS", "WP0"];
      if (!allowed.includes(wmi)) {
        return NextResponse.json({ ok: false, error: "VAG şasi kataloğu için Volkswagen Grubu / Porsche üretici kodu gerekli. Bu VIN için ücretli sorgu gönderilmedi." }, { status: 400 });
      }
    }
    if (input.op === "toyota-vin" && input.vin) {
      const wmi = input.vin.slice(0, 3);
      const allowed = ["JTD", "JTE", "JTF", "JTG", "JTH", "JTK", "JTL", "JTM", "JTN", "JTJ", "JT8", "JT1", "JT2", "JT3", "JT4", "JT5", "JT6", "VNK", "SB1", "NMT"];
      if (!allowed.includes(wmi)) {
        return NextResponse.json({ ok: false, error: "Toyota / Lexus şasi kataloğu için tanınan Toyota üretici kodu gerekli. Bu VIN için ücretli sorgu gönderilmedi." }, { status: 400 });
      }
    }
    switch (input.op) {
      case "brands":
        path = "/aftermarket/catalog/brands"; cost = "1 token"; break;
      case "vehicles": {
        if (!input.brand && !input.model && !input.year) {
          return NextResponse.json({ ok: false, error: "Araç araması için marka, model veya yıl girin." }, { status: 400 });
        }
        const p = new URLSearchParams();
        if (input.brand) p.set("brand", input.brand);
        if (input.model) p.set("model", input.model);
        if (input.year) p.set("year", String(input.year));
        path = `/aftermarket/ktype?${p}`; cost = "1 token"; break;
      }
      case "analogs": {
        if (!input.article || !input.brand) {
          return NextResponse.json({ ok: false, error: "Muadil araması için parça numarası ve araç/üretici markası gerekli." }, { status: 400 });
        }
        const p = new URLSearchParams({ article: input.article, brand: input.brand, page: String(input.page), per_page: "100", lang: "en" });
        path = `/aftermarket/analogs?${p}`; cost = "2 tokens"; break;
      }
      case "fitment":
        if (!input.art_id) return NextResponse.json({ ok: false, error: "Uyumluluk sorgusu için art_id gerekli." }, { status: 400 });
        path = `/aftermarket/articles/${input.art_id}/vehicles?page=${input.page}&per_page=100&lang=en`; cost = "2 tokens"; break;
      case "article-detail":
        if (!input.art_id) return NextResponse.json({ ok: false, error: "Parça detayı için art_id gerekli." }, { status: 400 });
        path = `/aftermarket/articles/${input.art_id}?lang=en`; cost = "2 tokens"; break;
      case "vag-vin":
        if (!input.vin) return NextResponse.json({ ok: false, error: "17 karakterli VIN gerekli." }, { status: 400 });
        path = `/vag/vin/${encodeURIComponent(input.vin)}`; cost = "50 tokens"; break;
      case "toyota-vin":
        if (!input.vin) return NextResponse.json({ ok: false, error: "17 karakterli VIN gerekli." }, { status: 400 });
        path = `/toyota/vin/${encodeURIComponent(input.vin)}`; cost = "50 tokens"; break;
    }
    const data = await catalogRequest(path);
    return NextResponse.json({ ok: true, operation: input.op, estimatedCost: cost, provider: "plan.parts", data });
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ ok: false, error: error.issues[0]?.message ?? "Geçersiz sorgu." }, { status: 400 });
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Katalog sorgusu başarısız." }, { status: 502 });
  }
}
