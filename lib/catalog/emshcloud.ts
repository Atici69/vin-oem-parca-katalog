// emshcloud Katalog API istemcisi.
// Parça verisi emshcloud'dan gelir; fiyat ve stok bilgisi ayrı olarak fiyatlar.csv
// listesinden eşleştirilir (bkz. lib/pricing.ts).

import type { CatalogSearchType } from "./types";

const DEFAULT_BASE_URL = "https://katalog.emshcloud.com";
const TIMEOUT_MS = 20000;

export type EmshcloudPart = {
  id: number;
  parca_no: string;
  marka_adi: string;
  ad: string;
  montaj_grubu?: string | null;
  urun_tipi_id?: number | null;
};

type EmshcloudEnvelope<T> = {
  sonuc?: T;
  meta?: { uc?: string; maliyet?: number; kalan_istek?: number; sure_ms?: number };
};

export type EmshcloudSearchResult = {
  parts: EmshcloudPart[];
  cost: number | null;
  remaining: number | null;
};

/** Katalog kaydını arayüzün kullandığı parça kaydına çevirir. */
export function toCatalogRow(part: EmshcloudPart, oem?: string) {
  return {
    art_id: part.id,
    brand: part.marka_adi ?? "",
    article_nr: part.parca_no ?? "",
    part_name: part.ad ?? "",
    category: part.montaj_grubu ?? "",
    matched_oems: oem ? [oem] : [],
  };
}

export function emshcloudConfigured(): boolean {
  return Boolean(process.env.EMSHCLOUD_API_KEY?.trim());
}

async function request<T>(path: string, params: Record<string, string>): Promise<EmshcloudEnvelope<T>> {
  const key = process.env.EMSHCLOUD_API_KEY?.trim();
  if (!key) throw new Error("EMSHCLOUD_API_KEY sunucu ortam değişkeni tanımlanmamış.");
  const base = (process.env.EMSHCLOUD_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const url = new URL(base + path);
  for (const [name, value] of Object.entries(params)) {
    if (value !== "") url.searchParams.set(name, value);
  }
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "X-API-Key": key, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error("emshcloud kataloğuna ulaşılamadı; bağlantıyı kontrol edin.");
  }
  if (!response.ok) {
    if (response.status === 401) throw new Error("emshcloud API anahtarı geçersiz.");
    if (response.status === 402) throw new Error("emshcloud kredi bakiyesi yetersiz.");
    if (response.status === 404) throw new Error("emshcloud kataloğunda kayıt bulunamadı.");
    if (response.status === 429) throw new Error("emshcloud saatlik sorgu sınırına ulaşıldı.");
    throw new Error(`emshcloud HTTP ${response.status} yanıtı verdi.`);
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!payload || typeof payload !== "object") throw new Error("emshcloud geçersiz JSON döndürdü.");
  return payload as EmshcloudEnvelope<T>;
}

function asParts(value: unknown): EmshcloudPart[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is EmshcloudPart =>
    Boolean(row && typeof row === "object" && typeof (row as EmshcloudPart).parca_no === "string")
  );
}

/** Parça numarası (marka önekli olabilir) ile katalog araması. */
export async function searchPartsByNumber(query: string, limit = 50): Promise<EmshcloudSearchResult> {
  const payload = await request<EmshcloudPart[]>("/v1/ara", { kod: query, limit: String(limit) });
  return {
    parts: asParts(payload.sonuc),
    cost: payload.meta?.maliyet ?? null,
    remaining: payload.meta?.kalan_istek ?? null,
  };
}

/** OEM (orijinal üretici) numarası ile o numarayı kullanan parçaların araması. */
export async function searchPartsByOem(query: string, limit = 50): Promise<EmshcloudSearchResult> {
  const payload = await request<EmshcloudPart[]>("/v1/oem", { kod: query, limit: String(limit) });
  return {
    parts: asParts(payload.sonuc),
    cost: payload.meta?.maliyet ?? null,
    remaining: payload.meta?.kalan_istek ?? null,
  };
}

/** Arayüzdeki arama türüne göre doğru emshcloud ucunu çağırır. */
export async function searchEmshcloud(type: CatalogSearchType, query: string, limit = 50) {
  const result = type === "oe" ? await searchPartsByOem(query, limit) : await searchPartsByNumber(query, limit);
  return {
    rows: result.parts.map(part => toCatalogRow(part, type === "oe" ? query : undefined)),
    cost: result.cost,
    remaining: result.remaining,
  };
}
