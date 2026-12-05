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

export type EmshcloudAnalogResult = {
  rows: ReturnType<typeof toCatalogRow>[];
  cost: number;
  remaining: number | null;
};

/**
 * Katalog kaydını arayüzün kullandığı parça kaydına çevirir.
 * `art_id` bilinçli olarak eklenmez: parça detayı ve uyumluluk uçları plan.parts
 * kayıt numaralarıyla çalıştığı için emshcloud kimlikleri oraya gönderilmemeli.
 */
export function toCatalogRow(part: EmshcloudPart, oem?: string) {
  return {
    brand: part.marka_adi ?? "",
    article_nr: part.parca_no ?? "",
    part_name: part.ad ?? "",
    category: part.montaj_grubu ?? "",
    matched_oems: oem ? [oem] : [],
  };
}

export type EmshcloudVehicleBrand = {
  id: number;
  ad: string;
  slug: string | null;
  logo: string | null;
  uyan_parca_sayisi: number | null;
};

export type EmshcloudVehicleModel = {
  id: number;
  ad: string;
  tam_ad: string;
  seri: string | null;
  govde: string | null;
  uretim_bas: string | null;
  uretim_bit: string | null;
  uyan_parca_sayisi: number | null;
};

export type EmshcloudVehicleMotor = {
  tip: string;
  ktype: number;
  ad: string;
  motor_kodu: string | null;
  hacim_cc: number | null;
  guc_hp: number | null;
  guc_kw: number | null;
  yakit: string | null;
  kasa_tipi: string | null;
  uretim_bas: string | null;
  uretim_bit: string | null;
};

export type EmshcloudVehiclePartsResult = {
  toplam: number;
  sayfa: number;
  limit: number;
  sayfa_sayisi: number;
  parcalar: EmshcloudPart[];
  cost: number;
  remaining: number | null;
};

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function emshcloudConfigured(): boolean {
  return Boolean(process.env.EMSHCLOUD_API_KEY?.trim());
}

async function request<T>(path: string, params: Record<string, string | string[]>): Promise<EmshcloudEnvelope<T>> {
  const key = process.env.EMSHCLOUD_API_KEY?.trim();
  if (!key) throw new Error("EMSHCLOUD_API_KEY sunucu ortam değişkeni tanımlanmamış.");
  const base = (process.env.EMSHCLOUD_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const url = new URL(base + path);
  for (const [name, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== "") url.searchParams.append(name, item);
      }
    } else if (value !== "") {
      url.searchParams.set(name, value);
    }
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

/**
 * Muadil / eşdeğer parça araması.
 * 1) Numara bir OEM numarasıysa: o numarayı kullanan tüm parçalar (/v1/oem).
 * 2) Değilse: parça numarasıyla parçayı bul, eskiyen ↔ yeni parça zincirini getir (/v1/parca-muadil).
 */
export async function searchEmshcloudAnalogs(article: string, brand: string, limit = 500): Promise<EmshcloudAnalogResult> {
  let cost = 0;
  let remaining: number | null = null;
  const rows: ReturnType<typeof toCatalogRow>[] = [];
  const seen = new Set<string>();

  const push = (part: EmshcloudPart, oem?: string) => {
    const key = `${part.marka_adi ?? ""}::${part.parca_no ?? ""}`.toLocaleUpperCase("tr-TR");
    if (!part.parca_no || seen.has(key)) return;
    seen.add(key);
    rows.push(toCatalogRow(part, oem));
  };

  const oemResult = await request<EmshcloudPart[]>("/v1/oem", { kod: article, limit: String(limit) });
  cost += oemResult.meta?.maliyet ?? 1;
  remaining = oemResult.meta?.kalan_istek ?? null;
  for (const part of asParts(oemResult.sonuc)) push(part, article);
  if (rows.length > 0) return { rows, cost, remaining };

  const partResult = await request<EmshcloudPart[]>("/v1/ara", {
    kod: brand ? `${brand} ${article}` : article,
    limit: "10",
  });
  cost += partResult.meta?.maliyet ?? 1;
  remaining = partResult.meta?.kalan_istek ?? null;
  const source = asParts(partResult.sonuc)[0];
  if (!source) return { rows, cost, remaining };

  const chainPayload = await request<Array<{
    yon?: string;
    no?: string;
    hedef_no?: string;
    hedef_marka?: string;
    hedef_parca_id?: number;
  }>>("/v1/parca-muadil", { id: String(source.id) });
  cost += chainPayload.meta?.maliyet ?? 1;
  remaining = chainPayload.meta?.kalan_istek ?? null;
  if (Array.isArray(chainPayload.sonuc)) {
    for (const row of chainPayload.sonuc) {
      const number = row.hedef_no ?? row.no;
      if (!number) continue;
      push({ id: row.hedef_parca_id ?? 0, parca_no: number, marka_adi: row.hedef_marka ?? "", ad: "" });
    }
  }
  return { rows, cost, remaining };
}

/** Araç markaları listesi (emshcloud). */
export async function getVehicleBrands(): Promise<{ brands: EmshcloudVehicleBrand[]; cost: number | null; remaining: number | null }> {
  const payload = await request<EmshcloudVehicleBrand[]>("/v1/arac-marka", {});
  return {
    brands: asArray<EmshcloudVehicleBrand>(payload.sonuc),
    cost: payload.meta?.maliyet ?? null,
    remaining: payload.meta?.kalan_istek ?? null,
  };
}

/** Markaya ait modeller (emshcloud). */
export async function getVehicleModels(brandId: number, seri?: string): Promise<{ models: EmshcloudVehicleModel[]; cost: number | null; remaining: number | null }> {
  const params: Record<string, string> = { marka: String(brandId) };
  if (seri) params.seri = seri;
  const payload = await request<EmshcloudVehicleModel[]>("/v1/arac-model", params);
  return {
    models: asArray<EmshcloudVehicleModel>(payload.sonuc),
    cost: payload.meta?.maliyet ?? null,
    remaining: payload.meta?.kalan_istek ?? null,
  };
}

/** Markanın seri özet listesi (emshcloud). */
export async function getVehicleSeries(brandId: number): Promise<{ series: unknown[]; cost: number | null; remaining: number | null }> {
  const payload = await request<unknown[]>("/v1/arac-seri", { marka: String(brandId)) });
  return {
    series: asArray<unknown>(payload.sonuc),
    cost: payload.meta?.maliyet ?? null,
    remaining: payload.meta?.kalan_istek ?? null,
  };
}

/** Modele ait motor/tip varyantları (emshcloud). */
export async function getVehicleMotors(modelId: number): Promise<{ motors: EmshcloudVehicleMotor[]; cost: number | null; remaining: number | null }> {
  const payload = await request<EmshcloudVehicleMotor[]>("/v1/arac-motor", { model: String(modelId) });
  return {
    motors: asArray<EmshcloudVehicleMotor>(payload.sonuc),
    cost: payload.meta?.maliyet ?? null,
    remaining: payload.meta?.kalan_istek ?? null,
  };
}

/** Araca uyan parçalar (emshcloud). */
export async function getVehicleParts(tip: string, ktype: number, page = 1, limit = 100): Promise<EmshcloudVehiclePartsResult> {
  const payload = await request<{ toplam?: number; sayfa?: number; limit?: number; sayfa_sayisi?: number; parcalar?: EmshcloudPart[] }>("/v1/arac-parca", {
    tip,
    ktype: String(ktype),
    s: String(page),
    limit: String(limit),
  });
  const sonuc = (payload.sonuc && typeof payload.sonuc === "object") ? payload.sonuc as { toplam?: number; sayfa?: number; limit?: number; sayfa_sayisi?: number; parcalar?: EmshcloudPart[] } : {};
  return {
    toplam: Number(sonuc.toplam ?? 0),
    sayfa: Number(sonuc.sayfa ?? page),
    limit: Number(sonuc.limit ?? limit),
    sayfa_sayisi: Number(sonuc.sayfa_sayisi ?? 1),
    parcalar: asArray<EmshcloudPart>(sonuc.parcalar),
    cost: payload.meta?.maliyet ?? 1,
    remaining: payload.meta?.kalan_istek ?? null,
  };
}
