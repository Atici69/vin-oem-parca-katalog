import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { searchCatalogs } from "@/lib/catalog/provider";
import { emshcloudConfigured, searchEmshcloud } from "@/lib/catalog/emshcloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  type: z.enum(["oe", "article"]).default("oe"),
  query: z.string().trim().min(2, "Arama numarası en az 2 karakter olmalı.").max(64),
});

export async function GET(request: NextRequest) {
  try {
    const input = schema.parse({
      type: request.nextUrl.searchParams.get("type") ?? "oe",
      query: request.nextUrl.searchParams.get("query") ?? "",
    });

    // Parça kayıtları emshcloud kataloğundan gelir; anahtar yoksa plan.parts kullanılır.
    if (emshcloudConfigured()) {
      const { rows, cost, remaining } = await searchEmshcloud(input.type, input.query);
      return NextResponse.json({
        ok: true,
        provider: "emshcloud",
        query: input.query,
        type: input.type,
        estimatedCost: cost != null ? `${cost} kredi` : "Kredi maliyeti sağlayıcıya bağlı",
        remainingRequests: remaining,
        results: [{
          provider: "emshcloud",
          query: input.query,
          matchType: input.type,
          count: rows.length,
          data: { success: true, data: { count: rows.length, results: rows } },
        }],
        providerErrors: [],
        sourceNotice: "Parça kayıtları emshcloud kataloğundan alınır; fiyat ve stok fiyatlar.csv listesinden eşleştirilir.",
      }, { status: 200 });
    }

    const providers = await searchCatalogs(input.type, input.query);
    if (providers.length === 0) {
      return NextResponse.json({
        ok: false,
        code: "CATALOG_PROVIDER_NOT_CONFIGURED",
        error: "Henüz API anahtarı tanımlanmış bir parça kataloğu yok. EMSHCLOUD_API_KEY veya PLAN_PARTS_API_KEY sunucu ortam değişkenine eklendiğinde gerçek arama açılır.",
        results: [],
        providers: [],
      }, { status: 503 });
    }

    const results = providers.flatMap((item) => item.status === "ok" ? [item.result] : []);
    const errors = providers.flatMap((item) => item.status === "error" ? [{ provider: item.provider, message: item.message }] : []);
    return NextResponse.json({
      ok: true,
      provider: "plan.parts",
      query: input.query,
      type: input.type,
      results,
      providerErrors: errors,
      sourceNotice: "Sonuçlar sağlayıcıdan alınan ham katalog kayıtlarıdır. Araç uyumluluğu ayrıca doğrulanmalıdır.",
    }, { status: 200 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ ok: false, error: error.issues[0]?.message ?? "Geçersiz arama." }, { status: 400 });
    }
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : "Parça kataloğu şu anda yanıt vermiyor.",
    }, { status: 502 });
  }
}
