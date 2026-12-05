# VIN / OEM Parça Kataloğu — Parça Atlası

VIN çözümleme, OEM parça arama, aftermarket muadil eşleştirme, araç uyumluluğu ve patlatılmış parça şemaları için bağımsız proje.

## Mevcut uygulama
- Next.js + TypeScript web uygulaması
- VIN biçim kontrolü (17 karakter; I/O/Q hariç)
- NHTSA vPIC üzerinden temel VIN çözümleme: `GET /api/vin?vin=...`
- plan.parts gerçek OEM / üretici parça numarası araması: `GET /api/parts?type=oe&query=...`
- Sağlayıcı hatalarını ve ham katalog verisini kaynağıyla döndüren sunucu API rotası
- Türkçe arayüz

## plan.parts bağlantısını etkinleştirme
1. https://plan.parts/ adresinden hesap açın ve API anahtarını alın.
2. Dağıtım ortamınızın sunucu Environment Variables bölümüne `PLAN_PARTS_API_KEY` ekleyin.
3. Yeniden dağıtım yapın.
4. `/api/parts?type=oe&query=58101-1RA00` ile test edin.

API anahtarı istemci tarafına konmaz ve Git'e commit edilmez. plan.parts token bazlı ücretlendirilir; ücretsiz kayıt kredisi tek seferliktir ve sorgular token tüketebilir.

## Diğer kataloglar
SoloCatalog, FAPI Catalog, Auto Sota ve TecAlliance değerlendirmeleri, entegrasyon engelleri ve sonraki adımlar `docs/catalog-provider-evaluation.md` dosyasındadır. Tam istek/yanıt şeması ve veri kullanım izni doğrulanmayan kaynaklar otomatik olarak devreye alınmaz.

## Yerel çalıştırma
Gereksinim: Node.js 22 veya üzeri.

```bash
npm install
npm run dev
```

Ardından http://localhost:3000 adresini açın.

## Veri doğruluğu ve güvenlik
- API anahtarlarını yalnızca sunucu ortam değişkenlerinde tutun.
- OEM, muadil, uyumluluk ve çizim sonuçları kaynak bilgisiyle sunulur.
- Bir parça arama sonucu tek başına belirli bir VIN'e uyumluluğu kanıtlamaz.
- Lisans ve son kullanıcıya gösterim hakları teyit edilmeden katalog verisi kalıcı olarak kopyalanmaz.
