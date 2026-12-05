import type { CatalogProviderResult, CatalogSearchType, ProviderSearchOutcome } from "./types";

const PLAN_PARTS_BASE_URL = "https://cdn.plan.parts/api/v1";

type CatalogProvider = {
  id: "plan.parts";
  searchByNumber(type: CatalogSearchType, query: string): Promise<CatalogProviderResult>;
};

function countRecords(payload: unknown): number {
  if (!payload || typeof payload !== "object") return 0;
  const root = payload as Record<string, unknown>;
  if (typeof root.count === "number") return root.count;
  if (root.data && typeof root.data === "object") {
    const data = root.data as Record<string, unknown>;
    if (typeof data.count === "number") return data.count;
    if (Array.isArray(data.results)) return data.results.length;
    if (Array.isArray(data.items)) return data.items.length;
  }
  if (Array.isArray(root.results)) return root.results.length;
  if (Array.isArray(root.items)) return root.items.length;
  return 0;
}

const planPartsProvider: CatalogProvider = {
  id: "plan.parts",
  async searchByNumber(type, query) {
    const key = process.env.PLAN_PARTS_API_KEY?.trim();
    if (!key) throw new Error("plan.parts API anahtarı tanımlanmamış.");

    const url = new URL(`${PLAN_PARTS_BASE_URL}/aftermarket/search`);
    url.searchParams.set("q", query);
    url.searchParams.set("type", type === "oe" ? "OEM" : "ART");
    url.searchParams.set("lang", "en");
    url.searchParams.set("limit", "60");

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });

    if (!response.ok) {
      if (response.status === 402) throw new Error("plan.parts token bakiyesi bu sorgu için yetersiz.");
      if (response.status === 401) throw new Error("plan.parts API anahtarı geçersiz.");
      if (response.status === 429) throw new Error("plan.parts sorgu sınırına ulaşıldı; daha sonra tekrar deneyin.");
      throw new Error(`plan.parts yanıt vermedi (HTTP ${response.status}).`);
    }

    const payload: unknown = await response.json();
    return {
      provider: "plan.parts",
      query,
      matchType: type,
      count: countRecords(payload),
      data: payload,
    };
  },
};

export function configuredCatalogProviders(): CatalogProvider[] {
  const providers: CatalogProvider[] = [];
  if (process.env.PLAN_PARTS_API_KEY?.trim()) providers.push(planPartsProvider);
  return providers;
}

export async function searchCatalogs(type: CatalogSearchType, query: string): Promise<ProviderSearchOutcome[]> {
  const providers = configuredCatalogProviders();
  return Promise.all(providers.map(async (provider): Promise<ProviderSearchOutcome> => {
    try {
      return { provider: provider.id, status: "ok", result: await provider.searchByNumber(type, query) };
    } catch (error) {
      return {
        provider: provider.id,
        status: "error",
        message: error instanceof Error ? error.message : "Sağlayıcı sorgusu başarısız.",
      };
    }
  }));
}
