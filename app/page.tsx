"use client";

import { FormEvent, useState } from "react";

type Vehicle = {
  vin: string; make: string | null; model: string | null; modelYear: string | null;
  trim: string | null; bodyClass: string | null; engine: string | null; fuelType: string | null;
  transmission: string | null; driveType: string | null; manufacturer: string | null;
  country: string | null; source: string; warnings: string[];
};

type CatalogRecord = {
  art_id?: number;
  article_nr?: string;
  article_url?: string;
  brand?: string;
  display_nr?: string;
  img_url?: string | null;
  match_type?: string;
  part_name?: string | null;
  sup_brand?: string;
};

type CatalogProviderResult = {
  provider: string;
  count: number;
  data?: { data?: { results?: CatalogRecord[]; count?: number } };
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
  const [catalogResults, setCatalogResults] = useState<CatalogRecord[]>([]);
  const [catalogSummary, setCatalogSummary] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(""); setVehicle(null); setCatalogResults([]); setCatalogSummary("");
    setLoading(true);
    try {
      const endpoint = mode === "vin"
        ? `/api/vin?vin=${encodeURIComponent(query)}`
        : `/api/parts?type=oe&query=${encodeURIComponent(query)}`;
      const response = await fetch(endpoint);
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error ?? "Sorgu başarısız.");
      if (mode === "vin") {
        setVehicle(data.vehicle);
      } else {
        const providers = (data.results ?? []) as CatalogProviderResult[];
        const records = providers.flatMap((item) => item.data?.data?.results ?? []);
        const total = providers.reduce((sum, item) => sum + (item.count ?? 0), 0);
        setCatalogResults(records);
        setCatalogSummary(total > 0
          ? `${total} katalog kaydı bildirildi. Görüntülenen kayıt: ${records.length}.`
          : "Bu numara için katalog sonucu bulunamadı.");
        if (data.providerErrors?.length) {
          setError(data.providerErrors.map((item: { provider: string; message: string }) => `${item.provider}: ${item.message}`).join(" · "));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally { setLoading(false); }
  }

  return <main className="shell">
    <header className="topbar">
      <div className="brand"><span className="brandmark">PA</span> PARÇA ATLASI</div>
      <span className="pill">Geliştirme sürümü · VIN ve katalog bağlantısı aktif</span>
    </header>
    <section className="hero">
      <div className="eyebrow">Akıllı otomotiv parça araştırması</div>
      <h1>Doğru parçayı,<br/>doğru araç için bulun.</h1>
      <p className="sub">VIN numarasıyla aracınızı tanımlayın. OEM numarasıyla parça arayın. Uyumlu alternatifleri tek yerde karşılaştırın.</p>
    </section>
    <section className="panel">
      <div className="tabs">
        <button className={`tab ${mode === "vin" ? "active" : ""}`} onClick={() => {setMode("vin");setError("");setCatalogResults([]);setCatalogSummary("");}}>VIN ile araç bul</button>
        <button className={`tab ${mode === "oem" ? "active" : ""}`} onClick={() => {setMode("oem");setError("");setVehicle(null);}}>OEM numarası ile parça bul</button>
      </div>
      <form onSubmit={submit}>
        <div className="searchrow">
          <input value={query} onChange={e => setQuery(e.target.value.toUpperCase())}
            placeholder={mode === "vin" ? "17 karakterli VIN numarasını girin" : "OEM / üretici parça numarasını girin"}
            maxLength={mode === "vin" ? 17 : 40} aria-label="Arama değeri" />
          <button className="primary" disabled={loading || !query.trim()}>{loading ? "Sorgulanıyor..." : "Sorgula"}</button>
        </div>
        <p className="hint">{mode === "vin" ? "Örnek VIN: 1HGCM82633A004352 · I, O ve Q harfleri VIN içinde kullanılmaz." : "Arama, bağlı katalog sağlayıcısının gerçek kayıtlarını getirir."}</p>
      </form>
    </section>
    {error && <div className="result"><div className="error">{error}</div></div>}
    {catalogSummary && <section className="result">
      <h2>OEM arama sonuçları</h2>
      <p className="hint">{catalogSummary}</p>
      {catalogResults.length > 0 && <div className="grid">
        {catalogResults.map((record, index) => <article className="field" key={record.art_id ?? `${record.article_nr ?? "record"}-${index}`}>
          <small>{record.match_type ?? "Katalog eşleşmesi"}</small>
          <strong>{record.article_nr ?? "Parça numarası yok"}</strong>
          <div>OEM / referans: {record.display_nr ?? "Belirtilmemiş"}</div>
          <div>Marka: {record.brand ?? "Belirtilmemiş"}</div>
          <div>Üretici / tedarikçi: {record.sup_brand ?? "Belirtilmemiş"}</div>
          {record.part_name && <div>{record.part_name}</div>}
          {record.article_url && <a href={record.article_url} target="_blank" rel="noreferrer">Katalog kaydını aç</a>}
        </article>)}
      </div>}
      <p className="hint">Kaynak: plan.parts. Bu eşleşmeler tek başına belirli bir araca uyumluluğu kanıtlamaz; araç uyumluluğu ayrıca doğrulanmalıdır.</p>
    </section>}
    {vehicle && <section className="result">
      <h2>{[vehicle.modelYear, vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Araç bilgisi kısmen çözümlendi"}</h2>
      <div className="grid">{fields.map(([label,key]) => <div className="field" key={key}><small>{label}</small><strong>{String(vehicle[key] || "Veri yok")}</strong></div>)}</div>
      {vehicle.warnings.map((warning,i) => <div className="notice" key={i}>{warning}</div>)}
      <p className="hint">Veri kaynağı: {vehicle.source}. Bu sonuç araç tanımlama bilgisidir; parça uyumluluğunu tek başına kanıtlamaz.</p>
    </section>}
    <section className="features">
      <article className="feature"><b>VIN çözümleme</b><p>İlk aşamada NHTSA vPIC üzerinden gerçek VIN sorgusu. Pazar ve marka kapsamı sağlayıcıya göre değişebilir.</p></article>
      <article className="feature"><b>OEM ve muadil arama</b><p>Bağlı katalog sağlayıcısından gerçek OEM / üretici parça numarası kayıtları.</p></article>
      <article className="feature"><b>Araç uyumu ve şemalar</b><p>Şasi, motor ve üretim aralığına göre uyumluluk; lisanslı patlatılmış parça çizimleri.</p></article>
    </section>
    <footer>Parça Atlası · Katalog verileri yalnızca doğrulanmış kaynaklardan sunulur.</footer>
  </main>;
}
