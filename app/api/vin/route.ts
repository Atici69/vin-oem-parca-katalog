import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { decodeVin } from "@/lib/vin";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const vin = request.nextUrl.searchParams.get("vin") ?? "";

  try {
    const vehicle = await decodeVin(vin);
    return NextResponse.json({ ok: true, vehicle });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { ok: false, error: error.issues[0]?.message ?? "Geçersiz VIN." },
        { status: 400 },
      );
    }
    const message = error instanceof Error ? error.message : "Beklenmeyen sunucu hatası.";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
