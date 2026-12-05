# Parça Atlası — VIN / OEM / Muadil Parça Kataloğu

Bağımsız otomotiv parça araştırma uygulaması. Rafımda ve Araç Teşhis Platformu projelerinden ayrıdır.

## Aktif entegrasyonlar

- **Parça kaynağı (emshcloud):** `EMSHCLOUD_API_KEY` tanımlıysa OEM araması (`/v1/oem`), parça numarası araması (`/v1/ara`) ve muadil parça araması emshcloud Katalog API'sinden yapılır. Muadil araması önce numarayı OEM olarak dener, sonuç yoksa parçayı bulup `/v1/parca-muadil` eskiyen/yeni zincirini getirir. emshcloud yanıtı fiyat/stok içermez; fiyat ve stok `fiyatlar.csv` listesinden eşleştirilir. Anahtar yoksa plan.parts yedeği kullanılır.

- **VIN çözümleme:** NHTSA vPIC (`GET /api/vin?vin=...`).
Ücretsizdir; ABD pazarı ve üretici bildirimi kapsamı nedeniyle tüm dünya araçlarında aynı ayrıntı beklenmemelidir.
- **OEM / aftermarket arama:** plan.parts Aftermarket Search (`GET /api/parts?type=oe|article&query=...`).
- **Marka kataloğu:** `GET /api/catalog?op=brands` — sağlayıcı dokümanında 708 marka; 1 token.
- **Araç / K-Type arama:** `GET /api/catalog?op=vehicles&brand=VW&model=Golf&year=2002` — 1 token.
- **OEM çapraz referans / muadiller:** `GET /api/catalog?op=analogs&article=58101-1RA00&brand=HYUNDAI` — 2 tokens.
- **Parça araç uygulamaları:** `GET /api/catalog?op=fitment&art_id=1043452` — 2 tokens.
- **VAG VIN kataloğu:** `GET
/api/catalog?op=vag-vin&vin=...` — 50 tokens; VW, Audi, Škoda, SEAT, Porsche katalog kapsamı.
- **Toyota / Lexus VIN kataloğu:** `GET /api/catalog?op=toyota-vin&vin=...` — 50 tokens.
- **OEM katalog VIN oturumu (beta):** `GET /api/oem?action=start&vin=...`; oturum durumu, ağaç, düğüm yükleme ve sonuç uçları `/api/oem` üzerinden.
VIN çözümü 200 tokens; başarılı düğüm yüklemesi 20 tokens/düğüm.

## Güvenlik ve maliyet

1. `PLAN_PARTS_API_KEY` yalnızca Vercel/hosting sunucu Environment Variables alanında tutulur. Tarayıcıya veya Git'e konmaz.
2. plan.parts ücretlendirmesi token bazlıdır. Uygulama maliyetli VIN/şema isteklerini kullanıcı başlatmadan otomatik çağırmaz.
3. plan.parts dokümanındaki başarılı istek maliyetleri değişebilir; canlı dokümanı kontrol edin: https://cdn.plan.parts/docs
4. Sağlayıcı verileri kaynağı korunarak sunulur. Bir OEM arama sonucu tek başına VIN'e uyumluluk kanıtı değildir.
5.
Katalog görselleri, çizimler ve kayıtlar için son kullanıcıya gösterim ve ticari kullanım izinleri sağlayıcının şartlarına göre ayrıca doğrulanmalıdır.

## Yayınlama

Vercel projesine `PLAN_PARTS_API_KEY` Environment Variable olarak ekleyin ve yeni deployment oluşturun.
Parçaların emshcloud'dan gelmesi için `EMSHCLOUD_API_KEY` de aynı yere eklenmelidir; tanımlı değilse arama plan.parts yedeğine döner.
GitHub Actions CI lint/build denetimi yapar; canlı API erişimini ayrıca test etmek gerekir.

## Yerel geliştirme

Gereksinim: Node.js 22 veya üzeri.

```bash
npm install
npm run dev
```

Ardından http://localhost:3000 adresini açın.
