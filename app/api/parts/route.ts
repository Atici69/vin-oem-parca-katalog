import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { getCatalogProvider } from "@/lib/catalog/provider";

export const runtime = "nodejs";
const schema = z.object({
  type: z.enum(["oe", "article"]),
  query: z.string().trim().min(2, "Arama numarası en az 2 karakter olmalı.").max(64),
});

export async function GET(request: NextRequest) {
  try {
    const input = schema.parse({
      type: request.nextUrl.searchParams.get("type") ?? "oe",
      query: request.nextUrl.searchParams.get("query") ?? "",
    });
    const provider = getCatalogProvider();
    if (!provider) {
      return NextResponse.json({
        ok: false,
        code: "CATALOG_PROVIDER_NOT_CONFIGURED",
        error: "OEM kataloğu henüz etkin değil. Lisanslı veri sağlayıcısı ve sunucu API erişimi tanımlandığında arama açılacak.",
        results: [],
      }, { status: 503 });
    }
    const results = await provider.searchByNumber(input.type, input.query);
    return NextResponse.json({ ok: true, results });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ ok: false, error: error.issues[0]?.message ?? "Geçersiz arama." }, { status: 400 });
    }
    return NextResponse.json({ ok: false, error: "Parça kataloğu şu anda yanıt vermiyor." }, { status: 502 });
  }
}