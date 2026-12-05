import type { CatalogProviderResult, CatalogSearchType, ProviderSearchOutcome } from "./types";

const BASE = "https://cdn.plan.parts/api/v1";
type Json = Record<string, unknown>;

async function request(path: string, init?: RequestInit): Promise<Json> {
  const key = process.env.PLAN_PARTS_API_KEY?.trim();
  if (!key) throw new Error("PLAN_PARTS_API_KEY sunucu ortam değişkeni tanımlanmamış.");
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
    cache: init?.cache ?? "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    if (response.status === 401) throw new Error("plan.parts API anahtarı geçersiz.");
    if (response.status === 402) throw new Error("plan.parts token bakiyesi yetersiz.");
    if (response.status === 404) throw new Error("İstenen katalog kaydı bulunamadı.");
    if (response.status === 429) throw new Error("plan.parts sorgu sınırına ulaşıldı.");
    throw new Error(`plan.parts HTTP ${response.status} yanıtı verdi.`);
  }
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object") throw new Error("plan.parts geçersiz JSON döndürdü.");
  const data = payload as Json;
  if (data.success === false) throw new Error("plan.parts isteği başarısız oldu.");
  return data;
}

function resultCount(payload: Json): number {
  const data = payload.data;
  if (data && typeof data === "object") {
    const d = data as Json;
    if (typeof d.count === "number") return d.count;
    if (typeof d.total === "number") return d.total;
    if (Array.isArray(d.results)) return d.results.length;
    if (Array.isArray(d.crosses)) return d.crosses.length;
  }
  return Array.isArray(payload.results) ? payload.results.length : 0;
}

export async function searchPartNumber(type: CatalogSearchType, query: string): Promise<CatalogProviderResult> {
  const params = new URLSearchParams({ q: query, type: type === "oe" ? "OEM" : "ArticleNumber", lang: "en", limit: "60" });
  const data = await request(`/aftermarket/search?${params}`, { cache: "force-cache", next: { revalidate: 3600 } });
  return { provider: "plan.parts", query, matchType: type, count: resultCount(data), data };
}

export async function catalogRequest(path: string, init?: RequestInit): Promise<Json> {
  return request(path, { ...init, cache: "force-cache", next: { revalidate: 86400 } });
}

export async function searchCatalogs(type: CatalogSearchType, query: string): Promise<ProviderSearchOutcome[]> {
  if (!process.env.PLAN_PARTS_API_KEY?.trim()) return [];
  try {
    const result = await searchPartNumber(type, query);
    return [{ provider: "plan.parts", status: "ok", result }];
  } catch (error) {
    return [{ provider: "plan.parts", status: "error", message: error instanceof Error ? error.message : "Sağlayıcı sorgusu başarısız." }];
  }
}
