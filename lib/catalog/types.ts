export type CatalogSearchType = "oe" | "article";
export type CatalogProviderId = "plan.parts" | "emshcloud";
export type CatalogProviderResult = {
  provider: CatalogProviderId;
  query: string;
  matchType: CatalogSearchType;
  count: number;
  data: unknown;
};
export type ProviderSearchOutcome =
  | { provider: CatalogProviderId; status: "ok"; result: CatalogProviderResult }
  | { provider: CatalogProviderId; status: "error"; message: string };
