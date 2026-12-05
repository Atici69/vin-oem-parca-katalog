ror ?? "Sorgu başarısız.");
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
          div className="confidence-grid"/><svg viewBox="0 0 480 330" role="presentation"><path className="connector" d="M240 164 L116 78 M240 164 L365 78 M240 164 L116 255 M240 164 L365 255"/><circle className="connector-dot" cx="116" cy="78" r="7"/><circle className="connector-dot" cx="365" cy="78" r="7"/><circle className="connector-dot" cx="116" cy="255" r="7"/><circle className="connector-dot" cx="365" cy="255" r="7"/><rect className="node" x="47" y="40" width="138" height="76" rx="13"/><rect className="node" x="296" y="40" width="138" height="76" rx="13"/><rect className="node" x="47" y="217" width="138" height="76" rx="13"/><rect className="node" x="296" y="217" width="138" height="76" rx="13"/><rect className="core" x="171" y="113" width="138" height="102" rx="18"/><circle className="core-ring" cx="240" cy="151" r="20"/><path className="core-check" d="M230 151l7 7 14-16"/><text className="svg-title" x="116" y="83" textAnchor="middle">OEM KODU</text><text className="svg-sub" x="116" y="99" textAnchor="middle">ORİJİNAL REFERANS</text><text className="svg-title" x="365" y="83" textAnchor="middle">MUADİL</text><text className="svg-sub" x="365" y="99" textAnchor="middle">KATALOG KAYDI</text><text className="svg-title" x="116" y="260" textAnchor="middle">ARAÇ</text><text className="svg-sub" x="116" y="276" textAnchor="middle">ŞASİ / MOTOR</text><text className="svg-title" x="365" y="260" textAnchor="middle">KONTROL</text><text className="svg-sub" x="365" y="276" textAnchor="middle">UYUMLULUK</text><text className="svg-core" x="240" y="190" textAnchor="middle">EŞLEŞME</text></svg><span className="confidence-stamp">PARÇA ATLASI · OE MATCH</span>
        </div>
        <div className={`confidence-slide confidence-slide-alt ${confidenceSlide===1?"is-active":""}`} aria-hidden={confidenceSlide!==1}>
          <div className="confidence-grid"/><svg viewBox="0 0 480 330" role="presentation"><circle cx="240" cy="155" r="105" className="fitment-ring"/><circle cx="240" cy="155" r="76" className="fitment-ring-inner"/><path d="M202 156l26 27 54-62" className="fitment-check"/><path d="M240 25v35M240 250v35M110 155h35M335 155h35" className="fitment-tick"/><rect x="42" y="35" width="112" height="48" rx="10" className="fitment-tag"/><rect x="326" y="35" width="112" height="48" rx="10" className="fitment-tag"/><rect x="42" y="230" width="112" height="48" rx="10" className="fitment-tag"/><rect x="326" y="230" width="112" height="48" rx="10" className="fitment-tag"/><text x="98" y="64" textAnchor="middle" className="fitment-text">ŞASİ</text><text x="382" y="64" textAnchor="middle" className="fitment-text">MOTOR</text><text x="98" y="259" textAnchor="middle" className="fitment-text">OEM</text><text x="382" y="259" textAnchor="middle" className="fitment-text">MUADİL</text></svg><span className="confidence-stamp">PARÇA ATLASI · FITMENT CHECK</span>
        </div>
        <div className="confidence-slider-dots" aria-label="Eşleştirme görsel slaytları"><buttontype="button" className={confidenceSlide===0?"active":""} aria-label="Birinci görsel" onClick={()=>setConfidenceSlide(0)}/><button type="button" className={confidenceSlide===1?"active":""} aria-label="İkinci görsel" onClick={()=>setConfidenceSlide(1)}/></div>
      </div>
      <div className="confidence-index"><b>02</b><span>OE MATCH</span><i/></div>
    </section>
    <section className="search-panel" id="arama-paneli">
      <div className="section-head"><span className="section-no">03</span><h2>Parça arama ve uyumluluk</h2><p>Şasi, OEM numarası, muadil parça ve araç kataloğu modlarıyla tek yerden arama yapın. Sonuçlarda katalog ID, fiyat ve stok bilgisi birlikte gösterilir.</p></div>
      <div className="mode-tabs" role="tablist">
        {Object.entries(labels).map(([key,label])=><button key={key} className={mode===key?"active":""} role="tab" aria-selected={mode===key} onClick={()=>{setMode(key as Mode);resetResults();}}>{label}</button>)}
      </div>
      <form className="search-box" onSubmit={submit}>
        <div className="field-group">
          <label htmlFor="search-query">Arama terimi</label>
          <input id="search-query" value={query} onChange={e=>setQuery(e.target.value)} placeholder={mainPlaceholder} autoCapitalize="characters" spellCheck={false} />
        </div>
        {mode === "analogs" && <div className="field-group"><label htmlFor="brand">Araç / parça markası</label><input id="brand" value={brand} onChange={e=>setBrand(e.target.value)} placeholder="VW, BOSCH, MANN..."/></div>}
        {mode === "vehicles" && <>
          <div className="field-group"><label htmlFor="brand">Marka</label><input id="brand" value={brand} onChange={e=>setBrand(e.target.value)} placeholder="Volkswagen, Toyota..."/></div>
          <div className="field-group"><label htmlFor="model">Model</label><input id="model" value={model} onChange={e=>setModel(e.target.value)} placeholder="Golf, Corolla..."/></div>
          <div className="field-group"><label htmlFor="year">Yıl</label><input id="year" value={year} onChange={e=>setYear(e.target.value)} placeholder="2012"/></div>
        </>}
        <button className="search-submit" disabled={loading}>{loading?"Sorgulanıyor...":"Ara"}</button>
      </form>
      {error && <div className="error-box">{error}</div>}
      {vehicle && <section className="vehicle-card" aria-label="Çözümlenen araç"><h3>Çözümlenen araç</h3><div className="vehicle-grid">{vehicleFields.map(([label,key])=>vehicle[key]&&<div key={key}><span>{label}</span><strong>{vehicle[key]}</strong></div>)}</div><div className="vehicle-actions"><button onClick={()=>runSpecificVin("vag-vin")} disabled={loading || !["volkswagen","vw","audi","škoda","skoda","seat","porsche"].includes((vehicle.make ?? "").trim().toLocaleLowerCase("tr-TR"))}>VAG OEM şasi sorgusu</button><button onClick={()=>runSpecificVin("toyota-vin")} disabled={loading || !["toyota","lexus"].includes((vehicle.make ?? "").trim().toLocaleLowerCase("tr-TR"))}>Toyota / Lexus OEM şasi sorgusu</button></div></section>}
      {mode === "vehicles" && <section className="vehicle-catalog" aria-label="Araç kataloğu seçimi"><h3>emshcloud araç kataloğu</h3><p className="muted">Marka → model → motor seçerek aracınıza uyan parçaları getirin. Anahtar tanımlanmamışsa metin araması kullanılır.</p><div className="catalog-selects">
        <div className="field-group"><label htmlFor="vb">Marka</label><select id="vb" value={selectedBrandId ?? ""} disabled={vehicleBrandsLoading} onChange={e=>{const v=e.target.value?Number(e.target.value):null;setSelectedBrandId(v);setVehicleModels([]);setSelectedModelId(null);setVehicleMotors([]);setSelectedMotor(null);resetResults();}}><option value="">{vehicleBrandsLoading?"Yükleniyor...":"Marka seçin"}</option>{vehicleBrands.map(b=><option key={Number(b.id)} value={Number(b.id)}>{String(b.ad ?? b.id)}{b.uyan_parca_sayisi!=null?` (${b.uyan_parca_sayisi})`:""}</option>)}</select></div>
        <div className="field-group"><label htmlFor="vm">Model</label><select id="vm" value={selectedModelId ?? ""} disabled={!selectedBrandId||vehicleModelsLoading} onChange={e=>{const v=e.target.value?Number(e.target.value):null;setSelectedModelId(v);setVehicleMotors([]);setSelectedMotor(null);resetResults();}}><option value="">{vehicleModelsLoading?"Yükleniyor...":"Model seçin"}</option>{vehicleModels.map(m=><option key={Number(m.id)} value={Number(m.id)}>{String(m.tam_ad ?? m.ad ?? m.id)}{m.uyan_parca_sayisi!=null?` (${m.uyan_parca_sayisi})`:""}</option>)}</select></div>
        <div className="field-group"><label htmlFor="vmo">Motor / tip</label><select id="vmo" value={selectedMotor?JSON.stringify(selectedMotor):""} disabled={!selectedModelId||vehicleMotorsLoading} onChange={e=>{try{setSelectedMotor(e.target.value?JSON.parse(e.target.value):null);}catch{setSelectedMotor(null);}resetResults();}}><option value="">{vehicleMotorsLoading?"Yükleniyor...":"Motor seçin"}</option>{vehicleMotors.map(m=><option key={String(m.ktype)+String(m.tip)} value={JSON.stringify(m)}>{String(m.ad ?? m.motor_kodu ?? m.tip ?? "Motor")}{m.hacim_cc!=null?` · ${m.hacim_cc}cc`:""}{m.guc_hp!=null?` · ${m.guc_hp}hp`:""}</option>)}</select></div>
        <button className="search-submit" disabled={!selectedMotor||loading} onClick={()=>loadVehicleParts(1)}>{loading?"Yükleniyor...":"Parçaları getir"}</button>
      </div></section>}
      {payload && mode === "vehicles" && selectedMotor && <section className="result-section" aria-label="Araç parçaları sonuçları"><div className="result-head"><h3>Araç parçaları</h3><span>{records.length} kayıt</span></div><div className="table-wrap"><table><thead><tr><th>Üretici</th><th>Parça numarası</th><th>Parça adı</th><th>Tür</th><th>Fiyat (TL)</th><th>Stok</th></tr></thead><tbody>{records.map((record,index)=>{const entry=priceForRecord(priceIndex,record);return<tr key={index}><td>{String(record.brand ?? "-")}</td><td>{String(record.article_nr ?? "-")}</td><td>{inferredPartName(record)}</td><td>{inferPartCategory(record)}</td><td>{entry&&entry.price!=null?entry.price.toFixed(2):"Fiyat için sor"}</td><td>{entry&&entry.price!=null?(entry.stock>0?`Stokta (${entry.stock})`:"Siparişle"):"-"}</td></tr>;})}</tbody></table></div></section>}    {records.length > 0 && mode !== "vehicles" && <section className="result-section" aria-label="Katalog sonuçları"><div className="result-head"><h3>{mode === "oem" ? "OEM numarasıyla bulunan parçalar" : mode === "analogs" ? "Muadil / eşdeğer parça adayları" : mode === "fitment" ? "Parça uyumluluk kayıtları" : "Katalog sonuçları"}</h3><span>{records.length} kayıt{duplicateAnalogCount ? ` · ${duplicateAnalogCount} tekrar gizlendi` : ""}</span></div>
      {mode === "analogs" && <div className="analog-toolbar"><input value={analogFilter} onChange={e=>setAnalogFilter(e.target.value)} placeholder="Üretici, parça no, OEM veya tür filtrele"/><select value={analogCategory} onChange={e=>setAnalogCategory(e.target.value)}>{analogCategories.map(category=><option key={category} value={category}>{category}</option>)}</select><button type="button" onClick={()=>exportAnalogCsv(visibleAnalogRecords,priceIndex)} disabled={!visibleAnalogRecords.length}>CSV indir</button></div>}
      <div className="table-wrap"><table><thead><tr><th>Üretici</th><th>Parça numarası</th><th>Parça adı</th><th>Tür</th><th>OEM referansı</th>{mode === "fitment" && <th>Yıl</th>}{mode === "fitment" && <th>Motor</th>}{mode === "fitment" && <th>Yakıt</th>}{mode === "fitment" && <th>Kasa</th>}{mode === "fitment" && <th>Not</th>}<th>Fiyat (TL)</th><th>Stok</th><th>İşlem</th></tr></thead><tbody>{visibleAnalogRecords.map((record,index)=>{const entry=priceForRecord(priceIndex,record);return<tr key={index}><td>{String(record.brand ?? "-")}</td><td>{String(record.article_nr ?? "-")}</td><td>{inferredPartName(record)}<small className="source-note">{partNameSource(record)}</small></td><td>{inferPartCategory(record)}<small className="source-note">{partCategorySource(record)}</small></td><td>{Array.isArray(record.matched_oems)?record.matched_oems.join(", "):record.matched_oem ?? "-"}</td>{mode === "fitment" && <td>{String(record.year_from ?? "")}{record.year_to && record.year_to !== record.year_from ? `–${record.year_to}` : ""}</td>}{mode === "fitment" && <td>{String(record.engine ?? "-")}</td>}{mode === "fitment" && <td>{String(record.fuel ?? "-")}</td>}{mode === "fitment" && <td>{String(record.body ?? "-")}</td>}{mode === "fitment" && <td>{String(record.note ?? "-")}</td>}<td>{entry&&entry.price!=null?entry.price.toFixed(2):"Fiyat için sor"}</td><td>{entry&&entry.price!=null?(entry.stock>0?`Stokta (${entry.stock})`:"Siparişle"):"-"}</td><td className="action-cell"><button className="mini-button" disabled={loading||articleDetailLoadingId===Number(record.art_id)} onClick={()=>loadArticleDetail(record)}>{articleDetailLoadingId===Number(record.art_id)?"Yükleniyor...":"Detay"}</button>{mode === "analogs" && <button className="mini-button" disabled={loading} onClick={()=>loadFitment(record)}>Uyumluluk</button>}</td></tr>;})}</tbody></table></div>
      {mode === "analogs" && analogPages > 1 && <div className="pagination"><button disabled={analogCurrentPage <= 1 || loading} onClick={()=>loadAnalogPage(analogCurrentPage - 1)}>Önceki</button><span>Sayfa {analogCurrentPage} / {analogPages}</span><button disabled={analogCurrentPage >= analogPages || loading} onClick={()=>loadAnalogPage(analogCurrentPage + 1)}>Sonraki</button></div>}
      {mode === "analogs" && visibleAnalogRecords.length === 0 && <div className="empty-box">Filtreye uyan muadil kayıt bulunamadı.</div>}
    </section>}
    {fitmentPayload && fitmentArticle && <section className="result-section" aria-label="Parça uyumluluk detayı"><div className="result-head"><h3>{String(fitmentArticle.brand ?? "")} {String(fitmentArticle.article_nr ?? "")} uyumluluk kayıtları</h3><span>{nestedRows(fitmentPayload).length} kayıt</span></div><div className="table-wrap"><table><thead><tr><th>Üretici</th><th>Model</th><th>Yıl</th><th>Motor</th><th>Yakıt</th><th>Kasa</th><th>Not</th></tr></thead><tbody>{nestedRows(fitmentPayload).map((record,index)=><tr key={index}><td>{String(record.make ?? "-")}</td><td>{String(record.model ?? "-")}</td><td>{String(record.year_from ?? "")}{record.year_to && record.year_to !== record.year_from ? `–${record.year_to}` : ""}</td><td>{String(record.engine ?? "-")}</td><td>{String(record.fuel ?? "-")}</td><td>{String(record.body ?? "-")}</td><td>{String(record.note ?? "-")}</td></tr>)}</tbody></table></div></section>}
    {articleDetailPayload && articleDetailRecord && <section className="result-section" aria-label="Parça detayları"><div className="result-head"><h3>{String(articleDetailRecord.brand ?? "")} {String(articleDetailRecord.article_nr ?? "")} detayları</h3><span>plan.parts detay yanıtı</span></div><pre className="detail-pre">{pretty(articleDetailPayload)}</pre></section>}
    {brandVinData && <section className="result-section" aria-label="Marka OEM şasi yanıtı"><div className="result-head"><h3>{vehicle?.make ?? "Araç"} OEM şasi yanıtı</h3><span>plan.parts marka OEM yanıtı</span></div><pre className="detail-pre">{pretty(brandVinData)}</pre></section>}
    {sessionState != null && <section className="result-section" aria-label="OEM oturum durumu"><div className="result-head"><h3>OEM oturum durumu</h3><span>{sessionId || "Oturum"}</span></div><pre className="detail-pre">{pretty(sessionState)}</pre></section>}
    {tree != null && <section className="result-section" aria-label="OEM katalog ağacı"><div className="result-head"><h3>OEM katalog ağacı</h3><span>Katalog yapısı</span></div><pre className="detail-pre">{pretty(tree)}</pre></section>}
    {oemResults != null && <section className="result-section" aria-label="OEM katalog sonuçları"><div className="result-head"><h3>OEM katalog sonuçları</h3><span>OEM katalog yanıtı</span></div><pre className="detail-pre">{pretty(oemResults)}</pre></section>}
    {payload && mode === "brands" && <section className="result-section" aria-label="Üretici markaları"><div className="result-head"><h3>Üretici markaları</h3><span>{records.length} kayıt</span></div><div className="table-wrap"><table><thead><tr><th>Marka</th><th>Ülke</th><th>Logo</th></tr></thead><tbody>{records.map((record,index)=><tr key={index}><td>{String(record.brand ?? record.name ?? "-")}</td><td>{String(record.country ?? "-")}</td><td>{String(record.logo ?? "-")}</td></tr>)}</tbody></table></div></section>}
    <section className="features" id="ozellikler"><div className="section-head"><span className="section-no">04</span><h2>Katalog kapsamı ve araştırma yaklaşımı</h2><p>plan.parts verileri ve emshcloud katalog kaynakları birlikte kullanılır; fiyat ve stok bilgisi ayrı fiyatlar.csv dosyasından eşleştirilir.</p></div>
      <div className="feature-grid"><article><span>01</span><h3>Şasi numarasıyla araç çözümleme</h3><p>17 haneli VIN'den marka, model, kasa ve motor bilgilerini çıkarır.</p></article><article><span>02</span><h3>OEM numarasıyla parça bulma</h3><p>Orijinal üretici numarasıyla katalog kayıtlarını getirir.</p></article><article><span>03</span><h3>Muadil parça önerisi</h3><p>OEM ve aftermarket numaralarıyla eşdeğer parçaları listeler.</p></article><article><span>04</span><h3>Araç kataloğu (emshcloud)</h3><p>Marka → model → motor seçimiyle araca uyan parçaları getirir.</p></article></div>
    </section>
    <section className="source-note-section" id="kaynak-notu"><div className="section-head"><span className="section-no">05</span><h2>Veri yaklaşımı ve sınırlar</h2><p>Katalog verileri plan.parts ve emshcloud kaynaklarından gelir; fiyat/stok bilgisi fiyatlar.csv ile eşleştirilir.</p></div>
      <div className="source-grid"><article><h3>Kaynak şeffaflığı</h3><p>Her sonuçta veri kaynağı ve sınıflandırma yöntemi gösterilir.</p></article><article><h3>Fiyat/stok eşleştirme</h3><p>Fiyat ve stok bilgisi fiyatlar.csv dosyasından parça numarası ile eşleştirilir.</p></article><article><h3>Uyumluluk doğrulama</h3><p>Uyumluluk kayıtları ayrı bir uçtan gelir; tek başına garanti değildir.</p></article></div>
    </section>
    <footer className="site-footer"><div><span>PARÇA ATLASI</span><p>Otomotiv parça araştırma platformu</p></div><div><span>VERİ KAYNAKLARI</span><p>plan.parts · emshcloud · fiyatlar.csv</p></div><div><span>SİPARİŞ</span><a href="/siparis-takibi">Sipariş takibi</a></div></footer>
  </main>;
}
    {records.length > 0 && mode !== "vehicles" && <section className="result-section" aria-label="Katalog sonuçları"><div className="result-head"><h3>{mode === "oem" ? "OEM numarasıyla bulunan parçalar" : mode === "analogs" ? "Muadil / eşdeğer parça adayları" : mode === "fitment" ? "Parça uyumluluk kayıtları" : "Katalog sonuçları"}</h3><span>{records.length} kayıt{duplicateAnalogCount ? ` · ${duplicateAnalogCount} tekrar gizlendi` : ""}</span></div>
      {mode === "analogs" && <div className="analog-toolbar"><input value={analogFilter} onChange={e=>setAnalogFilter(e.target.value)} placeholder="Üretici, parça no, OEM veya tür filtrele"/><select value={analogCategory} onChange={e=>setAnalogCategory(e.target.value)}>{analogCategories.map(category=><option key={category} value={category}>{category}</option>)}</select><button type="button" onClick={()=>exportAnalogCsv(visibleAnalogRecords,priceIndex)} disabled={!visibleAnalogRecords.length}>CSV indir</button></div>}
      <div className="table-wrap"><table><thead><tr><th>Üretici</th><th>Parça numarası</th><th>Parça adı</th><th>Tür</th><th>OEM referansı</th>{mode === "fitment" && <th>Yıl</th>}{mode === "fitment" && <th>Motor</th>}{mode === "fitment" && <th>Yakıt</th>}{mode === "fitment" && <th>Kasa</th>}{mode === "fitment" && <th>Not</th>}<th>Fiyat (TL)</th><th>Stok</th><th>İşlem</th></tr></thead><tbody>{visibleAnalogRecords.map((record,index)=>{const entry=priceForRecord(priceIndex,record);return<tr key={index}><td>{String(record.brand ?? "-")}</td><td>{String(record.article_nr ?? "-")}</td><td>{inferredPartName(record)}<small className="source-note">{partNameSource(record)}</small></td><td>{inferPartCategory(record)}<small className="source-note">{partCategorySource(record)}</small></td><td>{Array.isArray(record.matched_oems)?record.matched_oems.join(", "):record.matched_oem ?? "-"}</td>{mode === "fitment" && <td>{String(record.year_from ?? "")}{record.year_to && record.year_to !== record.year_from ? `–${record.year_to}` : ""}</td>}{mode === "fitment" && <td>{String(record.engine ?? "-")}</td>}{mode === "fitment" && <td>{String(record.fuel ?? "-")}</td>}{mode === "fitment" && <td>{String(record.body ?? "-")}</td>}{mode === "fitment" && <td>{String(record.note ?? "-")}</td>}<td>{entry&&entry.price!=null?entry.price.toFixed(2):"Fiyat için sor"}</td><td>{entry&&entry.price!=null?(entry.stock>0?`Stokta (${entry.stock})`:"Siparişle"):"-"}</td><td className="action-cell"><button className="mini-button" disabled={loading||articleDetailLoadingId===Number(record.art_id)} onClick={()=>loadArticleDetail(record)}>{articleDetailLoadingId===Number(record.art_id)?"Yükleniyor...":"Detay"}</button>{mode === "analogs" && <button className="mini-button" disabled={loading} onClick={()=>loadFitment(record)}>Uyumluluk</button>}</td></tr>;})}</tbody></table></div>
      {mode === "analogs" && analogPages > 1 && <div className="pagination"><button disabled={analogCurrentPage <= 1 || loading} onClick={()=>loadAnalogPage(analogCurrentPage - 1)}>Önceki</button><span>Sayfa {analogCurrentPage} / {analogPages}</span><button disabled={analogCurrentPage >= analogPages || loading} onClick={()=>loadAnalogPage(analogCurrentPage + 1)}>Sonraki</button></div>}
      {mode === "analogs" && visibleAnalogRecords.length === 0 && <div className="empty-box">Filtreye uyan muadil kayıt bulunamadı.</div>}
    </section>}
    {fitmentPayload && fitmentArticle && <section className="result-section" aria-label="Parça uyumluluk detayı"><div className="result-head"><h3>{String(fitmentArticle.brand ?? "")} {String(fitmentArticle.article_nr ?? "")} uyumluluk kayıtları</h3><span>{nestedRows(fitmentPayload).length} kayıt</span></div><div className="table-wrap"><table><thead><tr><th>Üretici</th><th>Model</th><th>Yıl</th><th>Motor</th><th>Yakıt</th><th>Kasa</th><th>Not</th></tr></thead><tbody>{nestedRows(fitmentPayload).map((record,index)=><tr key={index}><td>{String(record.make ?? "-")}</td><td>{String(record.model ?? "-")}</td><td>{String(record.year_from ?? "")}{record.year_to && record.year_to !== record.year_from ? `–${record.year_to}` : ""}</td><td>{String(record.engine ?? "-")}</td><td>{String(record.fuel ?? "-")}</td><td>{String(record.body ?? "-")}</td><td>{String(record.note ?? "-")}</td></tr>)}</tbody></table></div></section>}
    {articleDetailPayload && articleDetailRecord && <section className="result-section" aria-label="Parça detayları"><div className="result-head"><h3>{String(articleDetailRecord.brand ?? "")} {String(articleDetailRecord.article_nr ?? "")} detayları</h3><span>plan.parts detay yanıtı</span></div><pre className="detail-pre">{pretty(articleDetailPayload)}</pre></section>}
    {brandVinData && <section className="result-section" aria-label="Marka OEM şasi yanıtı"><div className="result-head"><h3>{vehicle?.make ?? "Araç"} OEM şasi yanıtı</h3><span>plan.parts marka OEM yanıtı</span></div><pre className="detail-pre">{pretty(brandVinData)}</pre></section>}
    {sessionState != null && <section className="result-section" aria-label="OEM oturum durumu"><div className="result-head"><h3>OEM oturum durumu</h3><span>{sessionId || "Oturum"}</span></div><pre className="detail-pre">{pretty(sessionState)}</pre></section>}
    {tree != null && <section className="result-section" aria-label="OEM katalog ağacı"><div className="result-head"><h3>OEM katalog ağacı</h3><span>Katalog yapısı</span></div><pre className="detail-pre">{pretty(tree)}</pre></section>}
    {oemResults != null && <section className="result-section" aria-label="OEM katalog sonuçları"><div className="result-head"><h3>OEM katalog sonuçları</h3><span>OEM katalog yanıtı</span></div><pre className="detail-pre">{pretty(oemResults)}</pre></section>}
    {payload && mode === "brands" && <section className="result-section" aria-label="Üretici markaları"><div className="result-head"><h3>Üretici markaları</h3><span>{records.length} kayıt</span></div><div className="table-wrap"><table><thead><tr><th>Marka</th><th>Ülke</th><th>Logo</th></tr></thead><tbody>{records.map((record,index)=><tr key={index}><td>{String(record.brand ?? record.name ?? "-")}</td><td>{String(record.country ?? "-")}</td><td>{String(record.logo ?? "-")}</td></tr>)}</tbody></table></div></section>}
    <section className="features" id="ozellikler"><div className="section-head"><span className="section-no">04</span><h2>Katalog kapsamı ve araştırma yaklaşımı</h2><p>plan.parts verileri ve emshcloud katalog kaynakları birlikte kullanılır; fiyat ve stok bilgisi ayrı fiyatlar.csv dosyasından eşleştirilir.</p></div>
      <div className="feature-grid"><article><span>01</span><h3>Şasi numarasıyla araç çözümleme</h3><p>17 haneli VIN'den marka, model, kasa ve motor bilgilerini çıkarır.</p></article><article><span>02</span><h3>OEM numarasıyla parça bulma</h3><p>Orijinal üretici numarasıyla katalog kayıtlarını getirir.</p></article><article><span>03</span><h3>Muadil parça önerisi</h3><p>OEM ve aftermarket numaralarıyla eşdeğer parçaları listeler.</p></article><article><span>04</span><h3>Araç kataloğu (emshcloud)</h3><p>Marka → model → motor seçimiyle araca uyan parçaları getirir.</p></article></div>
    </section>
    <section className="source-note-section" id="kaynak-notu"><div className="section-head"><span className="section-no">05</span><h2>Veri yaklaşımı ve sınırlar</h2><p>Katalog verileri plan.parts ve emshcloud kaynaklarından gelir; fiyat/stok bilgisi fiyatlar.csv ile eşleştirilir.</p></div>
      <div className="source-grid"><article><h3>Kaynak şeffaflığı</h3><p>Her sonuçta veri kaynağı ve sınıflandırma yöntemi gösterilir.</p></article><article><h3>Fiyat/stok eşleştirme</h3><p>Fiyat ve stok bilgisi fiyatlar.csv dosyasından parça numarası ile eşleştirilir.</p></article><article><h3>Uyumluluk doğrulama</h3><p>Uyumluluk kayıtları ayrı bir uçtan gelir; tek başına garanti değildir.</p></article></div>
    </section>
    <footer className="site-footer"><div><span>PARÇA ATLASI</span><p>Otomotiv parça araştırma platformu</p></div><div><span>VERİ KAYNAKLARI</span><p>plan.parts · emshcloud · fiyatlar.csv</p></div><div><span>SİPARİŞ</span><a href="/siparis-takibi">Sipariş takibi</a></div></footer>
  </main>;
}
    {records.length > 0 && mode !== "vehicles" && <section className="result-section" aria-label="Katalog sonuçları"><div className="result-head"><h3>{mode === "oem" ? "OEM numarasıyla bulunan parçalar" : mode === "analogs" ? "Muadil / eşdeğer parça adayları" : mode === "fitment" ? "Parça uyumluluk kayıtları" : "Katalog sonuçları"}</h3><span>{records.length} kayıt{duplicateAnalogCount ? ` · ${duplicateAnalogCount} tekrar gizlendi` : ""}</span></div>
      {mode === "analogs" && <div className="analog-toolbar"><input value={analogFilter} onChange={e=>setAnalogFilter(e.target.value)} placeholder="Üretici, parça no, OEM veya tür filtrele"/><select value={analogCategory} onChange={e=>setAnalogCategory(e.target.value)}>{analogCategories.map(category=><option key={category} value={category}>{category}</option>)}</select><button type="button" onClick={()=>exportAnalogCsv(visibleAnalogRecords,priceIndex)} disabled={!visibleAnalogRecords.length}>CSV indir</button></div>}
      <div className="table-wrap"><table><thead><tr><th>Üretici</th><th>Parça numarası</th><th>Parça adı</th><th>Tür</th><th>OEM referansı</th>{mode === "fitment" && <th>Yıl</th>}{mode === "fitment" && <th>Motor</th>}{mode === "fitment" && <th>Yakıt</th>}{mode === "fitment" && <th>Kasa</th>}{mode === "fitment" && <th>Not</th>}<th>Fiyat (TL)</th><th>Stok</th><th>İşlem</th></tr></thead><tbody>{visibleAnalogRecords.map((record,index)=>{const entry=priceForRecord(priceIndex,record);return<tr key={index}><td>{String(record.brand ?? "-")}</td><td>{String(record.article_nr ?? "-")}</td><td>{inferredPartName(record)}<small className="source-note">{partNameSource(record)}</small></td><td>{inferPartCategory(record)}<small className="source-note">{partCategorySource(record)}</small></td><td>{Array.isArray(record.matched_oems)?record.matched_oems.join(", "):record.matched_oem ?? "-"}</td>{mode === "fitment" && <td>{String(record.year_from ?? "")}{record.year_to && record.year_to !== record.year_from ? `–${record.year_to}` : ""}</td>}{mode === "fitment" && <td>{String(record.engine ?? "-")}</td>}{mode === "fitment" && <td>{String(record.fuel ?? "-")}</td>}{mode === "fitment" && <td>{String(record.body ?? "-")}</td>}{mode === "fitment" && <td>{String(record.note ?? "-")}</td>}<td>{entry&&entry.price!=null?entry.price.toFixed(2):"Fiyat için sor"}</td><td>{entry&&entry.price!=null?(entry.stock>0?`Stokta (${entry.stock})`:"Siparişle"):"-"}</td><td className="action-cell"><button className="mini-button" disabled={loading||articleDetailLoadingId===Number(record.art_id)} onClick={()=>loadArticleDetail(record)}>{articleDetailLoadingId===Number(record.art_id)?"Yükleniyor...":"Detay"}</button>{mode === "analogs" && <button className="mini-button" disabled={loading} onClick={()=>loadFitment(record)}>Uyumluluk</button>}</td></tr>;})}</tbody></table></div>
      {mode === "analogs" && analogPages > 1 && <div className="pagination"><button disabled={analogCurrentPage <= 1 || loading} onClick={()=>loadAnalogPage(analogCurrentPage - 1)}>Önceki</button><span>Sayfa {analogCurrentPage} / {analogPages}</span><button disabled={analogCurrentPage >= analogPages || loading} onClick={()=>loadAnalogPage(analogCurrentPage + 1)}>Sonraki</button></div>}
      {mode === "analogs" && visibleAnalogRecords.length === 0 && <div className="empty-box">Filtreye uyan muadil kayıt bulunamadı.</div>}
    </section>}
    {fitmentPayload && fitmentArticle && <section className="result-section" aria-label="Parça uyumluluk detayı"><div className="result-head"><h3>{String(fitmentArticle.brand ?? "")} {String(fitmentArticle.article_nr ?? "")} uyumluluk kayıtları</h3><span>{nestedRows(fitmentPayload).length} kayıt</span></div><div className="table-wrap"><table><thead><tr><th>Üretici</th><th>Model</th><th>Yıl</th><th>Motor</th><th>Yakıt</th><th>Kasa</th><th>Not</th></tr></thead><tbody>{nestedRows(fitmentPayload).map((record,index)=><tr key={index}><td>{String(record.make ?? "-")}</td><td>{String(record.model ?? "-")}</td><td>{String(record.year_from ?? "")}{record.year_to && record.year_to !== record.year_from ? `–${record.year_to}` : ""}</td><td>{String(record.engine ?? "-")}</td><td>{String(record.fuel ?? "-")}</td><td>{String(record.body ?? "-")}</td><td>{String(record.note ?? "-")}</td></tr>)}</tbody></table></div></section>}
    {articleDetailPayload && articleDetailRecord && <section className="result-section" aria-label="Parça detayları"><div className="result-head"><h3>{String(articleDetailRecord.brand ?? "")} {String(articleDetailRecord.article_nr ?? "")} detayları</h3><span>plan.parts detay yanıtı</span></div><pre className="detail-pre">{pretty(articleDetailPayload)}</pre></section>}
    {brandVinData && <section className="result-section" aria-label="Marka OEM şasi yanıtı"><div className="result-head"><h3>{vehicle?.make ?? "Araç"} OEM şasi yanıtı</h3><span>plan.parts marka OEM yanıtı</span></div><pre className="detail-pre">{pretty(brandVinData)}</pre></section>}
    {sessionState != null && <section className="result-section" aria-label="OEM oturum durumu"><div className="result-head"><h3>OEM oturum durumu</h3><span>{sessionId || "Oturum"}</span></div><pre className="detail-pre">{pretty(sessionState)}</pre></section>}
    {tree != null && <section className="result-section" aria-label="OEM katalog ağacı"><div className="result-head"><h3>OEM katalog ağacı</h3><span>Katalog yapısı</span></div><pre className="detail-pre">{pretty(tree)}</pre></section>}
    {oemResults != null && <section className="result-section" aria-label="OEM katalog sonuçları"><div className="result-head"><h3>OEM katalog sonuçları</h3><span>OEM katalog yanıtı</span></div><pre className="detail-pre">{pretty(oemResults)}</pre></section>}
    {payload && mode === "brands" && <section className="result-section" aria-label="Üretici markaları"><div className="result-head"><h3>Üretici markaları</h3><span>{records.length} kayıt</span></div><div className="table-wrap"><table><thead><tr><th>Marka</th><th>Ülke</th><th>Logo</th></tr></thead><tbody>{records.map((record,index)=><tr key={index}><td>{String(record.brand ?? record.name ?? "-")}</td><td>{String(record.country ?? "-")}</td><td>{String(record.logo ?? "-")}</td></tr>)}</tbody></table></div></section>}
    <section className="features" id="ozellikler"><div className="section-head"><span className="section-no">04</span><h2>Katalog kapsamı ve araştırma yaklaşımı</h2><p>plan.parts verileri ve emshcloud katalog kaynakları birlikte kullanılır; fiyat ve stok bilgisi ayrı fiyatlar.csv dosyasından eşleştirilir.</p></div>
      <div className="feature-grid"><article><span>01</span><h3>Şasi numarasıyla araç çözümleme</h3><p>17 haneli VIN'den marka, model, kasa ve motor bilgilerini çıkarır.</p></article><article><span>02</span><h3>OEM numarasıyla parça bulma</h3><p>Orijinal üretici numarasıyla katalog kayıtlarını getirir.</p></article><article><span>03</span><h3>Muadil parça önerisi</h3><p>OEM ve aftermarket numaralarıyla eşdeğer parçaları listeler.</p></article><article><span>04</span><h3>Araç kataloğu (emshcloud)</h3><p>Marka → model → motor seçimiyle araca uyan parçaları getirir.</p></article></div>
    </section>
    <section className="source-note-section" id="kaynak-notu"><div className="section-head"><span className="section-no">05</span><h2>Veri yaklaşımı ve sınırlar</h2><p>Katalog verileri plan.parts ve emshcloud kaynaklarından gelir; fiyat/stok bilgisi fiyatlar.csv ile eşleştirilir.</p></div>
      <div className="source-grid"><article><h3>Kaynak şeffaflığı</h3><p>Her sonuçta veri kaynağı ve sınıflandırma yöntemi gösterilir.</p></article><article><h3>Fiyat/stok eşleştirme</h3><p>Fiyat ve stok bilgisi fiyatlar.csv dosyasından parça numarası ile eşleştirilir.</p></article><article><h3>Uyumluluk doğrulama</h3><p>Uyumluluk kayıtları ayrı bir uçtan gelir; tek başına garanti değildir.</p></article></div>
    </section>
    <footer className="site-footer"><div><span>PARÇA ATLASI</span><p>Otomotiv parça araştırma platformu</p></div><div><span>VERİ KAYNAKLARI</span><p>plan.parts · emshcloud · fiyatlar.csv</p></div><div><span>SİPARİŞ</span><a href="/siparis-takibi">Sipariş takibi</a></div></footer>
  </main>;
}
    {records.length > 0 && mode !== "vehicles" && <section className="result-section" aria-label="Katalog sonuçları"><div className="result-head"><h3>{mode === "oem" ? "OEM numarasıyla bulunan parçalar" : mode === "analogs" ? "Muadil / eşdeğer parça adayları" : mode === "fitment" ? "Parça uyumluluk kayıtları" : "Katalog sonuçları"}</h3><span>{records.length} kayıt{duplicateAnalogCount ? ` · ${duplicateAnalogCount} tekrar gizlendi` : ""}</span></div>
      {mode === "analogs" && <div className="analog-toolbar"><input value={analogFilter} onChange={e=>setAnalogFilter(e.target.value)} placeholder="Üretici, parça no, OEM veya tür filtrele"/><select value={analogCategory} onChange={e=>setAnalogCategory(e.target.value)}>{analogCategories.map(category=><option key={category} value={category}>{category}</option>)}</select><button type="button" onClick={()=>exportAnalogCsv(visibleAnalogRecords,priceIndex)} disabled={!visibleAnalogRecords.length}>CSV indir</button></div>}
      <div className="table-wrap"><table><thead><tr><th>Üretici</th><th>Parça numarası</th><th>Parça adı</th><th>Tür</th><th>OEM referansı</th>{mode === "fitment" && <th>Yıl</th>}{mode === "fitment" && <th>Motor</th>}{mode === "fitment" && <th>Yakıt</th>}{mode === "fitment" && <th>Kasa</th>}{mode === "fitment" && <th>Not</th>}<th>Fiyat (TL)</th><th>Stok</th><th>İşlem</th></tr></thead><tbody>{visibleAnalogRecords.map((record,index)=>{const entry=priceForRecord(priceIndex,record);return<tr key={index}><td>{String(record.brand ?? "-")}</td><td>{String(record.article_nr ?? "-")}</td><td>{inferredPartName(record)}<small className="source-note">{partNameSource(record)}</small></td><td>{inferPartCategory(record)}<small className="source-note">{partCategorySource(record)}</small></td><td>{Array.isArray(record.matched_oems)?record.matched_oems.join(", "):record.matched_oem ?? "-"}</td>{mode === "fitment" && <td>{String(record.year_from ?? "")}{record.year_to && record.year_to !== record.year_from ? `–${record.year_to}` : ""}</td>}{mode === "fitment" && <td>{String(record.engine ?? "-")}</td>}{mode === "fitment" && <td>{String(record.fuel ?? "-")}</td>}{mode === "fitment" && <td>{String(record.body ?? "-")}</td>}{mode === "fitment" && <td>{String(record.note ?? "-")}</td>}<td>{entry&&entry.price!=null?entry.price.toFixed(2):"Fiyat için sor"}</td><td>{entry&&entry.price!=null?(entry.stock>0?`Stokta (${entry.stock})`:"Siparişle"):"-"}</td><td className="action-cell"><button className="mini-button" disabled={loading||articleDetailLoadingId===Number(record.art_id)} onClick={()=>loadArticleDetail(record)}>{articleDetailLoadingId===Number(record.art_id)?"Yükleniyor...":"Detay"}</button>{mode === "analogs" && <button className="mini-button" disabled={loading} onClick={()=>loadFitment(record)}>Uyumluluk</button>}</td></tr>;})}</tbody></table></div>
      {mode === "analogs" && analogPages > 1 && <div className="pagination"><button disabled={analogCurrentPage <= 1 || loading} onClick={()=>loadAnalogPage(analogCurrentPage - 1)}>Önceki</button><span>Sayfa {analogCurrentPage} / {analogPages}</span><button disabled={analogCurrentPage >= analogPages || loading} onClick={()=>loadAnalogPage(analogCurrentPage + 1)}>Sonraki</button></div>}
      {mode === "analogs" && visibleAnalogRecords.length === 0 && <div className="empty-box">Filtreye uyan muadil kayıt bulunamadı.</div>}
    </section>}
    {fitmentPayload && fitmentArticle && <section className="result-section" aria-label="Parça uyumluluk detayı"><div className="result-head"><h3>{String(fitmentArticle.brand ?? "")} {String(fitmentArticle.article_nr ?? "")} uyumluluk kayıtları</h3><span>{nestedRows(fitmentPayload).length} kayıt</span></div><div className="table-wrap"><table><thead><tr><th>Üretici</th><th>Model</th><th>Yıl</th><th>Motor</th><th>Yakıt</th><th>Kasa</th><th>Not</th></tr></thead><tbody>{nestedRows(fitmentPayload).map((record,index)=><tr key={index}><td>{String(record.make ?? "-")}</td><td>{String(record.model ?? "-")}</td><td>{String(record.year_from ?? "")}{record.year_to && record.year_to !== record.year_from ? `–${record.year_to}` : ""}</td><td>{String(record.engine ?? "-")}</td><td>{String(record.fuel ?? "-")}</td><td>{String(record.body ?? "-")}</td><td>{String(record.note ?? "-")}</td></tr>)}</tbody></table></div></section>}
    {articleDetailPayload && articleDetailRecord && <section className="result-section" aria-label="Parça detayları"><div className="result-head"><h3>{String(articleDetailRecord.brand ?? "")} {String(articleDetailRecord.article_nr ?? "")} detayları</h3><span>plan.parts detay yanıtı</span></div><pre className="detail-pre">{pretty(articleDetailPayload)}</pre></section>}
    {brandVinData && <section className="result-section" aria-label="Marka OEM şasi yanıtı"><div className="result-head"><h3>{vehicle?.make ?? "Araç"} OEM şasi yanıtı</h3><span>plan.parts marka OEM yanıtı</span></div><pre className="detail-pre">{pretty(brandVinData)}</pre></section>}
    {sessionState != null && <section className="result-section" aria-label="OEM oturum durumu"><div className="result-head"><h3>OEM oturum durumu</h3><span>{sessionId || "Oturum"}</span></div><pre className="detail-pre">{pretty(sessionState)}</pre></section>}
    {tree != null && <section className="result-section" aria-label="OEM katalog ağacı"><div className="result-head"><h3>OEM katalog ağacı</h3><span>Katalog yapısı</span></div><pre className="detail-pre">{pretty(tree)}</pre></section>}
    {oemResults != null && <section className="result-section" aria-label="OEM katalog sonuçları"><div className="result-head"><h3>OEM katalog sonuçları</h3><span>OEM katalog yanıtı</span></div><pre className="detail-pre">{pretty(oemResults)}</pre></section>}
    {payload && mode === "brands" && <section className="result-section" aria-label="Üretici markaları"><div className="result-head"><h3>Üretici markaları</h3><span>{records.length} kayıt</span></div><div className="table-wrap"><table><thead><tr><th>Marka</th><th>Ülke</th><th>Logo</th></tr></thead><tbody>{records.map((record,index)=><tr key={index}><td>{String(record.brand ?? record.name ?? "-")}</td><td>{String(record.country ?? "-")}</td><td>{String(record.logo ?? "-")}</td></tr>)}</tbody></table></div></section>}
    <section className="features" id="ozellikler"><div className="section-head"><span className="section-no">04</span><h2>Katalog kapsamı ve araştırma yaklaşımı</h2><p>plan.parts verileri ve emshcloud katalog kaynakları birlikte kullanılır; fiyat ve stok bilgisi ayrı fiyatlar.csv dosyasından eşleştirilir.</p></div>
      <div className="feature-grid"><article><span>01</span><h3>Şasi numarasıyla araç çözümleme</h3><p>17 haneli VIN'den marka, model, kasa ve motor bilgilerini çıkarır.</p></article><article><span>02</span><h3>OEM numarasıyla parça bulma</h3><p>Orijinal üretici numarasıyla katalog kayıtlarını getirir.</p></article><article><span>03</span><h3>Muadil parça önerisi</h3><p>OEM ve aftermarket numaralarıyla eşdeğer parçaları listeler.</p></article><article><span>04</span><h3>Araç kataloğu (emshcloud)</h3><p>Marka → model → motor seçimiyle araca uyan parçaları getirir.</p></article></div>
    </section>
    <section className="source-note-section" id="kaynak-notu"><div className="section-head"><span className="section-no">05</span><h2>Veri yaklaşımı ve sınırlar</h2><p>Katalog verileri plan.parts ve emshcloud kaynaklarından gelir; fiyat/stok bilgisi fiyatlar.csv ile eşleştirilir.</p></div>
      <div className="source-grid"><article><h3>Kaynak şeffaflığı</h3><p>Her sonuçta veri kaynağı ve sınıflandırma yöntemi gösterilir.</p></article><article><h3>Fiyat/stok eşleştirme</h3><p>Fiyat ve stok bilgisi fiyatlar.csv dosyasından parça numarası ile eşleştirilir.</p></article><article><h3>Uyumluluk doğrulama</h3><p>Uyumluluk kayıtları ayrı bir uçtan gelir; tek başına garanti değildir.</p></article></div>
    </section>
    <footer className="site-footer"><div><span>PARÇA ATLASI</span><p>Otomotiv parça araştırma platformu</p></div><div><span>VERİ KAYNAKLARI</span><p>plan.parts · emshcloud · fiyatlar.csv</p></div><div><span>SİPARİŞ</span><a href="/siparis-takibi">Sipariş takibi</a></div></footer>
  </main>;
}
    {records.length > 0 && mode !== "vehicles" && <section className="result-section" aria-label="Katalog sonuçları"><div className="result-head"><h3>{mode === "oem" ? "OEM numarasıyla bulunan parçalar" : mode === "analogs" ? "Muadil / eşdeğer parça adayları" : mode === "fitment" ? "Parça uyumluluk kayıtları" : "Katalog sonuçları"}</h3><span>{records.length} kayıt{duplicateAnalogCount ? ` · ${duplicateAnalogCount} tekrar gizlendi` : ""}</span></div>
      {mode === "analogs" && <div className="analog-toolbar"><input value={analogFilter} onChange={e=>setAnalogFilter(e.target.value)} placeholder="Üretici, parça no, OEM veya tür filtrele"/><select value={analogCategory} onChange={e=>setAnalogCategory(e.target.value)}>{analogCategories.map(category=><option key={category} value={category}>{category}</option>)}</select><button type="button" onClick={()=>exportAnalogCsv(visibleAnalogRecords,priceIndex)} disabled={!visibleAnalogRecords.length}>CSV indir</button></div>}
      <div className="table-wrap"><table><thead><tr><th>Üretici</th><th>Parça numarası</th><th>Parça adı</th><th>Tür</th><th>OEM referansı</th>{mode === "fitment" && <th>Yıl</th>}{mode === "fitment" && <th>Motor</th>}{mode === "fitment" && <th>Yakıt</th>}{mode === "fitment" && <th>Kasa</th>}{mode === "fitment" && <th>Not</th>}<th>Fiyat (TL)</th><th>Stok</th><th>İşlem</th></tr></thead><tbody>{visibleAnalogRecords.map((record,index)=>{const entry=priceForRecord(priceIndex,record);return<tr key={index}><td>{String(record.brand ?? "-")}</td><td>{String(record.article_nr ?? "-")}</td><td>{inferredPartName(record)}<small className="source-note">{partNameSource(record)}</small></td><td>{inferPartCategory(record)}<small className="source-note">{partCategorySource(record)}</small></td><td>{Array.isArray(record.matched_oems)?record.matched_oems.join(", "):record.matched_oem ?? "-"}</td>{mode === "fitment" && <td>{String(record.year_from ?? "")}{record.year_to && record.year_to !== record.year_from ? `–${record.year_to}` : ""}</td>}{mode === "fitment" && <td>{String(record.engine ?? "-")}</td>}{mode === "fitment" && <td>{String(record.fuel ?? "-")}</td>}{mode === "fitment" && <td>{String(record.body ?? "-")}</td>}{mode === "fitment" && <td>{String(record.note ?? "-")}</td>}<td>{entry&&entry.price!=null?entry.price.toFixed(2):"Fiyat için sor"}</td><td>{entry&&entry.price!=null?(entry.stock>0?`Stokta (${entry.stock})`:"Siparişle"):"-"}</td><td className="action-cell"><button className="mini-button" disabled={loading||articleDetailLoadingId===Number(record.art_id)} onClick={()=>loadArticleDetail(record)}>{articleDetailLoadingId===Number(record.art_id)?"Yükleniyor...":"Detay"}</button>{mode === "analogs" && <button className="mini-button" disabled={loading} onClick={()=>loadFitment(record)}>Uyumluluk</button>}</td></tr>;})}</tbody></table></div>
      {mode === "analogs" && analogPages > 1 && <div className="pagination"><button disabled={analogCurrentPage <= 1 || loading} onClick={()=>loadAnalogPage(analogCurrentPage - 1)}>Önceki</button><span>Sayfa {analogCurrentPage} / {analogPages}</span><button disabled={analogCurrentPage >= analogPages || loading} onClick={()=>loadAnalogPage(analogCurrentPage + 1)}>Sonraki</button></div>}
      {mode === "analogs" && visibleAnalogRecords.length === 0 && <div className="empty-box">Filtreye uyan muadil kayıt bulunamadı.</div>}
    </section>}
    {fitmentPayload && fitmentArticle && <section className="result-section" aria-label="Parça uyumluluk detayı"><div className="result-head"><h3>{String(fitmentArticle.brand ?? "")} {String(fitmentArticle.article_nr ?? "")} uyumluluk kayıtları</h3><span>{nestedRows(fitmentPayload).length} kayıt</span></div><div className="table-wrap"><table><thead><tr><th>Üretici</th><th>Model</th><th>Yıl</th><th>Motor</th><th>Yakıt</th><th>Kasa</th><th>Not</th></tr></thead><tbody>{nestedRows(fitmentPayload).map((record,index)=><tr key={index}><td>{String(record.make ?? "-")}</td><td>{String(record.model ?? "-")}</td><td>{String(record.year_from ?? "")}{record.year_to && record.year_to !== record.year_from ? `–${record.year_to}` : ""}</td><td>{String(record.engine ?? "-")}</td><td>{String(record.fuel ?? "-")}</td><td>{String(record.body ?? "-")}</td><td>{String(record.note ?? "-")}</td></tr>)}</tbody></table></div></section>}
    {articleDetailPayload && articleDetailRecord && <section className="result-section" aria-label="Parça detayları"><div className="result-head"><h3>{String(articleDetailRecord.brand ?? "")} {String(articleDetailRecord.article_nr ?? "")} detayları</h3><span>plan.parts detay yanıtı</span></div><pre className="detail-pre">{pretty(articleDetailPayload)}</pre></section>}
    {brandVinData && <section className="result-section" aria-label="Marka OEM şasi yanıtı"><div className="result-head"><h3>{vehicle?.make ?? "Araç"} OEM şasi yanıtı</h3><span>plan.parts marka OEM yanıtı</span></div><pre className="detail-pre">{pretty(brandVinData)}</pre></section>}
    {sessionState != null && <section className="result-section" aria-label="OEM oturum durumu"><div className="result-head"><h3>OEM oturum durumu</h3><span>{sessionId || "Oturum"}</span></div><pre className="detail-pre">{pretty(sessionState)}</pre></section>}
    {tree != null && <section className="result-section" aria-label="OEM katalog ağacı"><div className="result-head"><h3>OEM katalog ağacı</h3><span>Katalog yapısı</span></div><pre className="detail-pre">{pretty(tree)}</pre></section>}
    {oemResults != null && <section className="result-section" aria-label="OEM katalog sonuçları"><div className="result-head"><h3>OEM katalog sonuçları</h3><span>OEM katalog yanıtı</span></div><pre className="detail-pre">{pretty(oemResults)}</pre></section>}
    {payload && mode === "brands" && <section className="result-section" aria-label="Üretici markaları"><div className="result-head"><h3>Üretici markaları</h3><span>{records.length} kayıt</span></div><div className="table-wrap"><table><thead><tr><th>Marka</th><th>Ülke</th><th>Logo</th></tr></thead><tbody>{records.map((record,index)=><tr key={index}><td>{String(record.brand ?? record.name ?? "-")}</td><td>{String(record.country ?? "-")}</td><td>{String(record.logo ?? "-")}</td></tr>)}</tbody></table></div></section>}
    <section className="features" id="ozellikler"><div className="section-head"><span className="section-no">04</span><h2>Katalog kapsamı ve araştırma yaklaşımı</h2><p>plan.parts verileri ve emshcloud katalog kaynakları birlikte kullanılır; fiyat ve stok bilgisi ayrı fiyatlar.csv dosyasından eşleştirilir.</p></div>
      <div className="feature-grid"><article><span>01</span><h3>Şasi numarasıyla araç çözümleme</h3><p>17 haneli VIN'den marka, model, kasa ve motor bilgilerini çıkarır.</p></article><article><span>02</span><h3>OEM numarasıyla parça bulma</h3><p>Orijinal üretici numarasıyla katalog kayıtlarını getirir.</p></article><article><span>03</span><h3>Muadil parça önerisi</h3><p>OEM ve aftermarket numaralarıyla eşdeğer parçaları listeler.</p></article><article><span>04</span><h3>Araç kataloğu (emshcloud)</h3><p>Marka → model → motor seçimiyle araca uyan parçaları getirir.</p></article></div>
    </section>
    <section className="source-note-section" id="kaynak-notu"><div className="section-head"><span className="section-no">05</span><h2>Veri yaklaşımı ve sınırlar</h2><p>Katalog verileri plan.parts ve emshcloud kaynaklarından gelir; fiyat/stok bilgisi fiyatlar.csv ile eşleştirilir.</p></div>
      <div className="source-grid"><article><h3>Kaynak şeffaflığı</h3><p>Her sonuçta veri kaynağı ve sınıflandırma yöntemi gösterilir.</p></article><article><h3>Fiyat/stok eşleştirme</h3><p>Fiyat ve stok bilgisi fiyatlar.csv dosyasından parça numarası ile eşleştirilir.</p></article><article><h3>Uyumluluk doğrulama</h3><p>Uyumluluk kayıtları ayrı bir uçtan gelir; tek başına garanti değildir.</p></article></div>
    </section>
    <footer className="site-footer"><div><span>PARÇA ATLASI</span><p>Otomotiv parça araştırma platformu</p></div><div><span>VERİ KAYNAKLARI</span><p>plan.parts · emshcloud · fiyatlar.csv</p></div><div><span>SİPARİŞ</span><a href="/siparis-takibi">Sipariş takibi</a></div></footer>
  </main>;
}
