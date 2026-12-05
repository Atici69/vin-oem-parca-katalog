import { z } from "zod";

export const vinSchema = z.string().trim().toUpperCase().superRefine((value, ctx) => {
  if (value.length !== 17) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: value.length === 19
        ? "19 karakter girdiniz. Standart şasi numarası 17 karakterdir; ruhsattaki ek iki karakteri araç üzerindeki şasi damgasıyla karşılaştırıp doğru 17 karakteri girin."
        : "Şasi numarası 17 karakter olmalı; I, O ve Q harfleri kullanılamaz.",
    });
    return;
  }
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(value)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Şasi numarasında I, O ve Q harfleri kullanılamaz." });
  }
});

const nhtsaResponseSchema = z.object({
  Results: z.array(z.record(z.string(), z.unknown())).min(1),
});

export type VehicleDecode = {
  vin: string;
  make: string | null;
  model: string | null;
  modelYear: string | null;
  trim: string | null;
  bodyClass: string | null;
  engine: string | null;
  fuelType: string | null;
  transmission: string | null;
  driveType: string | null;
  manufacturer: string | null;
  country: string | null;
  source: "NHTSA vPIC" | "Üretici kodu (WMI)";
  warnings: string[];
};

function valueOf(row: Record<string, unknown>, key: string): string | null {
  const item = row[key];
  if (typeof item !== "string") return null;
  const cleaned = item.trim();
  return cleaned && cleaned.toLowerCase() !== "not applicable" ? cleaned : null;
}

export const WMI_MANUFACTURERS: Record<string, { make: string; manufacturer: string }> = {
  VF1: { make: "Renault", manufacturer: "Renault SAS" },
  VF3: { make: "Peugeot", manufacturer: "Automobiles Peugeot" },
  VF7: { make: "Citroën", manufacturer: "Automobiles Citroën" },
  UU1: { make: "Dacia", manufacturer: "Automobile Dacia S.A." },
  ZFA: { make: "Fiat", manufacturer: "Fiat Auto S.p.A." },
  ZAR: { make: "Alfa Romeo", manufacturer: "Alfa Romeo S.p.A." },
  W0L: { make: "Opel", manufacturer: "Opel Automobile GmbH" },
  WBA: { make: "BMW", manufacturer: "BMW AG" },
  WBS: { make: "BMW", manufacturer: "BMW M GmbH" },
  WBY: { make: "BMW", manufacturer: "BMW AG" },
  WDB: { make: "Mercedes-Benz", manufacturer: "Mercedes-Benz AG" },
  WDD: { make: "Mercedes-Benz", manufacturer: "Mercedes-Benz AG" },
  WVW: { make: "Volkswagen", manufacturer: "Volkswagen AG" },
  WVG: { make: "Volkswagen", manufacturer: "Volkswagen AG" },
  WV1: { make: "Volkswagen", manufacturer: "Volkswagen AG" },
  WV2: { make: "Volkswagen", manufacturer: "Volkswagen AG" },
  WAU: { make: "Audi", manufacturer: "AUDI AG" },
  WUA: { make: "Audi", manufacturer: "AUDI AG" },
  TMB: { make: "Škoda", manufacturer: "Škoda Auto a.s." },
  VSS: { make: "SEAT", manufacturer: "SEAT S.A." },
  WF0: { make: "Ford", manufacturer: "Ford-Werke GmbH" },
  YV1: { make: "Volvo", manufacturer: "Volvo Car Corporation" },
  YV4: { make: "Volvo", manufacturer: "Volvo Car Corporation" },
  SAJ: { make: "Jaguar", manufacturer: "Jaguar Land Rover Limited" },
  SAL: { make: "Land Rover", manufacturer: "Jaguar Land Rover Limited" },
  WP0: { make: "Porsche", manufacturer: "Dr. Ing. h.c. F. Porsche AG" },
  JTD: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
  JTE: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
  JTF: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
  JTG: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
  JTH: { make: "Lexus", manufacturer: "Toyota Motor Corporation" },
  JTJ: { make: "Lexus", manufacturer: "Toyota Motor Corporation" },
  JTK: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
  JTL: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
  JTM: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
  JTN: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
  JT8: { make: "Lexus", manufacturer: "Toyota Motor Corporation" },
  VNK: { make: "Toyota", manufacturer: "Toyota Motor Manufacturing France" },
  SB1: { make: "Toyota", manufacturer: "Toyota Motor Manufacturing UK" },
  NMT: { make: "Toyota", manufacturer: "Toyota Motor Manufacturing Turkey" },
  TMA: { make: "Hyundai", manufacturer: "Hyundai Motor Manufacturing Czech" },
  U5Y: { make: "Kia", manufacturer: "Kia Slovakia" },
};

export function getWmiVehicleMake(vin: string): string | null {
  return WMI_MANUFACTURERS[vin.slice(0, 3)]?.make ?? null;
}

export async function decodeVin(input: string): Promise<VehicleDecode> {
  const vin = vinSchema.parse(input);

  // Avrupa üreticilerinin yaygın WMI kodları. Bu eşleme yalnızca üreticiyi
  // tanımlar; model, motor, donanım veya gerçek montaj ülkesini çözmez.
  const europeanWmi: Record<string, { make: string; manufacturer: string }> = {
    VF1: { make: "Renault", manufacturer: "Renault SAS" },
    VF3: { make: "Peugeot", manufacturer: "Automobiles Peugeot" },
    VF7: { make: "Citroën", manufacturer: "Automobiles Citroën" },
    UU1: { make: "Dacia", manufacturer: "Automobile Dacia S.A." },
    ZFA: { make: "Fiat", manufacturer: "Fiat Auto S.p.A." },
    ZAR: { make: "Alfa Romeo", manufacturer: "Alfa Romeo S.p.A." },
    W0L: { make: "Opel", manufacturer: "Opel Automobile GmbH" },
    WBA: { make: "BMW", manufacturer: "BMW AG" },
    WBS: { make: "BMW", manufacturer: "BMW M GmbH" },
    WBY: { make: "BMW", manufacturer: "BMW AG" },
    WDB: { make: "Mercedes-Benz", manufacturer: "Mercedes-Benz AG" },
    WDD: { make: "Mercedes-Benz", manufacturer: "Mercedes-Benz AG" },
    WVW: { make: "Volkswagen", manufacturer: "Volkswagen AG" },
    WVG: { make: "Volkswagen", manufacturer: "Volkswagen AG" },
    WV1: { make: "Volkswagen", manufacturer: "Volkswagen AG" },
    WV2: { make: "Volkswagen", manufacturer: "Volkswagen AG" },
    WAU: { make: "Audi", manufacturer: "AUDI AG" },
    WUA: { make: "Audi", manufacturer: "AUDI AG" },
    TMB: { make: "Škoda", manufacturer: "Škoda Auto a.s." },
    VSS: { make: "SEAT", manufacturer: "SEAT S.A." },
    WF0: { make: "Ford", manufacturer: "Ford-Werke GmbH" },
    YV1: { make: "Volvo", manufacturer: "Volvo Car Corporation" },
    YV4: { make: "Volvo", manufacturer: "Volvo Car Corporation" },
    SAJ: { make: "Jaguar", manufacturer: "Jaguar Land Rover Limited" },
    SAL: { make: "Land Rover", manufacturer: "Jaguar Land Rover Limited" },
    WP0: { make: "Porsche", manufacturer: "Dr. Ing. h.c. F. Porsche AG" },
    JTD: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
    JTE: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
    JTF: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
    JTG: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
    JTH: { make: "Lexus", manufacturer: "Toyota Motor Corporation" },
    JTJ: { make: "Lexus", manufacturer: "Toyota Motor Corporation" },
    JTK: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
    JTL: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
    JTM: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
    JTN: { make: "Toyota", manufacturer: "Toyota Motor Corporation" },
    JT8: { make: "Lexus", manufacturer: "Toyota Motor Corporation" },
    VNK: { make: "Toyota", manufacturer: "Toyota Motor Manufacturing France" },
    SB1: { make: "Toyota", manufacturer: "Toyota Motor Manufacturing UK" },
    NMT: { make: "Toyota", manufacturer: "Toyota Motor Manufacturing Turkey" },
    TMA: { make: "Hyundai", manufacturer: "Hyundai Motor Manufacturing Czech" },
    U5Y: { make: "Kia", manufacturer: "Kia Slovakia" },
  };
  const wmi = WMI_MANUFACTURERS[vin.slice(0, 3)];
  if (wmi) {
    return {
      vin,
      make: wmi.make,
      model: null,
      modelYear: null,
      trim: null,
      bodyClass: null,
      engine: null,
      fuelType: null,
      transmission: null,
      driveType: null,
      manufacturer: wmi.manufacturer,
      // WMI, aracın fiilî üretim/montaj ülkesini kanıtlamaz.
      country: null,
      source: "Üretici kodu (WMI)",
      warnings: [
        `${wmi.make} üretici kodu (${vin.slice(0, 3)}) tanındı. NHTSA vPIC ABD pazarı doğrulamalarını uygulayabildiğinden bu Avrupa WMI kodunda tek başına güvenilir araç çözümü olarak kullanılmadı.`,
        "WMI eşlemesi yalnızca üreticiyi tanır. Model, model yılı, motor, donanım ve üretim yeri henüz doğrulanmadı; kesin parça uyumluluğu için üreticiye ait şasi/OEM kataloğu veya doğrulanmış araç kaydı gerekir.",
      ],
    };
  }

  const url = `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(vin)}?format=json`;
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
    next: { revalidate: 3600 },
  });

  if (!response.ok) {
    throw new Error(`VIN veri sağlayıcısı yanıt vermedi (HTTP ${response.status}).`);
  }

  const payload: unknown = await response.json();
  const parsed = nhtsaResponseSchema.safeParse(payload);
  if (!parsed.success) throw new Error("VIN sağlayıcısından beklenmeyen veri alındı.");

  const row = parsed.data.Results[0] as Record<string, unknown>;
  const errorCode = valueOf(row, "ErrorCode");
  const warnings: string[] = [];

  if (errorCode && errorCode !== "0") {
    const errorText = valueOf(row, "ErrorText");
    warnings.push(errorText ?? "VIN kısmen çözümlendi; bazı alanlar eksik olabilir.");
  }

  return {
    vin,
    make: valueOf(row, "Make"),
    model: valueOf(row, "Model"),
    modelYear: valueOf(row, "ModelYear"),
    trim: valueOf(row, "Trim"),
    bodyClass: valueOf(row, "BodyClass"),
    engine: valueOf(row, "DisplacementL") ?? valueOf(row, "EngineModel"),
    fuelType: valueOf(row, "FuelTypePrimary"),
    transmission: valueOf(row, "TransmissionStyle"),
    driveType: valueOf(row, "DriveType"),
    manufacturer: valueOf(row, "Manufacturer"),
    country: valueOf(row, "PlantCountry"),
    source: "NHTSA vPIC",
    warnings,
  };
}
