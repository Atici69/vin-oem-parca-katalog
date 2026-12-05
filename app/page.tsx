"use client";

import { FormEvent, useEffect, useState } from "react";
import { describePrice, findPrice, parsePriceCsv, type PriceIndex, type PriceRecord } from "@/lib/pricing";

type Vehicle = {
  vin: string; make: string | null; model: string | null; modelYear: string | null;
  trim: string | null; bodyClass: string | null; engine: string | null; fuelType: string | null;
  transmission: string | null; driveType: string | null; manufacturer: string | null;
  country: string | null; source: string; warnings: string[];
};
type AnyRecord = Record<string, unknown>;
type Mode = "vin" | "oem" | "analogs" | "vehicles" | "fitment" | "brands";
const labels: Record<Mode, string> = {
  vin: "Şasi No ile ara", oem: "OEM numarasıyla ara", analogs: "Muadil parça bul",
  vehicles: "Araç kataloğu", fitment: "Parça uyumluluğu", brands: "Üretici markaları",
};
const vehicleFields: Array<[string, keyof Vehicle]> = [
  ["Marka", "make"], ["Model", "model"], ["Model yılı", "modelYear"], ["Donanım", "trim"],
  ["Kasa tipi", "bodyClass"], ["Motor", "engine"], ["Yakıt", "fuelType"],
  ["Şanzıman", "transmission"], ["Çekiş", "driveType"], ["Üretici", "manufacturer"],
  ["Üretim ülkesi", "country"],
];
function obj(value: unknown): AnyRecord { return value && typeof value === "object" ? value as AnyRecord : {}; }
function list(value: unknown): AnyRecord[] { return Array.isArray(value) ? value.map(obj) : []; }
function priceForRecord(priceIndex: PriceIndex, record: AnyRecord): PriceRecord | null {
  const oems = Array.isArray(record.matched_oems) ? record.matched_oems : record.matched_oem != null ? [record.matched_oem] : [];
  // OEM aramalarinda kaydin kendi OEM referansi (display_nr) matched_oems alaninda gelmez;
  // fiyat listesiyle eslesebilmesi icin onu da referans listesine ekliyoruz.
  if (record.display_nr != null) oems.push(record.display_nr);
  return findPrice(priceIndex, { articleNr: record.article_nr, brand: record.brand, oems });
}
function normalizePartText(value: unknown): string {
  return String(value ?? "").toLocaleLowerCase("tr-TR").replace(/[\\s._-]/g, "").replace(/[^a-z0-9ğüşöçıİ]/gi, "");
}
function knownOemPart(record: AnyRecord): { category: string; name: string } | null {
  const refs = [
    ...(Array.isArray(record.matched_oems) ? record.matched_oems : []),
    record.matched_oem,
  ].map(normalizePartText);
  // Local reference knowledge: VW group 1J0 698 151 B is a front brake-pad set.
  if (refs.includes("1j0698151b")) return { category: "Fren", name: "Fren balatası" };
  return null;
}
function inferPartCategory(record: AnyRecord): string {
  const text = [record.part_name, record.description, record.category, record.part_type].filter(Boolean).join(" ").toLocaleLowerCase("tr-TR");
  if (/balata|fren|brake|disk|kaliper|kampana/.test(text)) return "Fren";
  if (/filtre|filter/.test(text)) return "Filtre";
  if (/yağ|motor|piston|conta|krank|triger|zincir/.test(text)) return "Motor";
  if (/amortisör|süspansiyon|salıncak|rot başı|direksiyon/.test(text)) return "Süspansiyon";
  if (text.trim()) return "Diğer açıklamalı";
  return knownOemPart(record)?.category ?? "Belirsiz";
}
function inferredPartName(record: AnyRecord): string {
  const supplied = String(record.part_name ?? "").trim();
  if (supplied) return supplied;
  const known = knownOemPart(record);
  return known ? known.name + " muadili (OEM referansından)" : "Ürün adı katalogda belirtilmemiş";
}
function partNameSource(record: AnyRecord): string {
  if (String(record.part_name ?? "").trim()) return "Sağlayıcı katalog adı";
  if (knownOemPart(record)) return "OEM referansından tahmin";
  return "Ad bilgisi yok";
}
function partCategorySource(record: AnyRecord): string {
  const text = [record.part_name, record.description, record.category, record.part_type].filter(Boolean).join(" ").trim();
  if (text) return "Açıklama / katalog alanından sınıflandırıldı";
  if (knownOemPart(record)) return "OEM referansından tahmin";
  return "Tür doğrulanamadı";
}
function nestedRows(value: unknown): AnyRecord[] {
  const root = obj(value);
  const data = obj(root.data);
  const inner = obj(data.data);
  const deeper = obj(inner.data);
  const providerRows = list(root.results);
  const providerData = providerRows.map(item => obj(obj(item).data));
  const candidates = [
    data.results, data.crosses, data.vehicles, data.items,
    inner.results, inner.crosses, inner.vehicles, inner.items,
    deeper.results, deeper.crosses, deeper.vehicles, deeper.items,
    root.crosses, root.vehicles,
    ...providerData.flatMap(item => [obj(item.data).results, obj(item.data).crosses, item.results, item.crosses])
  ];
  for (const candidate of candidates) { const rows = list(candidate); if (rows.length) return rows; }
  return [];
}
function exportAnalogCsv(records: AnyRecord[], priceIndex: PriceIndex) {
  const columns = [
    ["Üretici", "brand"],
    ["Parça numarası", "article_nr"],
    ["Parça adı", "part_name"],
    ["Parça türü", "category"],
    ["Ad kaynağı", "name_source"],
    ["Tür sınıflandırma kaynağı", "category_source"],
    ["OEM referansı", "matched_oems"],
    ["Katalog ID", "art_id"],
    ["Fiyat (TL)", "price"],
    ["Stok", "stock"],
  ] as const;
  const cell = (value: unknown) => {
    const text = Array.isArray(value) ? value.map(String).join(" | ") : String(value ?? "");
    return '"' + text.replace(/"/g, '""') + '"';
  };
  const rows = [
    columns.map(([label]) => cell(label)).join(";"),
    ...records.map(record => columns.map(([label, key]) => {
      if (key === "category") return cell(inferPartCategory(record));
      if (key === "part_name") return cell(inferredPartName(record));
      if (key === "name_source") return cell(partNameSource(record));
      if (key === "category_source") return cell(partCategorySource(record));
      if (key === "matched_oems") return cell(record.matched_oems ?? record.matched_oem);
      if (key === "price") {
        const entry = priceForRecord(priceIndex, record);
        return cell(entry && entry.price != null ? entry.price.toFixed(2) : "Fiyat için sor");
      }
      if (key === "stock") {
        const entry = priceForRecord(priceIndex, record);
        if (!entry || entry.price == null) return cell("-");
        return cell(entry.stock > 0 ? `Stokta (${entry.stock})` : "Siparişle");
      }
      return cell(record[key]);
    }).join(";")),
  ];
  const blob = new Blob(["\uFEFF" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "parca-atlasi-muadil-sonuclari.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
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
  const [analogPage, setAnalogPage] = useState(1);
  const [analogFilter, setAnalogFilter] = useState("");
  const [analogCategory, setAnalogCategory] = useState("Tümü");
  const [fitmentPayload, setFitmentPayload] = useState<unknown>(null);
  const [fitmentArticle, setFitmentArticle] = useState<AnyRecord | null>(null);
  const [heroSlide, setHeroSlide] = useState(0);
  const [confidenceSlide, setConfidenceSlide] = useState(0);
  const [priceIndex, setPriceIndex] = useState<PriceIndex>(() => new Map());
  const [priceState, setPriceState] = useState<"loading" | "ready" | "error">("loading");
  const [vehicleBrands, setVehicleBrands] = useState<AnyRecord[]>([]);
  const [vehicleBrandsLoading, setVehicleBrandsLoading] = useState(false);
  const [selectedBrandId, setSelectedBrandId] = useState<number | null>(null);
  const [vehicleModels, setVehicleModels] = useState<AnyRecord[]>([]);
  const [vehicleModelsLoading, setVehicleModelsLoading] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<number | null>(null);
  const [vehicleMotors, setVehicleMotors] = useState<AnyRecord[]>([]);
  const [vehicleMotorsLoading, setVehicleMotorsLoading] = useState(false);
  const [selectedMotor, setSelectedMotor] = useState<AnyRecord | null>(null);
  useEffect(() => {
    const heroTimer = window.setInterval(() => setHeroSlide(value => (value + 1) % 2), 5000);
    const confidenceTimer = window.setInterval(() => setConfidenceSlide(value => (value + 1) % 2), 5600);
    return () => { window.clearInterval(heroTimer); window.clearInterval(confidenceTimer); };
}, []);
  useEffect(() => {
    let active = true;
    fetch("/fiyatlar.csv", { cache: "no-store" })
      .then(response => { if (!response.ok) throw new Error(String(response.status)); return response.text(); })
      .then(text => { if (!active) return; setPriceIndex(parsePriceCsv(text)); setPriceState("ready"); })
      .catch(() => { if (!active) return; setPriceIndex(new Map()); setPriceState("error"); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (mode !== "vehicles") return;
    if (vehicleBrands.length > 0 || vehicleBrandsLoading) return;
    let active = true;
    setVehicleBrandsLoading(true);
    api("/api/catalog?op=vehicle-brands")
      .then(data => {
        if (!active) return;
        const brands = list(obj(obj(data).data).brands ?? obj(data).brands);
        setVehicleBrands(brands);
      })
      .catch(() => { if (active) setVehicleBrands([]); })
      .finally(() => { if (active) setVehicleBrandsLoading(false); });
    return () => { active = false; };
  }, [mode, vehicleBrands.length, vehicleBrandsLoading]);
  useEffect(() => {
    if (!selectedBrandId) { setVehicleModels([]); setSelectedModelId(null); return; }
    let active = true;
    setVehicleModelsLoading(true);
    api(`/api/catalog?op=vehicle-models&brand_id=${selectedBrandId}`)
      .then(data => { if (active) setVehicleModels(list(obj(obj(data).data).models ?? obj(data).models)); })
      .catch(() => { if (active) setVehicleModels([]); })
      .finally(() => { if (active) setVehicleModelsLoading(false); });
    return () => { active = false; };
  }, [selectedBrandId]);
  useEffect(() => {
    if (!selectedModelId) { setVehicleMotors([]); setSelectedMotor(null); return; }
    let active = true;
    setVehicleMotorsLoading(true);
    api(`/api/catalog?op=vehicle-motors&model_id=${selectedModelId}`)
      .then(data => { if (active) setVehicleMotors(list(obj(obj(data).data).motors ?? obj(data).motors)); })
      .catch(() => { if (active) setVehicleMotors([]); })
      .finally(() => { if (active) setVehicleMotorsLoading(false); });
    return () => { active = false; };
  }, [selectedModelId]);
  const [fitmentLoadingId, setFitmentLoadingId] = useState<number | null>(null);
  const [articleDetailPayload, setArticleDetailPayload] = useState<unknown>(null);
  const [articleDetailRecord, setArticleDetailRecord] = useState<AnyRecord | null>(null);
  const [articleDetailLoadingId, setArticleDetailLoadingId] = useState<number | null>(null);

  function resetResults() {
    setError(""); setPayload(null); setVehicle(null); setFitmentPayload(null); setFitmentArticle(null); setArticleDetailPayload(null); setArticleDetailRecord(null);
    setSessionId(""); setSessionState(null); setTree(null); setOemResults(null); setBrandVinData(null);
  }
  async function api(url: string, method = "GET") {
    const response = await fetch(url, { method });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error ?? "Sorgu başarısız.");
    return data;
  }
  async function tryFirst17Characters() {
    const candidate = query.trim().toUpperCase().slice(0, 17);
    if (candidate.length !== 17 || loading) return;
    setQuery(candidate);
    resetResults();
    setLoading(true);
    try {
      const data = await api(`/api/vin?vin=${encodeURIComponent(candidate)}`);
      setVehicle(data.vehicle as Vehicle);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Şasi numarası çözümlenemedi.");
    } finally {
      setLoading(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (mode === "analogs" && !brand.trim()) { setError("Muadil araması için marka gerekli. OEM numarası için araç markasını (örn. VW), aftermarket numarası için parça üreticisini (örn. BOSCH) girin."); return; }
    resetResults(); setAnalogPage(1); setAnalogFilter(""); setAnalogCategory("Tümü"); setLoading(true);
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
  async function loadArticleDetail(record: AnyRecord) {
    const artId = Number(record.art_id);
    if (!Number.isInteger(artId) || artId <= 0 || loading || articleDetailLoadingId !== null) return;
    setArticleDetailLoadingId(artId); setError(""); setArticleDetailPayload(null); setArticleDetailRecord(record);
    try {
      const data = await api("/api/catalog?op=article-detail&art_id=" + artId);
      setArticleDetailPayload(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Parça detayları yüklenemedi.");
      setArticleDetailRecord(null);
    } finally { setArticleDetailLoadingId(null); }
  }
  async function loadFitment(record: AnyRecord) {
    const artId = Number(record.art_id);
    if (!Number.isInteger(artId) || artId <= 0 || loading) return;
    setFitmentLoadingId(artId); setError(""); setFitmentPayload(null); setFitmentArticle(record);
    try {
      const data = await api("/api/catalog?op=fitment&art_id=" + artId);
      setFitmentPayload(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Uyumluluk kayıtları yüklenemedi.");
      setFitmentArticle(null);
    } finally { setFitmentLoadingId(null); }
  }
  async function loadAnalogPage(nextPage: number) {
    if (!query.trim() || !brand.trim() || loading) return;
    setLoading(true); setError("");
    try {
      const p = new URLSearchParams({ op: "analogs", article: query.trim(), brand: brand.trim(), page: String(nextPage) });
      const data = await api("/api/catalog?" + p.toString());
      setPayload(data); setAnalogPage(nextPage); setAnalogFilter(""); setAnalogCategory("Tümü");
    } catch (e) { setError(e instanceof Error ? e.message : "Muadil sayfası yüklenemedi."); }
    finally { setLoading(false); }
  }
  async function loadVehicleParts(page = 1) {
    if (!selectedMotor || loading) return;
    const tip = String(selectedMotor.tip ?? "PassengerCar");
    const ktype = Number(selectedMotor.ktype);
    if (!Number.isInteger(ktype) || ktype <= 0) return;
    setLoading(true); setError(""); resetResults();
    try {
      const data = await api(`/api/catalog?op=vehicle-parts&tip=${encodeURIComponent(tip)}&ktype=${ktype}&page=${page}&limit=100`);
      setPayload(data);
    } catch (e) { setError(e instanceof Error ? e.message : "Araç parçaları yüklenemedi."); }
    finally { setLoading(false); }
  }
  async function runSpecificVin(kind: "vag-vin" | "toyota-vin") {
    if (!vehicle) return;
    const make = (vehicle.make ?? "").trim().toLocaleLowerCase("tr-TR");
    const vagMakes = ["volkswagen", "vw", "audi", "škoda", "skoda", "seat", "porsche"];
    const toyotaMakes = ["toyota", "lexus"];
    if (kind === "vag-vin" && !vagMakes.includes(make)) {
      setError("VAG şasi kataloğu yalnızca Volkswagen, Audi, Škoda, SEAT ve Porsche araçları içindir.");
      return;
    }
    if (kind === "toyota-vin" && !toyotaMakes.includes(make)) {
      setError("Toyota / Lexus şasi kataloğu yalnızca Toyota ve Lexus araçları içindir.");
      return;
    }
    setLoading(true); setError(""); setBrandVinData(null);
    try {
      const data = await api("/api/catalog?op=" + kind + "&vin=" + encodeURIComponent(vehicle.vin));
      setBrandVinData(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Marka OEM şasi sorgusu başarısız.");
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

  const mainPlaceholder = mode === "vin" ? "17 karakterli şasi numarası" :
    mode === "fitment" ? "plan.parts art_id" :
    mode === "analogs" ? "OEM veya aftermarket parça numarası" :
    mode === "oem" ? "OEM / üretici parça numarası" : "";
  const records = nestedRows(payload);
  const meta = obj(payload);
  const analogData = obj(obj(meta.data).data);
  const analogTotal = Number(analogData.total ?? analogData.count ?? records.length);
  const analogCurrentPage = Number(analogData.page ?? analogPage);
  const analogPages = Number(analogData.pages ?? Math.max(1, Math.ceil(analogTotal / Number(analogData.per_page ?? 100))));
  const analogRecordKey = (record: AnyRecord, index: number) => {
    const brandKey = normalizePartText(record.brand);
    const articleKey = normalizePartText(record.article_nr);
    const oemValue = record.matched_oem ?? (Array.isArray(record.matched_oems) ? record.matched_oems.join("|") : "");
    const oemKey = normalizePartText(oemValue);
    // Do not collapse unrelated provider rows when identifying fields are absent.
    if (!brandKey && !articleKey && !oemKey) {
      return record.art_id != null ? "art_id::" + String(record.art_id) : "row::" + index;
    }
    return [brandKey, articleKey, oemKey].join("::");
  };
  const uniqueAnalogRecords = records.filter((record, index, all) =>
    all.findIndex((candidate, candidateIndex) => analogRecordKey(candidate, candidateIndex) === analogRecordKey(record, index)) === index
  );
  const duplicateAnalogCount = Math.max(0, records.length - uniqueAnalogRecords.length);
  const analogCategories = ["Tümü", "Fren", "Filtre", "Motor", "Süspansiyon", "Diğer açıklamalı", "Belirsiz"];
  const visibleAnalogRecords = uniqueAnalogRecords.filter(record => {
    const needle = analogFilter.trim().toLocaleLowerCase("tr-TR");
    const matched = Array.isArray(record.matched_oems) ? record.matched_oems : [];
    const textMatch = !needle || [
      record.brand, record.article_nr, inferredPartName(record), record.part_name,
      record.matched_oem, record.sup_id, inferPartCategory(record), ...matched,
    ].some(value => String(value ?? "").toLocaleLowerCase("tr-TR").includes(needle));
    const categoryMatch = analogCategory === "Tümü" || inferPartCategory(record) === analogCategory;
    return textMatch && categoryMatch;
  });
  const providerResults = list(meta.results);
  const total = providerResults.reduce((sum, item) => sum + (typeof item.count === "number" ? item.count : 0), 0);

  return <main className="shell">
    <header className="topbar">
      <a className="brand" href="#" aria-label="Parça Atlası ana sayfa"><span className="brandmark"><span>PA</span><i/></span><span>PARÇA <b>ATLASI</b><small>OTOMOTİV PARÇA ARAŞTIRMA</small></span></a>
      <nav className="topnav" aria-label="Ana menü">
        <a href="#arama-paneli">Parça arama</a><a href="#ozellikler">Katalog kapsamı</a><a href="#kaynak-notu">Veri yaklaşımı</a><a href="/siparis-takibi">Sipariş takibi</a>
      </nav>
      <a className="top-cta" href="#arama-paneli" onClick={()=>setMode("vin")}>Şasi numarasıyla bul <span>↗</span></a>
    </header>
    <section className="maker-rail" aria-label="Örnek araç üreticileri">
      <span className="maker-label">ARAÇ MARKALARI</span>
      <div className="maker-list">
        {[{name:"AUDI",mark:"A"},{name:"BMW",mark:"BMW"},{name:"MERCEDES-BENZ",mark:"✳"},{name:"VOLKSWAGEN",mark:"VW"},{name:"TOYOTA",mark:"T"},{name:"FORD",mark:"F"},{name:"HYUNDAI",mark:"H"},{name:"RENAULT",mark:"◇"},{name:"CITROËN",mark:"C"},{name:"PEUGEOT",mark:"P"},{name:"FIAT",mark:"FIAT"},{name:"HONDA",mark:"H"}].map(({name,mark})=><button className="maker-card" key={name} type="button" aria-label={name+" araç kataloğunda ara"} onClick={()=>{setMode("vehicles");setBrand(name);setModel("");setYear("");setQuery("");resetResults();document.getElementById("arama-paneli")?.scrollIntoView({behavior:"smooth"});}}><span className="maker-symbol">{mark}</span><span className="maker-name">{name}</span><span className="maker-arrow">↗</span></button>)}
      </div>
    </section>
    <section className="hero">
      <div className="hero-copy">
        <div className="eyebrow"><span/> OTOMOTİV PARÇA KEŞİF PLATFORMU</div>
        <h1>Şasi numaranızı yazın,<br/><em>aracınızı tanıyalım.</em></h1>
        <p className="sub">Ruhsattaki 17 haneli şasi numarasından aracınızın marka, model, kasa ve mevcut katalog verilerindeki donanım bilgilerini çözümleyin. Model yılı, motor ve kuşak karışıklığını azaltarak doğru parçaya ulaşın.</p>
        <div className="hero-actions"><a className="hero-primary" href="#arama-paneli" onClick={()=>setMode("vin")}>Şasi ile parça bul <span>→</span></a><a className="hero-secondary" href="#ozellikler">Nasıl çalışır?</a></div>
        <div className="hero-proof"><span>●</span> Kaynak bilgisi görünür <i/> <span>●</span> Uyumluluk ayrı doğrulanır</div>
      </div>
      <div className="hero-art hero-carousel">
        <div className={`hero-slide ${heroSlide===0?"is-active":""}`} aria-hidden={heroSlide!==0}>
          <div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/>
          <div className="art-core"><svg viewBox="0 0 360 360" role="presentation"><circle cx="180" cy="180" r="145" className="disc-ring"/><circle cx="180" cy="180" r="119" className="disc-inner"/><circle cx="180" cy="180" r="78" className="disc-hub"/>{Array.from({length:8},(_,i)=><rect key={i} x="172" y="47" width="16" height="42" rx="7" transform={`rotate(${i*45} 180 180)`} className="disc-slot"/>)}<circle cx="180" cy="180" r="31" className="disc-center"/>{Array.from({length:5},(_,i)=><circle key={i} cx={180+Math.cos(i*Math.PI*2/5)*48} cy={180+Math.sin(i*Math.PI*2/5)*48} r="5" className="disc-bolt"/>)}</svg></div>
          <div className="art-label label-top"><b>OE</b><span>ORİJİNAL REFERANS</span></div><div className="art-label label-bottom"><b>↗</b><span>MUADİL KATALOĞU</span></div><div className="art-coordinate">PA / 01 — PART IDENTIFICATION</div>
        </div>
        <div className={`hero-slide hero-slide-alt ${heroSlide===1?"is-active":""}`} aria-hidden={heroSlide!==1}>
          <div className="slide-orbit"><svg viewBox="0 0 360 300" role="presentation"><path d="M180 40v48M180 212v48M70 150h48M242 150h48M102 72l34 34M224 194l34 34M258 72l-34 34M136 194l-34 34" className="slide-lines"/><circle cx="180" cy="150" r="94" className="slide-ring"/><circle cx="180" cy="150" r="62" className="slide-ring-inner"/><path d="M145 151l24 24 49-55" className="slide-check"/></svg></div>
          <div className="slide-caption"><b>ŞASİDEN DOĞRU ARACA</b><span>17 haneli kimlik · Araç bilgisi · Parça araştırması</span></div><div className="art-coordinate">PA / 02 — VEHICLE IDENTIFICATION</div>
        </div>
        <div className="hero-slider-dots" aria-label="Ana görsel slaytları"><button type="button" className={heroSlide===0?"active":""} aria-label="Birinci görsel" onClick={()=>setHeroSlide(0)}/><button type="button" className={heroSlide===1?"active":""} aria-label="İkinci görsel" onClick={()=>setHeroSlide(1)}/></div>
      </div>
      <div className="hero-index"><b>01</b><span>PARÇA ATLASI</span><i/></div>
    </section>
    <section className="oem-confidence" aria-labelledby="oem-confidence-title">
      <div className="confidence-copy">
        <span className="confidence-kicker"><i/> PARÇA EŞLEŞTİRMEDE GÜVEN</span>
        <h2 id="oem-confidence-title">Orijinal kodla <em>birebir eşleşmeyi</em> bulun.</h2>
        <p>Aradığınız parçayı OEM numarasıyla karşılaştırın, eşleşen orijinal referansları ve muadil katalog kayıtlarını inceleyin. Aracınıza uygunluğu ise şasi, motor ve üretim kriterleriyle ayrıca doğrulayın.</p>
        <div className="confidence-actions">
          <a className="confidence-primary" href="#arama-paneli" onClick={()=>setMode("vin")}>Şasi ile parça bul <span>→</span></a>
          <a className="confidence-link" href="#neden-uyar">Neden Uyan? <span>↗</span></a>
        </div>
        <div className="confidence-note"><b>Önemli:</b> OEM referansı eşleşmesi tek başına araç uyumluluğu garantisi değildir.</div>
      </div>
      <div className="confidence-visual confidence-carousel">
        <div className={`confidence-slide ${confidenceSlide===0?"is-active":""}`} aria-hidden={confidenceSlide!==0}>
          <div className="confidence-grid"/><svg viewBox="0 0 480 330" role="presentation"><path className="connector" d="M240 164 L116 78 M240 164 L365 78 M240 164 L116 255 M240 164 L365 255"/><circle className="connector-dot" cx="116" cy="78" r="7"/><circle className="connector-dot" cx="365" cy="78" r="7"/><circle className="connector-dot" cx="116" cy="255" r="7"/><circle className="connector-dot" cx="365" cy="255" r="7"/><rect className="node" x="47" y="40" width="138" height="76" rx="13"/><rect className="node" x="296" y="40" width="138" height="76" rx="13"/><rect className="node" x="47" y="217" width="138" height="76" rx="13"/><rect className="node" x="296" y="217" width="138" height="76" rx="13"/><rect className="core" x="171" y="113" width="138" height="102" rx="18"/><circle className="core-ring" cx="240" cy="151" r="20"/><path className="core-check" d="M230 151l7 7 14-16"/><text className="svg-title" x="116" y="83" textAnchor="middle">OEM KODU</text><text className="svg-sub" x="116" y="99" textAnchor="middle">ORİJİNAL REFERANS</text><text className="svg-title" x="365" y="83" textAnchor="middle">MUADİL</text><text className="svg-sub" x="365" y="99" textAnchor="middle">KATALOG KAYDI</text><text className="svg-title" x="116" y="260" textAnchor="middle">ARAÇ</text><text className="svg-sub" x="116" y="276" textAnchor="middle">ŞASİ / MOTOR</text><text className="svg-title" x="365" y="260" textAnchor="middle">KONTROL</text><text className="svg-sub" x="365" y="276" textAnchor="middle">UYUMLULUK</text><text className="svg-core" x="240" y="190" textAnchor="middle">EŞLEŞME</text></svg><span className="confidence-stamp">PARÇA ATLASI · OE MATCH</span>
        </div>
        <div className={`confidence-slide confidence-slide-alt ${confidenceSlide===1?"is-active":""}`} aria-hidden={confidenceSlide!==1}>
          <div className="confidence-grid"/><svg viewBox="0 0 480 330" role="presentation"><circle cx="240" cy="155" r="105" className="fitment-ring"/><circle cx="240" cy="155" r="76" className="fitment-ring-inner"/><path d="M202 156l26 27 54-62" className="fitment-check"/><path d="M240 25v35M240 250v35M110 155h35M335 155h35" className="fitment-tick"/><rect x="42" y="35" width="112" height="48" rx="10" className="fitment-tag"/><rect x="326" y="35" width="112" height="48" rx="10" className="fitment-tag"/><rect x="42" y="230" width="112" height="48" rx="10" className="fitment-tag"/><rect x="326" y="230" width="112" height="48" rx="10" className="fitment-tag"/><text x="98" y="64" textAnchor="middle" className="fitment-text">ŞASİ</text><text x="382" y="64" textAnchor="middle" className="fitment-text">MOTOR</text><text x="98" y="259" textAnchor="middle" className="fitment-text">OEM</text><text x="382" y="259" textAnchor="middle" className="fitment-text">MUADİL</text></svg><span className="confidence-stamp">PARÇA ATLASI · FITMENT CHECK</span>
        </div>
        <div className="confidence-slider-dots" aria-label="Eşleştirme görsel slaytları"><button type="button" className={confidenceSlide===0?"active":""} aria-label="Birinci görsel" onClick={()=>setConfidenceSlide(0)}/><button type="button" className={confidenceSlide===1?"active":""} aria-label="İkinci görsel" onClick={()=>setConfidenceSlide(1)}/></div>
      </div>
    </section>
    <section className="panel" id="arama-paneli">
      <div className="panel-heading"><div><span className="panel-kicker">ARACINIZI TANIYALIM</span><h2>Aracınızı seçin, parçanızı araştırın</h2><p>Marka ve model kataloğundan ilerleyin ya da şasi numaranızla araç bilgilerini çözümleyin.</p></div><span className="panel-mark">01 / ARAMA</span></div>
      <div className="tabs">
        {(Object.keys(labels) as Mode[]).map(key => <button type="button" key={key} className={`tab ${mode === key ? "active" : ""}`} onClick={() => {setMode(key);setBrand("");setModel("");setYear("");setSelectedBrandId(null);setSelectedModelId(null);setSelectedMotor(null);setVehicleModels([]);setVehicleMotors([]);resetResults();}}>{labels[key]}</button>)}
      </div>
      <form onSubmit={submit}>
        {mode === "vehicles" && vehicleBrands.length > 0 && <div className="searchrow extra vehicle-cascade">
          <select value={selectedBrandId ?? ""} onChange={e => { const v = e.target.value; setSelectedBrandId(v ? Number(v) : null); setSelectedModelId(null); setSelectedMotor(null); resetResults(); }} aria-label="Araç markası">
            <option value="">Marka seçin</option>
            {vehicleBrands.map((b, i) => <option key={String(b.id ?? i)} value={String(b.id)}>{String(b.ad ?? "")}</option>)}
          </select>
          <select value={selectedModelId ?? ""} onChange={e => { const v = e.target.value; setSelectedModelId(v ? Number(v) : null); setSelectedMotor(null); resetResults(); }} disabled={!selectedBrandId || vehicleModelsLoading} aria-label="Araç modeli">
            <option value="">{vehicleModelsLoading ? "Modeller yükleniyor..." : "Model seçin"}</option>
            {vehicleModels.map((m, i) => <option key={String(m.id ?? i)} value={String(m.id)}>{String(m.tam_ad ?? m.ad ?? "")}</option>)}
          </select>
          <select value={selectedMotor ? String(selectedMotor.ktype) : ""} onChange={e => { const v = e.target.value; const motor = vehicleMotors.find(m => String(m.ktype) === v) ?? null; setSelectedMotor(motor); resetResults(); }} disabled={!selectedModelId || vehicleMotorsLoading} aria-label="Motor / tip">
            <option value="">{vehicleMotorsLoading ? "Motorlar yükleniyor..." : "Motor / tip seçin"}</option>
            {vehicleMotors.map((m, i) => <option key={String(m.ktype ?? i)} value={String(m.ktype)}>{[m.ad, m.motor_kodu, m.hacim_cc ? m.hacim_cc + " cc" : "", m.guc_hp ? m.guc_hp + " HP" : "", m.yakit].filter(Boolean).join(" · ")}</option>)}
          </select>
          <button type="button" className="secondary" disabled={!selectedMotor || loading} onClick={() => void loadVehicleParts(1)}>{loading ? "Yükleniyor..." : "Par��aları getir"}</button>
        </div>}
        {mode === "vehicles" && vehicleBrands.length === 0 && !vehicleBrandsLoading && <div className="searchrow extra"><input value={brand} onChange={e=>setBrand(e.target.value)} placeholder="Marka (örn. VW, BMW, TOYOTA)"/><input value={model} onChange={e=>setModel(e.target.value)} placeholder="Model (örn. Golf, Corolla)"/><input value={year} onChange={e=>setYear(e.target.value)} placeholder="Yıl" inputMode="numeric"/></div>}
        {mode === "vehicles" && vehicleBrandsLoading && <p className="hint">Araç markaları yükleniyor…</p>}
        {mode === "analogs" && <div className="searchrow extra"><input value={brand} onChange={e=>setBrand(e.target.value)} placeholder="Araç markası veya parça üreticisi (örn. HYUNDAI, BOSCH)"/></div>}
        {mode !== "brands" && <div className="searchrow">
          <input value={query} onChange={e=>setQuery(e.target.value.toUpperCase())} placeholder={mainPlaceholder} maxLength={mode === "vin" ? 19 : 64} aria-label="Arama değeri"/>
          <button className="primary" disabled={loading || (mode !== "vehicles" && !query.trim()) || (mode === "vehicles" && !brand.trim() && !model.trim() && !year.trim()) || (mode === "analogs" && !brand.trim())}>{loading ? "Sorgulanıyor..." : "Sorgula"}</button>
        </div>}
        {mode === "brands" && <button className="primary" disabled={loading} type="submit">{loading ? "Yükleniyor..." : "708+ marka kataloğunu getir"}</button>}
        {mode === "vin" && query.trim().length === 19 && <div className="notice vin-preview">
          <strong>19 karakter girdiniz.</strong>
          <p>Standart şasi numarası 17 karakterdir. İlk 17 karakteri deneyebilirsiniz; ancak bunun doğru şasi numarası olduğunu garanti etmez. Araç üzerindeki damgayla karşılaştırın.</p>
          <div className="vin-preview-values">
            <span><small>İlk 17 karakter · {query.trim().slice(0, 17).length}/17</small><b>{query.trim().toUpperCase().slice(0, 17)}</b></span>
            <span><small>Sondaki 2 karakter</small><b>{query.trim().toUpperCase().slice(17)}</b></span>
          </div>
          <button className="secondary" type="button" disabled={loading} onClick={() => void tryFirst17Characters()}>
            {loading ? "Kontrol ediliyor..." : "İlk 17 karakterle dene"}
          </button>
        </div>}
        <p className="hint">
          {mode === "vin" ? "Şasi numarası çözümleme şu anda NHTSA vPIC kullanır. Pazar kapsamı üreticiye göre değişebilir." :
           mode === "oem" ? "OEM araması bağlı katalog sağlayıcısında gerçek kayıt arar." :
           mode === "analogs" ? "OEM numarası için araç markası; aftermarket numarası için parça üreticisi girin. Başarılı istek 2 token." :
           mode === "vehicles" ? "708+ üretici kataloğunda marka, model ve üretim yılıyla K-Type araç kaydı arayın. Başarılı istek 1 token." :
           mode === "fitment" ? "Arama sonucundaki art_id ile parçanın katalogdaki araç uygulamalarını sorgulayın. Başarılı istek 2 token." :
           "Marka listesi sağlayıcıdan canlı alınır. Başarılı istek 1 token."}
        </p>
      </form>
    </section>
    {error && <section className="result"><div className="error">{error}</div></section>}
    {vehicle && <section className="result">
      <h2>{[vehicle.modelYear, vehicle.make, vehicle.model].filter(Boolean).join(" ") || (vehicle.make ? "Üretici kodu tanındı" : "Araç bilgisi çözümlendi")}</h2>
      <div className="grid">{vehicleFields.map(([label,key])=><div className="field" key={key}><small>{label}</small><strong>{String(vehicle[key] || "Veri yok")}</strong></div>)}</div>
      {vehicle.warnings?.map((warning,i)=><div className="notice" key={i}>{warning}</div>)}
      <p className="hint">Kaynak: {vehicle.source}. Bu şasi numarası çözümü tek başına parça uyumluluğu kanıtı değildir.</p>
      {vehicle.make && vehicle.model ? <>
        <div className="actionrow">
          <button className="secondary" type="button" disabled={loading} onClick={()=>runOem("start")}>OEM şasi numarası parça ağacını aç · 200 token</button>
          {["volkswagen", "vw", "audi", "škoda", "skoda", "seat", "porsche"].includes((vehicle.make ?? "").trim().toLocaleLowerCase("tr-TR")) && <button className="secondary" type="button" disabled={loading} onClick={()=>runSpecificVin("vag-vin")}>VAG şasi numarası kataloğu · 50 token</button>}
          {["toyota", "lexus"].includes((vehicle.make ?? "").trim().toLocaleLowerCase("tr-TR")) && <button className="secondary" type="button" disabled={loading} onClick={()=>runSpecificVin("toyota-vin")}>Toyota / Lexus şasi numarası kataloğu · 50 token</button>}
        </div>
        <div className="hint">OEM şasi numarası kataloğu beta özelliğidir; ilk başarılı oturum 200 token, düğüm yükleme 20 token / düğüm olabilir. Başlatma işlemi manuel yapılır.</div>
      </> : <div className="notice">
        Yalnızca üretici kodu tanındı. Model ve motor doğrulanmadan ücretli OEM sorguları açılmadı; böylece eksik araç bilgisiyle token harcanmaz.
        {vehicle.make && <div className="actionrow">
          <button className="secondary" type="button" onClick={() => {
            setMode("vehicles");
            setBrand(vehicle.make ?? "");
            setModel("");
            setYear("");
            setQuery("");
            resetResults();
            document.getElementById("arama-paneli")?.scrollIntoView({ behavior: "smooth" });
          }}>
            {vehicle.make} araç kataloğunda model seç
          </button>
        </div>}
      </div>}
    </section>}
    {payload !== null && <section className="result">
      <h2>{mode === "oem" ? "OEM katalog sonuçları" : mode === "analogs" ? "Muadil / eşdeğer parçalar" : mode === "vehicles" ? "Araç K-Type sonuçları" : mode === "fitment" ? "Araç uyumluluk kayıtları" : "Üretici markaları"}</h2>
      <p className="hint">Sağlayıcı: {String(meta.provider ?? "plan.parts")} · {String(meta.estimatedCost ?? "Token maliyeti sağlayıcıya bağlı")}</p>
      {mode === "oem" && <p className="hint">{total || total === 0 ? total : "—"} katalog kaydı bildirildi.</p>}
      <p className="hint">{priceState === "ready"
        ? `Fiyat ve stok bilgisi fiyatlar.csv listesinden eşleştirilir (${priceIndex.size} kayıt). Listede olmayan parçalarda "Fiyat için sor" yazar.`
        : priceState === "error"
          ? "Fiyat listesi yüklenemedi; tüm parçalarda \"Fiyat için sor\" gösteriliyor."
          : "Fiyat listesi yükleniyor…"}</p>
      {mode === "analogs" && <div className="analog-toolbar">
        <div><strong>{Number.isFinite(analogTotal) ? analogTotal.toLocaleString("tr-TR") : "—"} eşleşme</strong><span> · Sayfa {analogCurrentPage} / {analogPages} · {String(analogData.per_page ?? records.length)} kayıt/sayfa</span></div>
        <button type="button" className="secondary" disabled={visibleAnalogRecords.length === 0} onClick={() => exportAnalogCsv(visibleAnalogRecords, priceIndex)}>Görünen kayıtları CSV indir</button>
        <input aria-label="Bu sayfada filtrele" value={analogFilter} onChange={e=>setAnalogFilter(e.target.value)} placeholder="Marka, numara, OEM veya referans ara"/>
        <div className="analog-filter-row">
          <label htmlFor="analog-category">Parça türü</label>
          <select id="analog-category" value={analogCategory} onChange={e=>setAnalogCategory(e.target.value)}>
            {analogCategories.map(category=><option key={category} value={category}>{category}</option>)}
          </select>
          <span className="hint-inline">{duplicateAnalogCount ? `${duplicateAnalogCount} yinelenen kayıt gizlendi · ` : ""}{visibleAnalogRecords.length} kayıt gösteriliyor</span>
        </div>
      </div>}
      {(mode === "analogs" ? visibleAnalogRecords.length > 0 : records.length > 0) ? <div className="grid">
        {(mode === "analogs" ? visibleAnalogRecords : records).map((record,index)=>{
          const articleUrl = typeof record.article_url === "string" ? (record.article_url.startsWith("https://") ? record.article_url : record.article_url.startsWith("/") ? "https://cdn.plan.parts" + record.article_url : "") : "";
          const imageUrl = typeof record.img_url === "string" && record.img_url.startsWith("https://") ? record.img_url : "";
          const partCategory = inferPartCategory(record);
          const matched = Array.isArray(record.matched_oems) ? record.matched_oems.map(String) : record.matched_oem != null ? [String(record.matched_oem)] : [];
          const priceView = describePrice(priceForRecord(priceIndex, record));
          const hasPartNumber = [record.article_nr, ...matched].some(value => Boolean(normalizePartText(value)));
          return <article className="field analog-card" key={String(record.art_id ?? (String(record.brand ?? "brand") + "-" + String(record.article_nr ?? index) + "-" + index))}>
            <div className="analog-card-top"><small>{String(record.brand ?? "Üretici")}</small><span className="match-tag">{partCategory === "Belirsiz" ? "Türü belirsiz" : partCategory}</span></div>
            <strong className="analog-number">{String(record.article_nr ?? "Parça numarası yok")}</strong>
            <div className="analog-name">{inferredPartName(record)}</div>
            {hasPartNumber && <div className={`price-block ${priceView.stockClass}`}>
              <strong className="price-amount">{priceView.priceText}</strong>
              <span className={`stock-badge ${priceView.stockClass}`}>{priceView.stockText}</span>
            </div>}
            <div className="provenance-row">
              <span className={partNameSource(record) === "Sağlayıcı katalog adı" ? "provenance provider" : "provenance inferred"}>{partNameSource(record)}</span>
              <span className="provenance">{partCategorySource(record)}</span>
            </div>
            {matched.length > 0 && <div className="analog-meta"><span>Referans OEM</span><b>{matched.join(", ")}</b></div>}
            {record.sup_id != null && <div className="analog-meta"><span>Sağlayıcı ID</span><b>{String(record.sup_id)}</b></div>}
            {Number(record.art_id) > 0 && <button type="button" className="secondary fitment-action" disabled={articleDetailLoadingId === Number(record.art_id)} onClick={()=>void loadArticleDetail(record)}>{articleDetailLoadingId === Number(record.art_id) ? "Detaylar yükleniyor..." : "Ürün detayları ve teknik özellikler · 2 token"}</button>}
            {articleUrl && <a href={articleUrl} target="_blank" rel="noreferrer">Katalog kaydını aç ↗</a>}
            {imageUrl && <a href={imageUrl} target="_blank" rel="noreferrer">Parça görselini aç ↗</a>}
            {Number(record.art_id) > 0 && <button type="button" className="secondary fitment-action" disabled={fitmentLoadingId === Number(record.art_id)} onClick={()=>void loadFitment(record)}>{fitmentLoadingId === Number(record.art_id) ? "Uyumluluk yükleniyor..." : "Uyumlu araçları göster · 2 token"}</button>}
            {(!record.part_name || (String(record.part_name).toLowerCase().includes("dot 4") && String(record.article_nr).toUpperCase().includes("DP"))) && <div className="notice compact">Ürün tipi / referans doğrulanmalı.</div>}
          </article>;
        })}
      </div> : mode === "analogs" ? <div className="empty-state">{records.length ? "Bu sayfada filtreyle eşleşen kayıt yok." : "Sağlayıcı kayıt döndürmedi."}</div> : <pre className="json">{pretty(payload)}</pre>}
      {mode === "vehicles" && analogPages > 1 && <div className="pagination">
        <button type="button" className="secondary" disabled={loading || analogCurrentPage <= 1} onClick={()=>loadVehicleParts(analogCurrentPage-1)}>← Önceki</button>
        <span>Sayfa <b>{analogCurrentPage}</b> / {analogPages}</span>
        <button type="button" className="secondary" disabled={loading || analogCurrentPage >= analogPages} onClick={()=>loadVehicleParts(analogCurrentPage+1)}>Sonraki →</button>
      </div>}
      {mode === "analogs" && analogPages > 1 && <div className="pagination">
        <button type="button" className="secondary" disabled={loading || analogCurrentPage <= 1} onClick={()=>loadAnalogPage(analogCurrentPage-1)}>← Önceki</button>
        <span>Sayfa <b>{analogCurrentPage}</b> / {analogPages}</span>
        <button type="button" className="secondary" disabled={loading || analogCurrentPage >= analogPages} onClick={()=>loadAnalogPage(analogCurrentPage+1)}>Sonraki →</button>
      </div>}
      <p className="hint">Katalog eşleşmesi, şasi numarasına özel uyumluluk anlamına gelmez. Kesin uygunluk için araç/şasi ve üretim kriterleri ayrıca doğrulanmalıdır.</p>
    </section>}
    {articleDetailPayload !== null && <section className="result fitment-result">
      {(() => { const detail = obj(obj(obj(articleDetailPayload).data).data); const attrs = list(detail.attributes); const oems = Array.isArray(detail.oem_numbers) ? detail.oem_numbers.map(String) : []; const rawImage = typeof detail.img_url === "string" ? detail.img_url : ""; const image = rawImage.startsWith("https://") ? rawImage : rawImage.startsWith("/") ? "https://cdn.plan.parts" + rawImage : ""; return <>
        <h2>Ürün detayları · {String(detail.brand ?? articleDetailRecord?.brand ?? "")} {String(detail.article_nr ?? articleDetailRecord?.article_nr ?? "")}</h2>
        <p className="hint">Sağlayıcı: plan.parts · 2 token · Katalog detay kaydı</p>
        {image && <img className="article-detail-image" src={image} alt="Katalog parça görseli" loading="lazy"/>}
        <h3>{String(detail.part_name ?? "Ürün adı katalogda belirtilmemiş")}</h3>
        {detail.description != null && <p>{String(detail.description)}</p>}
        {oems.length > 0 && <div className="analog-meta"><span>OEM numaraları</span><b>{oems.join(", ")}</b></div>}
        {attrs.length > 0 ? <div className="grid">{attrs.map((attr,index)=><div className="field" key={String(attr.id ?? attr.name ?? index)}><span>{String(attr.name ?? attr.key ?? "Özellik")}</span><strong>{String(attr.value ?? attr.text ?? "—")}</strong></div>)}</div> : <p className="hint">Bu kayıt için ayrı teknik özellik bilgisi bulunmuyor.</p>}
      </>; })()}
    </section>}
    {fitmentPayload !== null && <section className="result fitment-result">
      <h2>Parça uyumluluğu · {String(fitmentArticle?.brand ?? "")} {String(fitmentArticle?.article_nr ?? "")}</h2>
      <p className="hint">Sağlayıcı: plan.parts · 2 token · Katalog araç uygulamaları</p>
      {(() => { const rows = nestedRows(fitmentPayload); return rows.length ? <div className="grid">{rows.map((row,index)=><article className="field" key={String(row.ktype ?? index)}>
        <div className="analog-card-top"><small>{String(row.brand ?? "Araç")}</small>{Boolean(row.fitting_position) && <span className="match-tag">{String(row.fitting_position)}</span>}</div>
        <strong>{[row.model_series,row.modification].filter(Boolean).join(" · ") || "Araç kaydı"}</strong>
        <div className="analog-meta"><span>Üretim aralığı</span><b>{[row.year_from,row.year_to].filter(Boolean).join(" – ") || "Belirtilmemiş"}</b></div>
        <div className="analog-meta"><span>Motor gücü</span><b>{row.power_kw != null ? String(row.power_kw) + " kW" : "—"} {row.power_ps != null ? "/ " + String(row.power_ps) + " PS" : ""}</b></div>
        <div className="analog-meta"><span>K-Type</span><b>{String(row.ktype ?? "—")}</b></div>
        {Array.isArray(row.vehicle_criteria) && row.vehicle_criteria.length > 0 && <div className="analog-meta"><span>Uyumluluk kriterleri</span><b>{row.vehicle_criteria.map(item=>{const c=obj(item);return String(c.criteria_name ?? "Kriter") + ": " + String(c.value ?? "—");}).join(" · ")}</b></div>}
      </article>)}</div> : <div className="empty-state">Bu parça için uyumluluk aracı bulunamadı veya sağlayıcı kayıt döndürmedi.</div>; })()}
      <p className="hint">Bu liste katalog uygulamasıdır; aracın şasi numarası, motor kodu, fren sistemi ve üretim donanımıyla son kontrol yapılmalıdır.</p>
    </section>}
    {brandVinData !== null && <section className="result"><h2>Markaya özel OEM şasi numarası yanıtı</h2><pre className="json">{pretty(brandVinData)}</pre><p className="hint">Yalnızca ilgili OEM kataloğunda tanımlı marka ve araçlarda veri döner.</p></section>}
    {sessionId && <section className="result">
      <h2>Şasi numarası OEM kataloğu · Oturum {sessionId}</h2>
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
      <p className="hint">OEM şasi numarası katalog API&apos;si beta durumundadır. Ağaçta yaprak düğümler yüklenince şema, pozisyon ve OEM numaralararı sonuçlarda görünür.</p>
    </section>}
    <section className="category-hub" aria-label="Parça araştırma bölümleri">
      <button type="button" onClick={()=>{setMode("analogs");document.getElementById("arama-paneli")?.scrollIntoView({behavior:"smooth"});}}><span className="hub-icon">▦</span><span><b>Muadil Parçalar</b><small>OEM referansından eşdeğer numaralara</small></span><i>↗</i></button>
      <button type="button" onClick={()=>{setMode("oem");document.getElementById("arama-paneli")?.scrollIntoView({behavior:"smooth"});}}><span className="hub-icon">⌕</span><span><b>OEM Parça Numaraları</b><small>Orijinal parça numarası araştırması</small></span><i>↗</i></button>
      <button type="button" onClick={()=>{setMode("fitment");document.getElementById("arama-paneli")?.scrollIntoView({behavior:"smooth"});}}><span className="hub-icon">◎</span><span><b>Araç Uyumluluğu</b><small>Katalogdaki araç uygulamalarını inceleyin</small></span><i>↗</i></button>
      <button type="button" onClick={()=>{setMode("brands");document.getElementById("arama-paneli")?.scrollIntoView({behavior:"smooth"});}}><span className="hub-icon">⌘</span><span><b>Marka Kataloğu</b><small>Üretici listesine göz atın</small></span><i>↗</i></button>
    </section>
    <section className="features" id="ozellikler">
      <article className="feature" id="neden-uyar"><b>Neden Uyan?</b><p>OEM referansı, katalog kaydı ve araç uygulaması ayrı ayrı incelenir. Sağlayıcı verisi bulunmayan uyumluluk bilgisi kesin sonuç olarak sunulmaz.</p></article>
      <article className="feature"><b>708+ marka</b><p>Aftermarket kataloğunda üretici, model ve K-Type araç araması.</p></article>
      <article className="feature"><b>OEM ve muadil</b><p>OEM referanslarından eşdeğer satış sonrası parça numaralarına geçiş.</p></article>
      <article className="feature"><b>Uyumluluk ve şemalar</b><p>Parça araç uygulamaları, ayrıca VAG ve Toyota/Lexus OEM şasi numarası katalogları.</p></article>
    </section>
    <footer id="kaynak-notu">Parça Atlası · Kaynak ve uyumluluk uyarılarıyla gerçek katalog verisi.</footer>
  </main>;
}
