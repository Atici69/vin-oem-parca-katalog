import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { catalogRequest } from "@/lib/catalog/provider";
import { emshcloudConfigured, searchEmshcloudAnalogs, getVehicleBrands, getVehicleModels, getVehicleMotors, getVehicleParts, toCatalogRow } from "@/lib/catalog/emshcloud";
import { getWmiVehicleMake } from "@/lib/vin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  op: z.enum(["brands", "vehicles", "analogs", "fitment", "article-detail", "vag-vin", "toyota-vin", "vehicle-brands", "vehicle-models", "vehicle-motors", "vehicle-parts"]),
  brand: z.preprocess((value) => typeof value === "string" && value.trim() === "" ? undefined : value, z.string().trim().min(1).max(80).optional()),
  model: z.preprocess((value) => typeof value === "string" && value.trim() === "" ? undefined : value, z.string().trim().min(1).max(100).optional()),
  year: z.coerce.number().int().min(1950).max(2100).optional(),
  article: z.string().trim().min(2).max(64).optional(),
  art_id: z.coerce.number().int().positive().optional(),
  brand_id: z.coerce.number().int().positive().optional(),
  model_id: z.coerce.number().int().positive().optional(),
  tip: z.string().trim().min(1).max(40).optional(),
  ktype: z.coerce.number().int().positive().optional(),
  vin: z.string().trim().length(17).regex(/^[A-HJ-NPR-Z0-9]{17}$/).optional(),
  page: z.coerce.number().int().min(1).max(100).default(1),
});

export async function GET(request: NextRequest) {
  try {
    const input = querySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    let path = "";
    let cost = "";
    if (input.op === "vag-vin" && input.vin) {
      const make = getWmiVehicleMake(input.vin);
      const allowedMakes = ["Volkswagen", "Audi", "Škoda", "SEAT", "Porsche"];
      if (!make || !allowedMakes.includes(make)) {
        return NextResponse.json({ ok: false, error: "VAG şasi kataloğu için tanınan Volkswagen Grubu / Porsche üretici kodu gerekli. Bu VIN için ücretli sorgu gönderilmedi." }, { status: 400 });
      }
    }
    if (input.op === "toyota-vin" && input.vin) {
      const make = getWmiVehicleMake(input.vin);
      const allowedMakes = ["Toyota", "Lexus"];
      if (!make || !allowedMakes.includes(make)) {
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
        // Muadil/parça zinciri emshcloud'dan gelir; anahtar yoksa plan.parts kullanılır.
        if (emshcloudConfigured()) {
          const result = await searchEmshcloudAnalogs(input.article, input.brand);
          return NextResponse.json({
            ok: true,
            operation: "analogs",
            provider: "emshcloud",
            estimatedCost: `${result.cost} kredi`,
            remainingRequests: result.remaining,
            data: {
              success: true,
              data: {
                total: result.rows.length,
                page: 1,
                pages: 1,
                per_page: result.rows.length,
                results: result.rows,
              },
            },
          }, { status: 200 });
        }
        const p = new URLSearchParams({ article: input.article, brand: input.brand, page: String(input.page), per_page: "100", lang: "en" });
        path = `/aftermarket/analogs?${p}`; cost = "2 tokens"; break;
      }
      case "vehicle-brands": {
        if (!emshcloudConfigured()) return NextResponse.json({ ok: false, error: "emshcloud anahtarı tanımlanmamış." }, { status: 503 });
        const result = await getVehicleBrands();
        return NextResponse.json({ ok: true, operation: "vehicle-brands", provider: "emshcloud", estimatedCost: `${result.cost ?? 1} kredi`, remainingRequests: result.remaining, data: { brands: result.brands } }, { status: 200 });
      }
      case "vehicle-models": {
        if (!emshcloudConfigured()) return NextResponse.json({ ok: false, error: "emshcloud anahtarı tanımlanmamış." }, { status: 503 });
        if (!input.brand_id) return NextResponse.json({ ok: false, error: "Araç markası gerekli." }, { status: 400 });
        const result = await getVehicleModels(input.brand_id);
        return NextResponse.json({ ok: true, operation: "vehicle-models", provider: "emshcloud", estimatedCost: `${result.cost ?? 1} kredi`, remainingRequests: result.remaining, data: { models: result.models } }, { status: 200 });
      }
      case "vehicle-motors": {
        if (!emshcloudConfigured()) return NextResponse.json({ ok: false, error: "emshcloud anahtarı tanımlanmamış." }, { status: 503 });
        if (!input.model_id) return NextResponse.json({ ok: false, error: "Araç modeli gerekli." }, { status: 400 });
        const result = await getVehicleMotors(input.model_id);
        return NextResponse.json({ ok: true, operation: "vehicle-motors", provider: "emshcloud", estimatedCost: `${result.cost ?? 1} kredi`, remainingRequests: result.remaining, data: { motors: result.motors } }, { status: 200 });
      }
      case "vehicle-parts": {
        if (!emshcloudConfigured()) return NextResponse.json({ ok: false, error: "emshcloud anahtarı tanımlanmamış." }, { status: 503 });
        if (!input.tip || !input.ktype) return NextResponse.json({ ok: false, error: "Araç tipi ve ktype gerekli." }, { status: 400 });
        const result = await getVehicleParts(input.tip, input.ktype, input.page ?? 1, 100);
        const rows = result.parcalar.map(part => toCatalogRow(part));
        return NextResponse.json({
          ok: true,
          operation: "vehicle-parts",
          provider: "emshcloud",
          estimatedCost: `${result.cost} kredi`,
          remainingRequests: result.remaining,
          data: {
            success: true,
            data: {
              total: result.toplam,
              page: result.sayfa,
              pages: result.sayfa_sayisi,
              per_page: result.limit,
              results: rows,
            },
          },
        }, { status: 200 });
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
