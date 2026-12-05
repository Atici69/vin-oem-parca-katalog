"use client";

import { FormEvent, useState } from "react";

type Vehicle = {
  vin: string; make: string | null; model: string | null; modelYear: string | null;
  trim: string | null; bodyClass: string | null; engine: string | null; fuelType: string | null;
  transmission: string | null; driveType: string | null; manufacturer: string | null;
  country: string | null; source: string; warnings: string[];
};

const fields: Array<[string, keyof Vehicle]> = [
  ["Marka", "make"], ["Model", "model"], ["Model yılı", "modelYear"],
  ["Donanım", "trim"], ["Kasa tipi", "bodyClass"], ["Motor", "engine"],
  ["Yakıt", "fuelType"], ["Şanzıman", "transmission"], ["Çekiş", "driveType"],
  ["Üretici", "manufacturer"], ["Üretim ülkesi", "country"],
];

export default function Home() {
  const [mode, setMode] = useState<"vin" | "oem">("vin");
  const [query, setQuery] = useState("");
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(""); setVehicle(null);
    setLoading(true);
    try {
      const endpoint = mode === "vin"
        ? `/api/vin?vin=${encodeURIComponent(query)}`
        : `/api/parts?type=oe&query=${encodeURIComponent(query)}`;
      const response = await fetch(endpoint);
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error ?? "Sorgu başarısız.");
      if (mode === "vin") setVehicle(data.vehicle);
      else {
        const total = (data.results ?? []).reduce((sum: number, item: { count?: number }) => sum + (item.count ?? 0), 0);
        const sources = (data.results ?? []).map((item: { provider: string; count: number }) => `${item.provider}: ${item.count} kayıt`).join(" · ");
        setError(total > 0 ? `${total} katalog kaydı bulundu. ${sources}` : (data.providerErrors?.length ? data.providerErrors.map((item: { provider: string; message: string }) => `${item.provider}: ${item.message}`).join(" · ") : "Bu numara için katalog sonucu bulunamadı."));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally { setLoading(false); }
  }

  return <main className="shell">
    <header className="topbar">
      <div className="brand"><span className="brandmark">PA</span> PARÇA ATLASI</div>
      <span className="pill">Geliştirme sürümü · VIN veri bağlantısı aktif</span>
    </header>
    <section className="hero">
      <div className="eyebrow">Akıllı otomotiv parça araştırması</div>
      <h1>Doğru parçayı,<br/>doğru araç için bulun.</h1>
      <p className="sub">VIN numarasıyla aracınızı tanımlayın. OEM numarasıyla parça arayın. Uyumlu alternatifleri tek yerde karşılaştırın.</p>
    </section>
    <section className="panel">
      <div className="tabs">
        <button className={`tab ${mode === "vin" ? "active" : ""}`} onClick={() => {setMode("vin");setError("");}}>VIN ile araç bul</button>
        <button className={`tab ${mode === "oem" ? "active" : ""}`} onClick={() => {setMode("oem");setError("");}}>OEM numarası ile parça bul</button>
      </div>
      <form onSubmit={submit}>
        <div className="searchrow">
          <input value={query} onChange={e => setQuery(e.target.value.toUpperCase())}
            placeholder={mode === "vin" ? "17 karakterli VIN numarasını girin" : "OEM / üretici parça numarasını girin"}
            maxLength={mode === "vin" ? 17 : 40} aria-label="Arama değeri" />
          <button className="primary" disabled={loading || !query.trim()}>{loading ? "Sorgulanıyor..." : "Sorgula"}</button>
        </div>
        <p className="hint">{mode === "vin" ? "Örnek VIN: 1HGCM82633A004352 · I, O ve Q harfleri VIN içinde kullanılmaz." : "OEM araması plan.parts bağlantısı etkinleştirildiğinde gerçek katalog verisi döndürür."}</p>
      </form>
    </section>
    {error && <div className="result"><div className="error">{error}</div></div>}
    {vehicle && <section className="result">
      <h2>{[vehicle.modelYear, vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Araç bilgisi kısmen çözümlendi"}</h2>
      <div className="grid">{fields.map(([label,key]) => <div className="field" key={key}><small>{label}</small><strong>{String(vehicle[key] || "Veri yok")}</strong></div>)}</div>
      {vehicle.warnings.map((warning,i) => <div className="notice" key={i}>{warning}</div>)}
      <p className="hint">Veri kaynağı: {vehicle.source}. Bu sonuç araç tanımlama bilgisidir; parça uyumluluğunu tek başına kanıtlamaz.</p>
    </section>}
    <section className="features">
      <article className="feature"><b>VIN çözümleme</b><p>İlk aşamada NHTSA vPIC üzerinden gerçek VIN sorgusu. Pazar ve marka kapsamı sağlayıcıya göre değişebilir.</p></article>
      <article className="feature"><b>OEM ve muadil arama</b><p>Lisanslı katalog bağlantısı sonrası doğrulanmış OEM numaraları ve üretici muadilleri.</p></article>
      <article className="feature"><b>Araç uyumu ve şemalar</b><p>Şasi, motor ve üretim aralığına göre uyumluluk; lisanslı patlatılmış parça çizimleri.</p></article>
    </section>
    <footer>Parça Atlası · Katalog verileri yalnızca doğrulanmış kaynaklardan sunulur.</footer>
  </main>;
}
