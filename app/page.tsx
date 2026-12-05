"use client";

import { FormEvent, useState } from "react";

type Vehicle = {
  vin: string; make: string | null; model: string | null; modelYear: string | null;
  trim: string | null; bodyClass: string | null; engine: string | null; fuelType: string | null;
  transmission: string | null; driveType: string | null; manufacturer: string | null;
  country: string | null; source: string; warnings: string[];
};
type AnyRecord = Record<string, unknown>;
type Mode = "vin" | "oem" | "analogs" | "vehicles" | "fitment" | "brands";
const labels: Record<Mode, string> = {
  vin: "VIN ile araç bul", oem: "OEM parça ara", analogs: "Muadil / eşdeğer bul",
  vehicles: "Marka-model seç", fitment: "Parça uyumluluğu", brands: "Marka kataloğu",
};
const vehicleFields: Array<[string, keyof Vehicle]> = [
  ["Marka", "make"], ["Model", "model"], ["Model yılı", "modelYear"], ["Donanım", "trim"],
  ["Kasa tipi", "bodyClass"], ["Motor", "engine"], ["Yakıt", "fuelType"],
  ["Şanzıman", "transmission"], ["Çekiş", "driveType"], ["Üretici", "manufacturer"],
  ["Üretim ülkesi", "country"],
];
function obj(value: unknown): AnyRecord { return value && typeof value === "object" ? value as AnyRecord : {}; }
function list(value: unknown): AnyRecord[] { return Array.isArray(value) ? value.map(obj) : []; }
function nestedRows(value: unknown): AnyRecord[] {
  const root = obj(value); const data = obj(root.data);
  for (const candidate of [data.results, data.crosses, data.vehicles, data.items, root.results, root.crosses, root.vehicles]) {
    const rows = list(candidate); if (rows.length) return rows;
  }
  return [];
}
function pretty(value: unknown) { return JSON.stringify(value, null, 2); }

export default function Home() {
  const [mode, setMode] = useState<Mode>("vin");
  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [payload, setPayload] = useState<unknown>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [sessionState, setSessionState] = useState<unknown>(null);
  const [tree, setTree] = useState<unknown>(null);
  const [oemResults, setOemResults] = useState<unknown>(null);
  const [brandVinData, setBrandVinData] = useState<unknown>(null);

  function resetResults() {
    setError(""); setPayload(null); setVehicle(null);
    setSessionId(""); setSessionState(null); setTree(null); setOemResults(null); setBrandVinData(null);
  }
  async function api(url: string, method = "GET") {
    const response = await fetch(url, { method });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error ?? "Sorgu başarısız.");
    return data;
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (mode === "analogs" && !brand.trim()) { setError("Muadil araması için marka gerekli. OEM numarası için araç markasını (örn. VW), aftermarket numarası için parça üreticisini (örn. BOSCH) girin."); return; }
    resetResults(); setLoading(true);
    try {
      if (mode === "vin") {
        const data = await api(`/api/vin?vin=${encodeURIComponent(query)}`);
        setVehicle(data.vehicle as Vehicle);
      } else if (mode === "oem") {
        setPayload(await api(`/api/parts?type=oe&query=${encodeURIComponent(query)}`));
      } else if (mode === "analogs") {
        setPayload(await api(`/api/catalog?op=analogs&article=${encodeURIComponent(query)}&brand=${encodeURIComponent(brand)}`));
      } else if (mode === "vehicles") {
        const p = new URLSearchParams({ op: "vehicles" });
        if (brand.trim()) p.set("brand", brand.trim());
        if (model.trim()) p.set("model", model.trim());
        if (year.trim()) p.set("year", year.trim());
        setPayload(await api(`/api/catalog?${p}`));
      } else if (mode === "fitment") {
        setPayload(await api(`/api/catalog?op=fitment&art_id=${encodeURIComponent(query)}`));
      } else {
        setPayload(await api("/api/catalog?op=brands"));
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Beklenmeyen hata."); }
    finally { setLoading(false); }
  }
  async function runSpecificVin(kind: "vag-vin" | "toyota-vin") {
    if (!vehicle) return;
    setLoading(true); setError(""); setBrandVinData(null);
    try {
      const data = await api("/api/catalog?op=" + kind + "&vin=" + encodeURIComponent(vehicle.vin));
      setBrandVinData(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Marka OEM VIN sorgusu başarısız.");
    } finally { setLoading(false); }
  }
  async function runOem(action: "start" | "state" | "tree" | "results" | "load", extra = "") {
    setLoading(true); setError("");
    try {
      const p = new URLSearchParams({ action });
      if (action === "start") p.set("vin", vehicle?.vin ?? query);
      else if (sessionId) p.set("sessionId", sessionId);
      if (action === "load") p.set("nodeIds", extra);
      const data = await api(`/api/oem?${p}`);
      const body = obj(data.data);
      if (action === "start") {
        const id = String(body.session_id ?? obj(body.data).session_id ?? "");
        if (!id) throw new Error("Sağlayıcı oturum numarası döndürmedi.");
        setSessionId(id); setSessionState(data.data);
      } else if (action === "state") setSessionState(data.data);
      else if (action === "tree") setTree(data.data);
      else if (action === "results" || action === "load") setOemResults(data.data);
    } catch (e) { setError(e instanceof Error ? e.message : "OEM katalog işlemi başarısız."); }
    finally { setLoading(false); }
  }

  const mainPlaceholder = mode === "vin" ? "17 karakterli VIN numarası" :
    mode === "fitment" ? "plan.parts art_id" :
    mode === "analogs" ? "OEM veya aftermarket parça numarası" :
    mode === "oem" ? "OEM / üretici parça numarası" : "";
  const records = nestedRows(payload);
  const meta = obj(payload);
  const providerResults = list(meta.results);
  const total = providerResults.reduce((sum, item) => sum + (typeof item.count === "number" ? item.count : 0), 0);

  return <main className="shell">
    <header className="topbar">
      <div className="brand"><span className="brandmark">PA</span> PARÇA ATLASI</div>
      <span className="pill">Çok kaynaklı otomotiv parça araştırması</span>
    </header>
    <section className="hero">
      <div className="eyebrow">VIN · OEM · MUADİL · UYUMLULUK · KATALOG</div>
      <h1>Doğru parçayı,<br/>doğru araç için bulun.</h1>
      <p className="sub">Araç kimliğini çözümleyin, OEM numaralarını ve eşdeğerlerini araştırın; katalog uyumluluğunu kaynak verisiyle inceleyin.</p>
    </section>
    <section className="panel">
      <div className="tabs">
        {(Object.keys(labels) as Mode[]).map(key => <button type="button" key={key} className={`tab ${mode === key ? "active" : ""}`} onClick={() => {setMode(key);setBrand("");setModel("");setYear("");resetResults();}}>{labels[key]}</button>)}
      </div>
      <form onSubmit={submit}>
        {mode === "vehicles" && <div className="searchrow extra"><input value={brand} onChange={e=>setBrand(e.target.value)} placeholder="Marka (örn. VW, BMW, TOYOTA)"/><input value={model} onChange={e=>setModel(e.target.value)} placeholder="Model (örn. Golf, Corolla)"/><input value={year} onChange={e=>setYear(e.target.value)} placeholder="Yıl" inputMode="numeric"/></div>}
        {mode === "analogs" && <div className="searchrow extra"><input value={brand} onChange={e=>setBrand(e.target.value)} placeholder="Araç markası veya parça üreticisi (örn. HYUNDAI, BOSCH)"/></div>}
        {mode !== "brands" && <div className="searchrow">
          <input value={query} onChange={e=>setQuery(e.target.value.toUpperCase())} placeholder={mainPlaceholder} maxLength={mode === "vin" ? 17 : 64} aria-label="Arama değeri"/>
          <button className="primary" disabled={loading || (mode !== "vehicles" && !query.trim()) || (mode === "vehicles" && !brand.trim() && !model.trim() && !year.trim()) || (mode === "analogs" && !brand.trim())}>{loading ? "Sorgulanıyor..." : "Sorgula"}</button>
        </div>}
        {mode === "brands" && <button className="primary" disabled={loading} type="submit">{loading ? "Yükleniyor..." : "708+ marka kataloğunu getir"}</button>}
        <p className="hint">
          {mode === "vin" ? "VIN çözümleme şu anda NHTSA vPIC kullanır. Pazar kapsamı üreticiye göre değişebilir." :
           mode === "oem" ? "OEM araması plan.parts Aftermarket kataloğunda gerçek kayıt arar." :
           mode === "analogs" ? "OEM numarası için araç markası; aftermarket numarası için parça üreticisi girin. Başarılı istek 2 token." :
           mode === "vehicles" ? "708+ üretici kataloğunda marka, model ve üretim yılıyla K-Type araç kaydı arayın. Başarılı istek 1 token." :
           mode === "fitment" ? "Arama sonucundaki art_id ile parçanın katalogdaki araç uygulamalarını sorgulayın. Başarılı istek 2 token." :
           "Marka listesi sağlayıcıdan canlı alınır. Başarılı istek 1 token."}
        </p>
      </form>
    </section>
    {error && <section className="result"><div className="error">{error}</div></section>}
    {vehicle && <section className="result">
      <h2>{[vehicle.modelYear, vehicle.make, vehicle.model].filter(Boolean).join(" ") || "Araç bilgisi çözümlendi"}</h2>
      <div className="grid">{vehicleFields.map(([label,key])=><div className="field" key={key}><small>{label}</small><strong>{String(vehicle[key] || "Veri yok")}</strong></div>)}</div>
      {vehicle.warnings?.map((warning,i)=><div className="notice" key={i}>{warning}</div>)}
      <p className="hint">Kaynak: {vehicle.source}. Bu VIN çözümü tek başına parça uyumluluğu kanıtı değildir.</p>
      <div className="actionrow">
        <button className="secondary" type="button" disabled={loading} onClick={()=>runOem("start")}>OEM VIN parça ağacını aç · 200 token</button>
        <button className="secondary" type="button" disabled={loading} onClick={()=>runSpecificVin("vag-vin")}>VAG VIN kataloğu · 50 token</button>
        <button className="secondary" type="button" disabled={loading} onClick={()=>runSpecificVin("toyota-vin")}>Toyota / Lexus VIN kataloğu · 50 token</button>
      </div>
      <div className="hint">OEM VIN kataloğu beta özelliğidir; ilk başarılı oturum 200 token, düğüm yükleme 20 token / düğüm olabilir. Başlatma işlemi manuel yapılır.</div>
    </section>}
    {payload !== null && <section className="result">
      <h2>{mode === "oem" ? "OEM katalog sonuçları" : mode === "analogs" ? "Muadil / eşdeğer parçalar" : mode === "vehicles" ? "Araç K-Type sonuçları" : mode === "fitment" ? "Araç uyumluluk kayıtları" : "Üretici markaları"}</h2>
      <p className="hint">Sağlayıcı: plan.parts · {String(meta.estimatedCost ?? "Token maliyeti sağlayıcıya bağlı")}</p>
      {mode === "oem" && <p className="hint">{total || total === 0 ? total : "—"} katalog kaydı bildirildi.</p>}
      {records.length > 0 ? <div className="grid">
        {records.map((record,index)=><article className="field" key={String(record.art_id ?? record.ktype ?? record.article_nr ?? record.brand ?? index)}>
          <small>{String(record.match_type ?? record.match ?? record.modification ?? record.category ?? "Katalog kaydı")}</small>
          <strong>{String(record.article_nr ?? record.article ?? record.brand ?? record.model_series ?? record.name ?? record.ktype ?? "Kayıt")}</strong>
          {record.part_name != null && <div>{String(record.part_name)}</div>}
          {record.display_nr != null && <div>OEM / referans: {String(record.display_nr)}</div>}
          {record.brand != null && <div>Marka: {String(record.brand)}</div>}
          {record.sup_brand != null && <div>Üretici: {String(record.sup_brand)}</div>}
          {record.model_series != null && <div>Model: {String(record.model_series)}</div>}
          {record.modification != null && <div>Versiyon: {String(record.modification)}</div>}
          {(record.year_from != null || record.year_to != null) && <div>Yıl: {String(record.year_from ?? "?")} – {String(record.year_to ?? "?")}</div>}
          {record.power_ps != null && <div>Güç: {String(record.power_ps)} PS</div>}
          {record.fitting_position != null && <div>Konum: {String(record.fitting_position)}</div>}
          {record.art_id != null && <div>art_id: {String(record.art_id)}</div>}
          {record.ktype != null && <div>K-Type: {String(record.ktype)}</div>}
          {record.article_url != null && <a href={String(record.article_url).startsWith("http") ? String(record.article_url) : `https://cdn.plan.parts${String(record.article_url)}`} target="_blank" rel="noreferrer">Katalog kaydını aç</a>}
          {record.img_url != null && <a href={String(record.img_url)} target="_blank" rel="noreferrer">Parça görselini aç</a>}
        </article>)}
      </div> : <pre className="json">{pretty(payload)}</pre>}
      <p className="hint">Katalog eşleşmesi, VIN&apos;e özel uyumluluk anlamına gelmez. Kesin uygunluk için araç/şasi ve üretim kriterleri ayrıca doğrulanmalıdır.</p>
    </section>}
    {brandVinData !== null && <section className="result"><h2>Markaya özel OEM VIN yanıtı</h2><pre className="json">{pretty(brandVinData)}</pre><p className="hint">Yalnızca ilgili OEM kataloğunda tanımlı marka ve araçlarda veri döner.</p></section>}
    {sessionId && <section className="result">
      <h2>VIN OEM kataloğu · Oturum {sessionId}</h2>
      <div className="actionrow">
        <button className="secondary" type="button" disabled={loading} onClick={()=>runOem("state")}>Oturum durumunu getir</button>
        <button className="secondary" type="button" disabled={loading} onClick={()=>runOem("tree")}>Parça ağacını getir</button>
        <button className="secondary" type="button" disabled={loading} onClick={()=>runOem("results")}>Yüklenen parçaları göster</button>
      </div>
      <form className="nodeform" onSubmit={e=>{e.preventDefault();const fd=new FormData(e.currentTarget);void runOem("load",String(fd.get("nodeIds")??""));}}>
        <input name="nodeIds" placeholder="Yaprak node ID'leri (virgülle, en fazla 20)"/>
        <button className="secondary" disabled={loading}>Şema düğümlerini yükle · 20 token/düğüm</button>
      </form>
      {sessionState !== null && <><h3>Oturum durumu</h3><pre className="json">{pretty(sessionState)}</pre></>}
      {tree !== null && <><h3>Parça ağacı</h3><pre className="json">{pretty(tree)}</pre></>}
      {oemResults !== null && <><h3>Şema ve OEM parça sonuçları</h3><pre className="json">{pretty(oemResults)}</pre></>}
      <p className="hint">OEM VIN katalog API&apos;si beta durumundadır. Ağaçta yaprak düğümler yüklenince şema, pozisyon ve OEM numaraları sonuçlarda görünür.</p>
    </section>}
    <section className="features">
      <article className="feature"><b>708+ marka</b><p>Aftermarket kataloğunda üretici, model ve K-Type araç araması.</p></article>
      <article className="feature"><b>OEM ve muadil</b><p>OEM referanslarından eşdeğer satış sonrası parça numaralarına geçiş.</p></article>
      <article className="feature"><b>Uyumluluk ve şemalar</b><p>Parça araç uygulamaları, ayrıca VAG ve Toyota/Lexus OEM VIN katalogları.</p></article>
    </section>
    <footer>Parça Atlası · Kaynak ve uyumluluk uyarılarıyla gerçek katalog verisi.</footer>
  </main>;
}
