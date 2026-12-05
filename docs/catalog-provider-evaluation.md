# Katalog sağlayıcısı değerlendirmesi

## Ön değerlendirme: TecAlliance / TecDoc

Resmî TecAlliance OneDB API dokümantasyonu VIN/araç kimliği, OE numarası, üretici parça numarası ve araç-parça bağlantısı sorgularını tanımlıyor.

Kaynaklar:
- https://developer.tecalliance.cn/en/introduction/index.html
- https://developer.tecalliance.cn/en/tecdoc-api/use-case/part-search-request-for-vehicle-filter/index.html
- https://www.tecalliance.net/products?solution=catalogue-ecommerce

OneDB API dokümantasyonu erişim için TecAlliance müşterisi olunmasını şart koşuyor. Fiyat, Türkiye kapsamı, VIN çözümleme kapsamı, OE verisi, çizim lisansı, kota ve saklama/gösterim hakları yazılı olarak teyit edilmelidir.

## Sağlayıcıya sorulacaklar

1. Türkiye araç parkı için VIN ile kesin varyant bulma kapsamı nedir?
2. OE arama ve OE -> aftermarket çapraz referans verisi pakete dahil mi?
3. Uyumluluk motor kodu, üretim tarihi, kasa ve donanım seviyesinde veriliyor mu?
4. Patlatılmış parça çizimleri ve görseller için ayrı lisans gerekiyor mu?
5. Test ortamı, aylık ücret, sorgu kotası ve aşım bedeli nedir?
6. Önbelleğe alma, yerel saklama ve son kullanıcıya gösterme hakları nelerdir?
7. Türkiye dili ve bölgesel kapsam destekleniyor mu?

## Entegrasyon kuralı

Uygulama sağlayıcıdan bağımsız CatalogProvider arayüzü kullanır. Sağlayıcı yapılandırılmamışsa API 503 CATALOG_PROVIDER_NOT_CONFIGURED döndürür; örnek veya tahmini parça sonucu üretmez.

## Durum
- [x] VIN decoder: NHTSA vPIC
- [x] OEM/ürün numarası API rotası
- [x] Sağlayıcı adaptör arayüzü
- [ ] TecAlliance ticari erişim ve kapsam teyidi
- [ ] Gerçek TecAlliance adaptörü ve kimlik doğrulama
- [ ] OE çapraz referans ve araç uyumluluğu
- [ ] Çizim/görsel lisansının teyidi

## Lisans için kritik not

TecAlliance'ın müşteri sözleşmesi SSS sayfası, satış platformlarında / pazaryerlerinde veri kullanımının mevcut lisansın kapsamına bağlı olduğunu ve platformun önceden TecAlliance ile değerlendirilmesi gerektiğini belirtiyor. Web servis verisini önbelleğe alma da genel ve sınırsız bir hak değil; süre, veri türü ve kullanım amacı sözleşmeye göre sınırlandırılabiliyor. Bu nedenle Parça Atlası'nın herkese açık katalog/arama sitesi olarak işletilmesi ve verinin saklanması için yazılı izin alınmadan canlı entegrasyon açılmayacak.

Kaynak: https://www.tecalliance.net/our-customer-contracts-faqs
