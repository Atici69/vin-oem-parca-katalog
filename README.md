# VIN / OEM Parça Kataloğu

VIN çözümleme, OEM parça arama, aftermarket muadil eşleştirme, araç uyumluluğu ve patlatılmış parça şemaları için bağımsız proje.

## Mevcut uygulama

- Next.js + TypeScript web uygulaması
- VIN biçim kontrolü (17 karakter; I/O/Q hariç)
- NHTSA vPIC üzerinden gerçek VIN çözümleme: `GET /api/vin?vin=...`
- OEM / üretici numarası araması için sunucu rotası: `GET /api/parts?type=oe&query=...`
- Sağlayıcı bağımsız katalog adaptör sözleşmesi: `lib/catalog/provider.ts`
- Türkçe arayüz

> OEM API rotası ve adaptör sözleşmesi hazırdır; gerçek katalog sağlayıcısı henüz bağlanmamıştır. Sağlayıcı tanımlı değilse API 503 döndürür. Uydurma parça eşleşmesi gösterilmez.

## Veri kaynağı durumu

NHTSA vPIC ücretsiz temel VIN çözümleme kaynağıdır; tüm Avrupa/Türkiye araçlarında aynı kapsamı garanti etmez ve OEM parça kataloğu değildir.

TecAlliance / TecDoc resmî OneDB API dokümantasyonunda VIN/araç, OE numarası, parça numarası ve araç-parça bağlantısı sorgularını açıklıyor. API erişimi müşteri hesabı gerektirir. Fiyat, Türkiye kapsamı, veri gösterim ve saklama lisansı, çizim hakları ve sorgu kotası teyit edilmeden entegrasyon tamamlanmış sayılmaz. Ayrıntı: `docs/catalog-provider-evaluation.md`.

## Yerel çalıştırma

Gereksinim: Node.js 22 veya üzeri.

```bash
npm install
npm run dev
```

Ardından http://localhost:3000 adresini açın.

## Güvenlik ve doğruluk

- API anahtarlarını yalnızca sunucu ortam değişkenlerinde tutun; Git'e veya istemci koduna eklemeyin.
- `.env.example` yalnızca şablondur, gerçek sırları içermez.
- OEM, muadil, uyumluluk ve çizim sonuçları kaynak ve lisans doğrulaması olmadan sunulmaz.

## Yol haritası

1. VIN decoder adaptörleri ve normalize araç kimliği
2. TecAlliance erişim/kapsam teyidi ve gerçek adaptör
3. OEM numarası arama ve çapraz referans
4. Motor/şasi/üretim tarihi bazlı araç uyumluluğu
5. Patlatılmış parça çizimleri ve parça konumları
6. Yönetim paneli, önbellek, sorgu kotası ve denetim kayıtları
