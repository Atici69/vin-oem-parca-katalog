// Fiyat ve stok katmanı — deneme-11 projesindeki fiyatlar.csv mantığının taşınmış hâli.
// Katalogdan gelen parça numaraları normalize edilerek listedeki OEM numaralarıyla eşleştirilir.

export type PriceRecord = { price: number | null; stock: number };
export type PriceIndex = Map<string, PriceRecord>;

export type PriceLookupInput = {
  articleNr?: unknown;
  brand?: unknown;
  oems?: unknown[];
};

export type PriceView = {
  hasPrice: boolean;
  priceText: string;
  stockText: string;
  stockClass: "in" | "out" | "unknown";
};

/** Parça numaralarını karşılaştırmak için büyük harfe çevirir, noktalama ve boşlukları atar. */
export function normalizePartCode(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function csvCells(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === delimiter && !quoted) {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells.map(cell => cell.trim());
}

function parsePrice(value: string): number | null {
  const text = value.replace(/\s/g, "").replace(/[^\d.,-]/g, "");
  if (!text) return null;
  let normalized = text;
  if (text.includes(".") && text.includes(",")) {
    normalized = text.replace(/\./g, "").replace(",", ".");
  } else if (text.includes(",")) {
    normalized = text.replace(",", ".");
  }
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/** `oem,fiyat,stok` başlıklı CSV içeriğini fiyat indeksine çevirir. */
export function parsePriceCsv(text: string): PriceIndex {
  const index: PriceIndex = new Map();
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(line => line.trim() !== "");
  if (lines.length === 0) return index;
  const delimiter = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const header = csvCells(lines[0], delimiter).map(cell => normalizePartCode(cell).toLowerCase());
  const oemColumn = header.indexOf("oem");
  const priceColumn = header.indexOf("fiyat");
  const stockColumn = header.indexOf("stok");
  if (oemColumn < 0 || priceColumn < 0) return index;
  for (let i = 1; i < lines.length; i += 1) {
    const cells = csvCells(lines[i], delimiter);
    const code = normalizePartCode(cells[oemColumn]);
    if (!code) continue;
    const stock = stockColumn >= 0 ? Number.parseInt(cells[stockColumn] ?? "", 10) : 0;
    index.set(code, {
      price: parsePrice(cells[priceColumn] ?? ""),
      stock: Number.isFinite(stock) && stock > 0 ? stock : 0,
    });
  }
  return index;
}

/**
 * Bir katalog kaydının fiyatını bulur.
 * Sıra: parça numarası → marka + parça numarası → OEM referansları → marka + OEM referansı.
 */
export function findPrice(index: PriceIndex, input: PriceLookupInput): PriceRecord | null {
  if (index.size === 0) return null;
  const brand = normalizePartCode(input.brand);
  const codes = [input.articleNr, ...(input.oems ?? [])].map(normalizePartCode).filter(Boolean);
  for (const code of codes) {
    const direct = index.get(code);
    if (direct) return direct;
    if (brand) {
      const branded = index.get(brand + code);
      if (branded) return branded;
    }
  }
  return null;
}

export function formatPrice(value: number): string {
  return new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value) + " ₺";
}

/** Kartlarda gösterilecek fiyat / stok metinlerini üretir. Eşleşme yoksa "Fiyat için sor". */
export function describePrice(entry: PriceRecord | null): PriceView {
  if (!entry || entry.price == null) {
    return { hasPrice: false, priceText: "Fiyat için sor", stockText: "Stok bilgisi yok", stockClass: "unknown" };
  }
  if (entry.stock > 0) {
    return { hasPrice: true, priceText: formatPrice(entry.price), stockText: `Stokta (${entry.stock} adet)`, stockClass: "in" };
  }
  return { hasPrice: true, priceText: formatPrice(entry.price), stockText: "Siparişle", stockClass: "out" };
}
