import { z } from "zod";

export const vinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-HJ-NPR-Z0-9]{17}$/, "VIN 17 karakter olmalı; I, O ve Q harfleri kullanılamaz.");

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
  source: "NHTSA vPIC";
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
