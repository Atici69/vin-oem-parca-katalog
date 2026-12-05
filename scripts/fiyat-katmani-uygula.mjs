import { readFileSync, writeFileSync } from "node:fs";

const file = "app/page.tsx";
let source = readFileSync(file, "utf8");

function replaceOnce(find, replacement) {
  const occurrences = source.split(find).length - 1;
  if (occurrences !== 1) {
    throw new Error("Beklenen tek eşleşme bulunamadı (" + occurrences + "): " + find.slice(0, 80));
  }
  source = source.replace(find, replacement);
}

const u = (...items) => items.join("\n");

replaceOnce(
  u('import { FormEvent, useEffect, useState } from "react";', ''),
  u('import { FormEvent, useEffect, useState } from "react";',
    'import { describePrice, findPrice, parsePriceCsv, type PriceIndex, type PriceRecord } from "@/lib/pricing";', '')
);

replaceOnce(
  u('function list(value: unknown): AnyRecord[] { return Array.isArray(value) ? value.map(obj) : []; }', ''),
  u('function list(value: unknown): AnyRecord[] { return Array.isArray(value) ? value.map(obj) : []; }',
    'function priceForRecord(priceIndex: PriceIndex, record: AnyRecord): PriceRecord | null {',
    '  const oems = Array.isArray(record.matched_oems) ? record.matched_oems : record.matched_oem != null ? [record.matched_oem] : [];',
    '  return findPrice(priceIndex, { articleNr: record.article_nr, brand: record.brand, oems });',
    '}', '')
);

replaceOnce(
  'function exportAnalogCsv(records: AnyRecord[]) {',
  'function exportAnalogCsv(records: AnyRecord[], priceIndex: PriceIndex) {'
);

replaceOnce(
  u('    ["Katalog ID", "art_id"],', '  ] as const;'),
  u('    ["Katalog ID", "art_id"],',
    '    ["Fiyat (TL)", "price"],',
    '    ["Stok", "stock"],',
    '  ] as const;')
);

replaceOnce(
  u('      if (key === "matched_oems") return cell(record.matched_oems ?? record.matched_oem);', ''),
  u('      if (key === "matched_oems") return cell(record.matched_oems ?? record.matched_oem);',
    '      if (key === "price") {',
    '        const entry = priceForRecord(priceIndex, record);',
    '        return cell(entry && entry.price != null ? entry.price.toFixed(2) : "Fiyat için sor");',
    '      }',
    '      if (key === "stock") {',
    '        const entry = priceForRecord(priceIndex, record);',
    '        if (!entry || entry.price == null) return cell("-");',
    '        return cell(entry.stock > 0 ? `Stokta (${entry.stock})` : "Siparişle");',
    '      }', '')
);

replaceOnce(
  u('  const [confidenceSlide, setConfidenceSlide] = useState(0);', ''),
  u('  const [confidenceSlide, setConfidenceSlide] = useState(0);',
    '  const [priceIndex, setPriceIndex] = useState<PriceIndex>(() => new Map());',
    '  const [priceState, setPriceState] = useState<"loading" | "ready" | "error">("loading");', '')
);

replaceOnce(
  u('    return () => { window.clearInterval(heroTimer); window.clearInterval(confidenceTimer); };', '  }, []);', ''),
  u('    return () => { window.clearInterval(heroTimer); window.clearInterval(confidenceTimer); };', '  }, []);',
    '  useEffect(() => {',
    '    let active = true;',
    '    fetch("/fiyatlar.csv", { cache: "no-store" })',
    '      .then(response => { if (!response.ok) throw new Error(String(response.status)); return response.text(); })',
    '      .then(text => { if (!active) return; setPriceIndex(parsePriceCsv(text)); setPriceState("ready"); })',
    '      .catch(() => { if (!active) return; setPriceIndex(new Map()); setPriceState("error"); });',
    '    return () => { active = false; };',
    '  }, []);', '')
);

replaceOnce(
  'onClick={() => exportAnalogCsv(visibleAnalogRecords)}',
  'onClick={() => exportAnalogCsv(visibleAnalogRecords, priceIndex)}'
);

replaceOnce(
  u('      {mode === "oem" && <p className="hint">{total || total === 0 ? total : "—"} katalog kaydı bildirildi.</p>}', ''),
  u('      {mode === "oem" && <p className="hint">{total || total === 0 ? total : "—"} katalog kaydı bildirildi.</p>}',
    '      <p className="hint">{priceState === "ready"',
    '        ? `Fiyat ve stok bilgisi fiyatlar.csv listesinden eşleştirilir (${priceIndex.size} kayıt). Listede olmayan parçalarda "Fiyat için sor" yazar.`',
    '        : priceState === "error"',
    '          ? "Fiyat listesi yüklenemedi; tüm parçalarda \\"Fiyat için sor\\" gösteriliyor."',
    '          : "Fiyat listesi yükleniyor…"}</p>', '')
);

replaceOnce(
  u('          const matched = Array.isArray(record.matched_oems) ? record.matched_oems.map(String) : record.matched_oem != null ? [String(record.matched_oem)] : [];', '          return <article'),
  u('          const matched = Array.isArray(record.matched_oems) ? record.matched_oems.map(String) : record.matched_oem != null ? [String(record.matched_oem)] : [];',
    '          const priceView = describePrice(priceForRecord(priceIndex, record));',
    '          const hasPartNumber = [record.article_nr, ...matched].some(value => Boolean(normalizePartText(value)));',
    '          return <article')
);

replaceOnce(
  u('            <div className="analog-name">{inferredPartName(record)}</div>', ''),
  u('            <div className="analog-name">{inferredPartName(record)}</div>',
    '            {hasPartNumber && <div className={`price-block ${priceView.stockClass}`}>',
    '              <strong className="price-amount">{priceView.priceText}</strong>',
    '              <span className={`stock-badge ${priceView.stockClass}`}>{priceView.stockText}</span>',
    '            </div>}', '')
);

if (!source.includes("priceForRecord") || !source.includes("price-block")) {
  throw new Error("Fiyat katmanı eklenemedi; beklenen işaretler bulunamadı.");
}

writeFileSync(file, source);
console.log("app/page.tsx fiyat katmanıyla güncellendi.");
