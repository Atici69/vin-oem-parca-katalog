# Parça Atlası — katalog sağlayıcıları ve entegrasyon durumu

## Canlı kod entegrasyonu

### plan.parts — OEM / OE / IAM araması
- API tabanı: `https://cdn.plan.parts/api/v1`
- Kimlik doğrulama: `Authorization: Bearer <API key>`
- Parça arama: `GET /aftermarket/search?q=<number>&type=OEM|ART&lang=en&limit=60`
- OEM ve aftermarket çapraz referansları için `/aftermarket/analogs`; araç uyumluluğu için makale araç bağlantıları.
- Uygulamadaki ilk adaptör `PLAN_PARTS_API_KEY` tanımlandığında OEM ve üretici parça numarası aramasını çalıştırır. Sağlayıcının döndürdüğü ham veri korunur; tahmini alan eşlemesi yapılmaz.
- API token bazlıdır. Kayıt bonusu/ücretsiz tokenlar süreklilik arz eden ücretsiz kota değildir.
- plan.parts kendi açıklamasında kaynak verilerin üçüncü taraf sağlayıcılara ait olduğunu belirtiyor. Son kullanıcıya ticari sunum, kalıcı saklama ve önbellekleme hakları ayrıca doğrulanmalıdır.

## Diğer sağlayıcılar

### SoloCatalog
- API: https://solocatalog.com/api
- VIN/frame decode: `POST /api/v1/vin/decode`, gövde `{"vin":"...","lang":"tr"}`
- Sunucu tarafı Bearer API anahtarı gerekir.
- Hesap başına ilk 100 API isteği ücretsizdir; yenilenen aylık ücretsiz kota değildir.
- Hızlı katalog arama, diyagram, callout ve applicability işlemleri belgelenmiştir. Ancak hızlı `/api/v1/lookup` isteğinin tam istek/yanıt şeması doğrulanmadan parça arama adaptörü etkinleştirilmeyecektir.
- Kaynak: https://solocatalog.com/api

### FAPI Catalog
- OEM çapraz referans, araç uyumluluğu ve VIN uç noktaları bulunan ek sağlayıcı adayı.
- Deneme kredileri kalıcı ücretsiz kullanım anlamına gelmez.
- API sözleşmesi, endpoint şeması, kimlik doğrulama ve ticari gösterim koşulları doğrulanmadan canlı adaptör açılmayacak.
- OpenAPI: https://github.com/fapi-dev/catalog-openapi

### Auto Sota
- Ücretsiz web kataloğu olarak incelenebilir.
- Parça Atlası sunucusundan çağrılabilecek, belgelenmiş ve kullanım izni doğrulanmış bir API henüz tespit edilmedi. Bu nedenle otomatik veri çekme/scraping yapılmayacak.
- Web: https://autosota.com/

### TecAlliance / TecDoc
- Ticari katalog sağlayıcısı adayı.
- Türkiye kapsamı, VIN çözümleme, OE çapraz referans, patlatılmış çizim, saklama ve son kullanıcıya gösterim lisansı yazılı teyit gerektirir.
- Resmî doküman: https://developer.tecalliance.cn/en/introduction/index.html

## Güvenli entegrasyon kuralları
1. API anahtarları yalnızca sunucu ortam değişkenlerinde bulunur.
2. Sağlayıcı hatası, yetersiz token veya eşleşme bulunamaması sahte sonuç üretmez.
3. Ham sağlayıcı kayıtları kaynağı ile birlikte döndürülür; VIN ile kesin doğrulanmamış eşleşme uyumlu parça olarak etiketlenmez.
4. Diyagram ve görseller için ayrıca kullanım hakkı doğrulanır.
5. Sağlayıcı verisi herkese açık biçimde saklanmadan/önbelleğe alınmadan önce sözleşme kontrol edilir.

## Entegrasyon kontrol listesi
- [x] NHTSA vPIC temel VIN çözümleme
- [x] Sağlayıcı bağımsız parça arama API rotası
- [x] plan.parts gerçek OEM / article arama adaptörü
- [x] plan.parts kaynak ve token hata yönetimi
- [x] Sağlayıcı API anahtarı şablonları
- [ ] SoloCatalog VIN adaptörü ve doğrulanmış lookup şeması
- [ ] SoloCatalog diyagram/applicability adaptörü
- [ ] plan.parts araç uyumluluğu, analog ve diyagram uç noktaları
- [ ] FAPI Catalog adaptörü ve lisans kontrolü
- [ ] Auto Sota resmî API / entegrasyon izni teyidi
- [ ] TecAlliance sözleşme ve Türkiye kapsamı teyidi
- [ ] Birleşik sonuç kartları ve araç bazlı kesin uyumluluk etiketi
