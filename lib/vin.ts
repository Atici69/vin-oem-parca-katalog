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

export async function decodeVin(input: string): Promise<VehicleDecode> {
  const vin = vinSchema.parse(input);

  // VF7, Avrupa pazarı Citroën WMI kodudur. NHTSA vPIC ABD pazarı
  // kurallarını uyguladığı için check-digit/model-year uyarıları üretir;
  // bu araçlarda bu sonuçları araç kimliği gibi sunmayız.
  if (vin.startsWith("VF7")) {
    return {
      vin,
      make: "Citroën",
      model: null,
      modelYear: null,
      trim: null,
      bodyClass: null,
      engine: null,
      fuelType: null,
      transmission: null,
      driveType: null,
      manufacturer: "Automobiles Citroën",
      country: "Fransa",
      source: "Üretici kodu (WMI)",
      warnings: [
        "Citroën üretici kodu (VF7) tanındı. NHTSA vPIC Avrupa araçlarını güvenilir biçimde çözümleyemediğinden bu araç için kullanılmadı.",
        "Model, motor, donanım ve üretim yılı henüz doğrulanmadı. Kesin parça uyumluluğu için üreticiye ait şasi/OEM kataloğu veya araç üzerindeki kimlik bilgileri gerekir.",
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
