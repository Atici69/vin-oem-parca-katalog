# VIN / OEM Parça Kataloğu

VIN çözümleme, OEM parça arama, aftermarket muadil eşleştirme, araç uyumluluğu ve patlatılmış parça şemaları için bağımsız proje.

## İlk çalışan dilim

- Next.js + TypeScript web uygulaması
- VIN biçim kontrolü (17 karakter; I/O/Q hariç)
- Gerçek VIN çözümleme isteği: NHTSA vPIC `DecodeVinValuesExtended` servisi
- VIN API rotası: `GET /api/vin?vin=...`
- Türkçe arayüz

> NHTSA vPIC VIN çözümleme servisi ücretsiz bir başlangıç kaynağıdır; tüm Avrupa/Türkiye araçlarında aynı kapsamı garanti etmez. VIN çözümleme sonucu, tek başına parça uyumluluğu anlamına gelmez.

## Yerel çalıştırma

Gereksinim: Node.js 22 veya üzeri.

```bash
npm install
npm run dev
```

Ardından http://localhost:3000 adresini açın.

## Veri doğruluğu ve lisans

OEM numaraları, muadil ürünler, araç uyumluluk tabloları ve patlatılmış parça çizimleri için lisanslı/izinli katalog sağlayıcısı gerekir. Sağlayıcı entegrasyonu doğrulanmadan bu alanlarda örnek eşleşme gerçek veri gibi gösterilmez. Veri yoksa açıkça “katalog verisi bulunamadı” denir.

API anahtarlarını yalnızca sunucu ortam değişkenlerinde tutun; Git'e veya istemci koduna eklemeyin. `.env.example` şablondur, gerçek sırları içermez.

## Yol haritası

1. VIN decoder adaptörleri ve normalize araç kimliği
2. OEM katalog sağlayıcısı adaptör katmanı
3. OEM numarası arama ve çapraz referans
4. Motor/şasi/üretim tarihi bazlı araç uyumluluğu
5. Patlatılmış parça çizimleri ve parça konumları
6. Yönetim paneli, önbellek, sorgu kotası ve denetim kayıtları

## Veri kaynağı politikası

Her sonuç kaynak ve güven düzeyiyle işaretlenir. Kaynağı olmayan OEM, muadil veya uyumluluk verisi üretilmez.
