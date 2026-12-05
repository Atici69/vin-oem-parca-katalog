import type { CatalogSearchType } from "./types";

export type CatalogPart = {
  articleNumber: string;
  brand: string;
  name: string;
  oeNumbers: string[];
  source: string;
};

export interface CatalogProvider {
  searchByNumber(type: CatalogSearchType, number: string): Promise<CatalogPart[]>;
}

/** Fails closed until a licensed vendor adapter has been implemented. */
export function getCatalogProvider(): CatalogProvider | null {
  const name = process.env.OEM_PROVIDER?.trim().toLowerCase();
  const key = process.env.OEM_PROVIDER_API_KEY?.trim();
  if (!name || !key) return null;
  // Credentials alone do not activate an unimplemented adapter.
  return null;
}