# Otoparçasan Ürün Verisi

Bu klasör, otoparcasan.com üzerinde yer alan oto yedek parça ürünlerinin
resim, açıklama ve uyumluluk (uygunluk) bilgilerini içerir.

## Kaynak
- Ürün verisi otohanem.com.tr API'sinden (otoparcasan.com kaynağı) çekilmiş ve
  normalize edilmiştir.
- Toplam ürün: 8460
- Kategori sayısı: 11

## Dosyalar
- `index.json` : kategori özeti ve dosya listesi
- `<kategori>.json` : ilgili kategorideki ürünler (JSON dizi)

## Ürün alanları
`id, name, category, brand, sku, price, oldPrice, stock, fitment, description,
features, image, imageRepresentative, gallery, featured, active, createdAt, updatedAt`

## Not
Tam otoparcasan kataloğu ~1.36 milyon üründür. Bu veri seti otohanem'de
listelenen 8460 ürünün tamamını kapsar (resim URL'leri image.otoparcasan.com
üzerindedir).
