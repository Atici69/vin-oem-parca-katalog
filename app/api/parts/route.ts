import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { searchCatalogs } from "@/lib/catalog/provider";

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
    const providers = await searchCatalogs(input.type, input.query);
    if (providers.length === 0) {
      return NextResponse.json({
        ok: false,
        code: "CATALOG_PROVIDER_NOT_CONFIGURED",
        error: "Henüz API anahtarı tanımlanmış bir parça kataloğu yok. plan.parts bağlantısı sunucu ortam değişkenine eklendiğinde gerçek arama açılır.",
        results: [],
        providers: [],
      }, { status: 503 });
    }

    const results = providers.flatMap((item) => item.status === "ok" ? [item.result] : []);
    const errors = providers.flatMap((item) => item.status === "error" ? [{ provider: item.provider, message: item.message }] : []);
    return NextResponse.json({
      ok: true,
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
    return NextResponse.json({ ok: false, error: "Parça kataloğu şu anda yanıt vermiyor." }, { status: 502 });
  }
}
