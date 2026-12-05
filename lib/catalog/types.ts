export type CatalogSearchType = "oe" | "article";

export type CatalogProviderId = "plan.parts";

export type CatalogProviderResult = {
  provider: CatalogProviderId;
  query: string;
  matchType: CatalogSearchType;
  count: number;
  /** Untouched provider records; the UI must not infer compatibility from their presence. */
  data: unknown;
};

export type ProviderSearchOutcome =
  | { provider: CatalogProviderId; status: "ok"; result: CatalogProviderResult }
  | { provider: CatalogProviderId; status: "error"; message: string };
