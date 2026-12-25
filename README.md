# Toprak ve Deniz

Deniz kenarında bir çiftlikte geçen 3B tarım, hayvancılık ve balıkçılık simülasyonu. Opus 5.6 demosu. Ticari değildir.
*A 3D farming, herding and fishing sim on a seaside farm. An Opus 5.6 demo. Non-commercial.*

## Siteye koyma / Hosting

`dist/toprak-ve-deniz.html` tek dosyadır: motor, shader'lar, modeller ve sesler içindedir, başka hiçbir yere istek atmaz. Dosyayı sitene yükle ve bağlantı ver ya da tam ekran bir `<iframe allow="autoplay; fullscreen">` içinde göster. WebGL 2 gerekir.
*`dist/toprak-ve-deniz.html` is a single self-contained file. Upload it and link to it, or embed it in an iframe. Needs WebGL 2.*

## Kontroller / Controls

| | Klavye ve fare | Dokunmatik |
|---|---|---|
| Yürü / koş | WASD veya oklar / Shift | Sol çubuk, uca itince koşar |
| Kamera | Fareyle sürükle, tekerlek | Sağda sürükle, iki parmakla yakınlaştır |
| İş yap | Boşluk veya sol tık, basılı tut | Büyük düğme |
| Etkileşim | E | Küçük düğme |
| Ye, iç | F | Acıkınca çıkan düğme ya da çantada "Ye" |
| Alet | 1-8, Q / R | Alet kuşağı |
| Paneller | I envanter, H hayvanlar, C takvim, J günlük, Esc duraklat | Üstteki düğmeler |

## Geliştirme / Development

```sh
npm install
npm test            # simülasyon, balıkçılık, hareket, arayüz ve ses testleri
npm run build       # dist/toprak-ve-deniz.html
node tests/balance.mjs          # dört zorlukta bir yıllık denge tablosu
node dev/play.mjs               # derlenmiş oyunu tarayıcıda dener, dev/out/play içine görüntü yazar
node dev/play.mjs --scenes v31       # kayıt yerleri, yedek, gösterge, orman kamerası
node dev/upgrade.mjs eski.html       # eski sürüm kaydı + dosyaya indir / geri yükle
node dev/audio-guard.mjs             # ses kesintisi bekçisi; audio-load / audio-headroom: ses yükü ölçümü
node dev/play.mjs --scenes regress   # girdi, uyarlanır kalite, kayıt ve ölüm akışı denetimleri
node dev/play.mjs --scenes monkey    # rastgele oynayan denetçi
node dev/eat.mjs                     # yemek ve pişirme akışı, dört ekran boyunda
```

- `src/sim`: saf JavaScript simülasyon çekirdeği (tarayıcı gerekmez)
- `src/assets`: her asset ayrı modül (gökyüzü, deniz, arazi, bitkiler, ekinler, yapılar, hayvanlar, çiftçi, balıkçılık, hava, son işlem)
- `src/audio`: kodla üretilen doğa sesleri
- `src/ui`: arayüz (TR/EN)
- `src/game`, `src/main.js`: oynanış ve birleştirme
- `CONTRACT.md`: modüller arası sözleşme

## Sürümler / Changelog

**v3.1**
- Kesik ses: ses grafiği hafifletildi (aynı sahnede işlem yükü 65-79'dan 37-43 ms/sn'ye indi), dokunmatik cihazda ses tamponu 60 ms'ye çıktı, sesler oyundan önce yükleme ekranında üretiliyor. Yaprak hışırtısının kendisi de saniyede dört kez kesiliyordu; artık sürekli.
- Bekçi: ses yine de kesilirse oyun bunu ölçüp "Kesintisiz ses" kipine geçer (Ayarlar'dan elle de açılır). Panel açıkken uygulamadan çıkıp dönünce sesin susup kalması düzeldi.
- Üç kayıt yeri; kaydı dosyaya indirme, metin olarak kopyalama, dosyadan ya da metinden geri yükleme. Eski kayıt 1. yerde durur.
- Ayarlar'da kare/sn göstergesi: kare sayısı, en uzun kare, kalite, ses kesintisi.
- Ormanda çiftçinin önüne gelen gövde ve yapraklar eriyerek açılır.

*v3.1: steadier sound on phones (about 40% less audio work, larger buffer on touch devices, sounds prepared while loading, gapless leaf rustle, an automatic "Steady sound" fallback), three save slots with file or text backups, an optional frame rate readout, and trees that dissolve when they hide the farmer.*

**v3**
- Yemek artık başı ve sonu görünen bir iş: panel kapanır, çiftçi lokma lokma yer, halka dolar, bitince kazanılan tokluk yazar. Yürürsen yarım kalır, yiyecek harcanmaz.
- Acıkınca ya da susayınca ekranda tek dokunuşluk düğme çıkar (klavyede F).
- Yemek pişirmenin ilerleme çubuğu ve sonunda "Şimdi ye" düğmesi var.
- Telefonda bildirimler artık açık panelin arkasında kalmıyor. Tokken "Yer kalmadı" yerine "Karnın tok" yazıyor.

*v3: eating is now a visible action with a start and an end, a one-tap eat button when hungry (F on keyboard), cooking progress with "Eat now", and notices are no longer hidden behind panels on phones.*

**v2**
- Fare: sol tuşu basılı tutmak işi sürdürür; kamerayı sürüklemek artık olta atmaz, balığı ürkütmez.
- Hayvan bakımı ve satış panelden uzaktan yapılamaz; ağıla, kümese ya da pazara gitmek gerekir.
- Basılı tutunca yalnız aynı iş sürer, alet kendiliğinden değişmez. Boşalan yemlik, başındaki keçiyi sevmekten önce gelir.
- Yavaş cihazda düşürülen görüntü kalitesi başka bir ayar değişince geri açılmaz; 30 kare/sn sınırı olan telefonda görüntü boşuna düşmez.
- Fırtına daha aydınlık; ilk işler listesi boş başlar; "bugün" özeti kayıttan sonra da doğru.

*v2: hold-to-work with the mouse, camera drag no longer casts the rod, animal care and sales need you to be there, holding only repeats the same job, adaptive quality fixes, brighter storms, corrected task list and daily summary.*

**v1**: ilk sürüm / first release.

## Lisans / License

Üçüncü taraf shader'lar `LICENSES.md` içinde. Deniz ve bulut shader'ları CC BY-NC-SA 3.0 kaynaklardan uyarlandığı için bu iki modül aynı lisansla paylaşılır; oyunu ticari amaçla kullanma.
*Third-party shaders are listed in `LICENSES.md`. The sea and cloud shaders derive from CC BY-NC-SA 3.0 works, so those modules carry the same license. Do not use the game commercially.*
