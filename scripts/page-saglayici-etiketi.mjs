import { readFileSync, writeFileSync } from "node:fs";

const file = "app/page.tsx";
let source = readFileSync(file, "utf8");

const replacements = [
  [
    '      <p className="hint">Sağlayıcı: plan.parts · {String(meta.estimatedCost ?? "Token maliyeti sağlayıcıya bağlı")}</p>',
    '      <p className="hint">Sağlayıcı: {String(meta.provider ?? "plan.parts")} · {String(meta.estimatedCost ?? "Token maliyeti sağlayıcıya bağlı")}</p>'
  ],
  [
    '"OEM araması plan.parts Aftermarket kataloğunda gerçek kayıt arar."',
    '"OEM araması bağlı katalog sağlayıcısında gerçek kayıt arar."'
  ]
];

for (const [find, replacement] of replacements) {
  const occurrences = source.split(find).length - 1;
  if (occurrences !== 1) {
    throw new Error("Beklenen tek eşleşme bulunamadı (" + occurrences + "): " + find.slice(0, 80));
  }
  source = source.replace(find, replacement);
}

if (!source.includes("meta.provider")) throw new Error("Sağlayıcı etiketi uygulanamadı.");

writeFileSync(file, source);
console.log("app/page.tsx sağlayıcı etiketi güncellendi.");
