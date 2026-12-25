// Arayüz metinleri (TR/EN). Saf JS. t(anahtar, {param}); bulunamayan anahtar kendini döndürür.
// Küçük harfle {item}: cümle içi ad, büyük harfle {Item}: cümle başı ad.
import { ITEMS, CROPS, FRUIT_TREES, FISH, TOOLS, SEASONS, WEATHER, ANIMALS } from '../shared/data.js';

export const tr = {
  // Olaylar
  'e.day': '{day}. gün başladı',
  'e.season': '{Season} geldi',
  'e.weather': 'Hava döndü: {weather}',
  'e.hardshipStart': 'Zor günler başladı', 'e.hardshipEnd': 'Zor günler geçti',
  'e.frostWarning': 'Bu gece don var. Ekinlerini ört.',
  'e.stormWarning': 'Fırtına yaklaşıyor. İskeleden uzak dur.',
  'e.tilled': 'Toprak ekime hazır',
  'e.swing': 'Bir vuruş daha', 'e.watered': 'Toprağı suladın',
  'e.planted': '{Crop} ektin', 'e.fertilized': 'Toprağı gübreledin', 'e.weeded': 'Yabani otları ayıkladın', 'e.weeded.cleared': 'Kuru ekini söktün',
  'e.cropRipe': '{Crop} olgunlaştı', 'e.cropWilt': '{Crop} soluyor, su ver', 'e.cropDead': '{Crop} kurudu',
  'e.harvested': '{amount} {item} topladın',
  'e.pestStart': 'Ekine böcek indi: {crop}', 'e.pestTreated': 'Böcekleri temizledin', 'e.covered': 'Ekinin üstünü örttün', 'e.covered.off': 'Örtüyü kaldırdın', 'e.covered.blown': 'Rüzgâr bir örtüyü uçurdu',
  'e.treePlanted': '{Tree} fidanı diktin', 'e.fruitRipe': '{Tree} toplanmaya hazır', 'e.treeHit': 'Baltayı vurdun', 'e.treeFelled': 'Ağacı devirdin', 'e.woodSplit': '{amount} odun kırdın',
  'e.fed': 'Yemliği doldurdun', 'e.watersFilled': 'Suluğu doldurdun', 'e.cleaned': '{PenAcc} temizledin',
  'e.milked': '{amount} süt sağdın', 'e.eggsCollected': '{amount} yumurta topladın', 'e.petted': '{name} keyiflendi',
  'e.animalHungry': 'Hayvanların aç', 'e.animalHungry.name': '{name} aç', 'e.animalSick': '{name} hastalandı', 'e.animalTreated': '{name} ilacını aldı', 'e.animalDied': '{name} öldü',
  'e.animalBorn': '{name} doğdu', 'e.animalGrown': '{name} büyüdü', 'e.eggLaid': 'Kümeste yeni yumurta var',
  'e.bought': '{amount} {item} aldın', 'e.bought.animal': '{name} çiftliğine katıldı', 'e.sold': '{amount} {item} sattın: +{money} akçe', 'e.sold.animal': '{name} satıldı: +{money} akçe',
  'e.cooked': '{amount} {item} pişirdin', 'e.ate': 'Yedin: {item}. Tokluk +{gain}', 'e.ate.plain': 'Yedin: {item}', 'e.ate.drink': 'İçtin: {item}', 'e.mealStopped': 'Yemeği yarım bıraktın', 'e.drank': 'Su içtin', 'e.slept': 'Uyandın', 'e.rested': 'Biraz dinlendin',
  'e.stoveLit': 'Sobayı yaktın', 'e.stoveOut': 'Soba söndü',
  'e.toolDull': '{Tool} köreldi. Bileği taşında bile.', 'e.toolSharpened': '{Tool} bilendi', 'e.canEmpty': 'Kova boşaldı. Kuyudan doldur.', 'e.canFilled': 'Kovayı doldurdun',
  'e.fishCaught': '{amount} {item} tuttun', 'e.baitFound': '{amount} solucan buldun', 'e.composted': 'Gübreyi yanmaya bıraktın', 'e.composted.ready': 'Gübre yandı, yığından alabilirsin', 'e.composted.collect': 'Yanmış gübreyi aldın',
  'e.fishLost': 'Balık kaçtı', 'e.animalHungry.water': '{name} susuz kaldı', 'e.animalTreated.self': '{name} iyileşti', 'e.treeFelled.wood': 'Ağacı devirdin: {amount} odun', 'e.slept.early': 'Uykun bölündü',
  'e.needLow': 'Kendine dikkat et', 'e.needCritical': 'Dayanacak gücün kalmadı', 'e.collapsed': 'Yığılıp kaldın', 'e.died': 'Hayatını kaybettin',
  'nl.health': 'Canın azaldı', 'nl.stamina': 'Yoruldun. Biraz dinlen.', 'nl.sleep': 'Uykun geldi', 'nl.food': 'Acıktın', 'nl.water': 'Susadın', 'nl.warmth': 'Üşüyorsun',
  'nc.health': 'Canın tehlikede', 'nc.stamina': 'Gücün tükendi. Otur, dinlen.', 'nc.sleep': 'Ayakta uyuyorsun. Yatağına git.', 'nc.food': 'Açlıktan bitkinsin. Bir şey ye.', 'nc.water': 'Çok susuz kaldın. Kuyuya git.', 'nc.warmth': 'Donuyorsun. Eve gir, sobayı yak.',
  'hs.drought': 'Kuraklık başladı. Toprak çabuk kuruyacak.', 'hs.frost': 'Don başladı. Ekinlerini ört, odun biriktir.', 'hs.storm': 'Deniz kabardı. Kıyıda dikkatli ol.', 'hs.pest': 'Tarlaya böcek indi. Ekinlerini yokla.', 'hs.disease': 'Yörede hayvan hastalığı var. Ağılı temiz tut.',
  'he.drought': 'Kuraklık geçti', 'he.frost': 'Don çözüldü', 'he.storm': 'Deniz duruldu', 'he.pest': 'Böcekler çekildi', 'he.disease': 'Hayvan hastalığı geçti',
  'hb.drought': 'Kuraklık', 'hb.frost': 'Don', 'hb.storm': 'Fırtına', 'hb.pest': 'Böcek', 'hb.disease': 'Hastalık',

  // Neden olmadı
  'r.noStamina': 'Çok yorgunsun. Önce dinlen.', 'r.noItem': 'Gereken malzeme sende yok.', 'r.noMoney': 'Akçen yetmiyor.', 'r.noWater': 'Kova boş. Kuyudan doldur.',
  'r.wrongSeason': 'Bu mevsimde ekilmez.', 'r.notTilled': 'Önce toprağı çapala.', 'r.occupied': 'Burası dolu.', 'r.notRipe': 'Daha olgunlaşmadı.', 'r.nothing': 'Burada yapacak iş yok.',
  'r.tooHard': 'Toprak çok sert. Önce sula.', 'r.toolBroken': 'Aletin çok kör. Bileği taşında bile.', 'r.full': 'Yer kalmadı.', 'r.alreadyDone': 'Bu iş zaten yapılmış.', 'r.notReady': 'Daha hazır değil.',
  'r.sick': 'Hayvan hasta. Önce ilaç ver.', 'r.tooYoung': 'Daha çok küçük.', 'r.noAnimals': 'Burada hayvan yok.', 'r.noWood': 'Odunun yok. Baltayla ağaç kes.', 'r.marketClosed': 'Pazar kapalı.',
  'r.notTired': 'Uykun yok.', 'r.notHungry': 'Karnın tok.', 'r.farGoat': 'Bunun için keçi ağılına git.', 'r.farCoop': 'Bunun için kümes avlusuna git.', 'r.farMarket': 'Satmak için pazara git.', 'r.farHouse': 'Bunun için eve gir.', 'r.invalid': 'Bunu şimdi yapamazsın.', 'r.invalidSpot': 'Buradan olta atılmaz. Kıyıda ya da iskelede denize dön.', 'r.dead': 'Artık çok geç.',

  // Eylemler
  'v.till': 'Toprağı çapala', 'v.water': 'Sula', 'v.plant': '{Item} ek', 'v.fertilize': 'Gübrele', 'v.weed': 'Yabani otu ayıkla', 'v.harvest': '{Item} topla', 'v.clear': 'Kuru ekini sök',
  'v.soap': 'Sabunlu su sık', 'v.cover': 'Ekini ört', 'v.uncover': 'Örtüyü kaldır', 'v.plantTree': '{Item} dik', 'v.waterTree': 'Ağacı sula', 'v.pickTree': '{Item} topla', 'v.chop': 'Ağacı kes', 'v.digBait': 'Solucan ara',
  'v.fillCan': 'Kovayı doldur', 'v.eat': 'Yiyorsun: {item}', 'v.eat.drink': 'İçiyorsun: {item}', 'v.drink': 'Su iç', 'v.feed': 'Yem ver', 'v.fillWater': 'Suluğu doldur', 'v.clean': 'Yeri temizle', 'v.collectEggs': 'Yumurtaları topla', 'v.milk': 'Sütünü sağ', 'v.pet': 'Sev', 'v.treat': 'İlacını ver',
  'v.enterHouse': 'Eve gir', 'v.market': 'Pazara bak', 'v.sharpen': 'Aletini bile', 'v.chest': 'Sandığı aç', 'v.compost': 'Gübreyi yığına at', 'v.sit': 'Otur, dinlen', 'v.sit.resting': 'Dinleniyorsun. Kalkmak için yürü.', 'v.cast.charge': 'Bırakınca olta gider', 'v.cast': 'Oltayı at', 'v.strike': 'Çek!', 'v.reel': 'Misinayı sar', 'v.light': 'Sobayı yak',
  'v.something': 'Yap', 'v.noItem': 'Topla',

  // Menü
  'menu.new': 'Yeni çiftlik', 'menu.continue': 'Devam et', 'menu.settings': 'Ayarlar', 'menu.how': 'Nasıl oynanır', 'menu.credits': 'Künye', 'menu.saves': 'Kayıtlar', 'menu.demo': 'Opus 5.6 demosu', 'menu.nav': 'Ana menü',
  'menu.save': '{farm}, {day}. gün, {season}', 'lang.pick': 'Dil',
  'g.close': 'Kapat', 'g.back': 'Geri', 'g.next': 'İleri', 'g.yes': 'Evet', 'g.no': 'Hayır', 'g.cancel': 'Vazgeç', 'g.less': 'Azalt', 'g.more': 'Artır', 'g.all': 'Hepsi', 'g.akce': 'akçe',
  'g.goat': 'Keçi', 'g.chicken': 'Tavuk', 'g.day': '{n} gün', 'g.min': '{n} dk', 'g.hour': '{n} saat', 'g.kg': '{n} kg',

  // Yeni oyun
  'new.title': 'Yeni çiftlik', 'new.level': 'Mevsimler ne kadar sert olsun?', 'new.custom': 'Kendin ayarla',
  'lv.0': 'Kapalı', 'lv.1': 'Hafif', 'lv.2': 'Sert', 'lv.3': 'Çok sert',
  'new.needs': 'Acıkma ve yorulma hızı', 'new.needs.0': 'Yavaş', 'new.needs.1': 'Olağan', 'new.needs.2': 'Hızlı', 'new.needs.3': 'Çok hızlı',
  'new.permadeath': 'Kalıcı ölüm', 'new.permadeathHelp': 'Canın biterse çiftlik biter, kayıt silinir.',
  'new.farm': 'Çiftliğini kur', 'new.name': 'Çiftliğin adı', 'new.namePh': 'Toprak ve Deniz', 'new.look': 'Çiftçi', 'new.look.n': '{n}. çiftçi', 'new.season': 'Başlangıç mevsimi',
  'new.dayLen': 'Bir gün kaç dakika sürsün?', 'new.seasonLen': 'Bir mevsim kaç gün sürsün?', 'new.animals': 'Başlangıçta hayvanlar', 'new.animals.none': 'Yok', 'new.animals.few': 'Birkaç', 'new.animals.herd': 'Sürü',
  'new.animalsHelp.none': 'Hayvanlarını pazardan alırsın.', 'new.animalsHelp.few': '2 keçi, 4 tavuk.', 'new.animalsHelp.herd': '5 keçi, 9 tavuk, bir horoz.',
  'new.money': 'Başlangıç parası', 'new.start': 'Çiftliğe git', 'new.slot': 'Kayıt yeri', 'new.overwrite': 'Bu yerdeki çiftlik ({farm}, {day}. gün) silinir.',
  'sv.title': 'Kayıtlar', 'sv.empty': 'Boş', 'sv.line': '{day}. gün, {season}, {money} akçe', 'sv.when': 'Son kayıt: {when}', 'sv.now': 'Şu an bunu oynuyorsun', 'sv.open': 'Aç', 'sv.file': 'Dosyaya indir', 'sv.copy': 'Metin olarak kopyala', 'sv.del': 'Sil', 'sv.delSure': 'Silinsin mi? Yine dokun', 'sv.deleted': 'Kayıt silindi',
  'sv.filed': 'Yedek dosyası hazır', 'sv.notFiled': 'Dosya verilemedi. Metin olarak kopyalamayı dene.', 'sv.copied': 'Yedek metni kopyalandı. Bir nota ya da mesaja yapıştırıp sakla.', 'sv.copyHand': 'Bu metnin tamamını seçip kopyala:',
  'sv.back': 'Yedekten geri yükle', 'sv.backHelp': 'Yedek, ilk boş kayıt yerine konur. Oynadığın çiftlik değişmez.', 'sv.pick': 'Dosya seç', 'sv.paste': 'Metin yapıştır', 'sv.pasteHere': 'Kopyaladığın yedek metnini buraya yapıştır', 'sv.load': 'Geri yükle', 'sv.loaded': 'Yedek {n}. yere kondu', 'sv.bad': 'Bu bir Toprak ve Deniz yedeği değil ya da eksik.', 'sv.full': 'Üç yer de dolu. Önce birini sil.', 'sv.noStore': 'Tarayıcı kaydetmeye izin vermiyor. Gizli sekmede olabilirsin.',
  'sv.where': 'Kayıtlar yalnız bu tarayıcıda durur. Başka telefona geçmeden ya da tarayıcı verisini silmeden önce yedek al.',

  // Oyun içi
  'hud.needs': 'İhtiyaçlar', 'hud.dayLine': '{day}. gün, {season}', 'hud.bag': 'Çanta', 'hud.menu': 'Duraklat', 'hud.money': 'Para', 'hud.forecast': 'Tahmin', 'hud.tools': 'Aletler', 'hud.seeds': 'Ne ekeceksin?', 'hud.saved': 'Kaydedildi',
  'hud.use': 'Kullan', 'hud.interact': 'Etkileş', 'hud.seedsNone': 'Çantanda tohum yok. Pazardan al.', 'hud.wrongSeason': 'mevsimi değil', 'hud.keyUse': 'Boşluk',
  'fish.wait': 'Şamandırayı izle', 'fish.strike': 'Şimdi çek!', 'fish.hold': 'Basılı tut, sar', 'fish.release': 'Bırak, misina gerildi', 'fish.nibble': 'Yokluyor, bekle', 'fish.line': 'Balığa kalan',
 

  // Çanta
  'inv.title': 'Çanta', 'hud.eat': 'Acıktın. Ye: {item}', 'hud.noFood': 'Acıktın. Yiyeceğin yok, pazardan ekmek al', 'hud.drink': 'Susadın. İç: {item}', 'hud.toWell': 'Susadın. Kuyudan su iç', 'hs.cooking': 'Pişiyor: {item}', 'hs.ready': 'Hazır: {amount} {item}', 'hs.eatNow': 'Şimdi ye', 'hs.keep': 'Çantaya koy', 'inv.empty': 'Çantan boş. Tarladan topla, denizden tut ya da pazardan al.', 'inv.eat': 'Ye', 'inv.drink': 'İç', 'inv.pick': 'Bir şeye dokun, ne işe yaradığını gör.', 'inv.sellAt': 'Pazarda {n} akçe', 'inv.plant': 'Ekmek için seç', 'inv.use': 'Kullanmak için seç', 'inv.tools': 'Aletler', 'inv.sharp': 'Keskin', 'inv.worn': 'Körelmiş', 'inv.blunt': 'Çok kör', 'inv.waterLeft': 'Su: {n}/{max}',
  'cat.crop': 'Sebze', 'cat.fruit': 'Meyve', 'cat.fish': 'Balık', 'cat.animal': 'Süt ve yumurta', 'cat.food': 'Yemek', 'cat.seed': 'Tohum', 'cat.sapling': 'Fidan', 'cat.feed': 'Yem', 'cat.supply': 'Malzeme',
  'use.egg': 'Menemene girer.', 'use.fish': 'Izgarada pişir ya da pazarda sat.', 'use.hay': 'Keçi yemliğine koy.', 'use.grain': 'Tavuk ve keçi yer.', 'use.manure': 'Yığına at ya da beli alıp tarlaya ver.', 'use.compost': 'Belle tarlaya ver, toprak beslenir.', 'use.wood': 'Soba ve yemek için.', 'use.cover': 'Don gecelerinde ekinin üstüne ört.', 'use.medicine': 'Hasta hayvanın yanına git, ver.', 'use.soap': 'Böcekli ekine sık.', 'use.bait': 'Oltana takılır, balık daha çabuk gelir.', 'use.seed': 'Ekim zamanı: {seasons}', 'use.sapling': 'Meyve zamanı: {seasons}. Bahçede ağaç yerine dik.',

  // Pazar
  'mk.title': 'Pazar', 'mk.buy': 'Al', 'mk.sell': 'Sat', 'mk.animals': 'Hayvan', 'mk.closed': 'Pazar şimdi kapalı. Her gün {from} ile {to} arasında açık.', 'mk.per': '{n}/{unit}', 'mk.have': 'Sende: {n}', 'mk.nothing': 'Satacak bir şeyin yok.', 'mk.qty': 'Miktar', 'mk.up': 'Fiyatı yüksek', 'mk.down': 'Fiyatı düşük', 'mk.flat': 'Fiyatı olağan',
  'mk.young.goat': 'Oğlak', 'mk.young.chicken': 'Civciv', 'mk.f.goat': 'Dişi keçi', 'mk.m.goat': 'Teke', 'mk.f.chicken': 'Tavuk', 'mk.m.chicken': 'Horoz', 'mk.adultHelp.goat': 'Dişisi süt verir.', 'mk.adultHelp.chicken': 'Tavuk yumurtlar.', 'mk.youngHelp': '{n} günde büyür.', 'mk.space': 'Yer: {n}/{max}', 'mk.sexF': 'Dişi', 'mk.sexM': 'Erkek', 'mk.sellAnimals': 'Hayvan sat', 'mk.buyAnimals': 'Hayvan al', 'mk.noAnimals': 'Satacak hayvanın yok.', 'mk.season': 'Şimdi ekilir', 'mk.offSeason': 'Ekim zamanı: {seasons}',
  'mk.sellSure': 'Emin misin?', 'mk.fair': 'Bugün büyük pazar kuruldu. Malın daha iyi fiyata gider.',

  // Ev
  'hs.title': 'Ev', 'hs.sleep': 'Uyu', 'hs.sleepHelp': '{time} gibi uyanırsın.', 'hs.sleepBtn': 'Yat', 'hs.nap': 'Kestir', 'hs.morning': 'Sabaha kadar', 'hs.hours': 'Kaç saat?', 'hs.stove': 'Soba', 'hs.stoveOn': 'Yanıyor, {n} daha dayanır.', 'hs.stoveOff': 'Sönük. Yakınca ev ısınır.', 'hs.light': 'Yak', 'hs.addWood': 'Odun at', 'hs.woodCost': '1 odun', 'hs.rest': 'Dinlen', 'hs.restHelp': 'Gücünü biraz toplarsın.', 'hs.cook': 'Yemek pişir', 'hs.cookBtn': 'Pişir', 'hs.missing': 'Eksik: {list}', 'hs.today': 'Bugün', 'hs.todayNone': 'Bugün daha bir iş görmedin.', 'hs.anyFish': 'balık', 'hs.gives': '{n} porsiyon, {time}',
  'st.harvested': 'Hasat', 'st.fish': 'Balık', 'st.eggs': 'Yumurta', 'st.milk': 'Süt', 'st.wood': 'Odun', 'st.earned': 'Kazanç', 'st.spent': 'Harcama', 'st.days': 'Gün',

  // Hayvanlar
  'an.title': 'Hayvanlar', 'an.far': 'Bakım için yanlarına git: yem, su, temizlik ve sağım elle yapılır.', 'an.goats': 'Keçi ağılı', 'an.chickens': 'Kümes', 'an.none.goat': 'Keçin yok. Pazardan alabilirsin.', 'an.none.chicken': 'Tavuğun yok. Pazardan alabilirsin.', 'an.feed': 'Yemlik', 'an.water': 'Suluk', 'an.dirt': 'Temizlik', 'an.eggs': 'Folluk: {n} yumurta',
  'an.doFeed': 'Yem ver', 'an.doWater': 'Su koy', 'an.doClean': 'Temizle', 'an.doEggs': 'Topla', 'an.food': 'Tokluk', 'an.thirst': 'Su', 'an.health': 'Sağlık', 'an.happy': 'Keyif', 'an.age': '{n} günlük', 'an.newborn': 'Yeni doğdu', 'an.pregnant': 'Gebe, {n} gün kaldı', 'an.sick': 'Hasta', 'an.sell': 'Sat', 'an.treat': 'İlaç ver', 'an.doMilk': 'Sağ',

  // Almanak
  'al.title': 'Takvim', 'al.weather': 'Hava', 'al.crops': 'Ekin', 'al.fish': 'Balık', 'al.now': '{season}, {n}/{max}. gün, {year}. yıl', 'al.tomorrow': 'Yarın', 'al.dayN': '{n}. gün', 'al.forecast': 'Üç günlük tahmin', 'al.hardships': 'Mevsim zorlukları', 'al.active': 'Şimdi sürüyor', 'al.quiet': 'Şimdi sakin', 'al.disabled': 'Bu çiftlikte kapalı', 'al.cropHelp': 'Dolu kutu ekim zamanıdır.', 'al.trees': 'Meyve ağaçları', 'al.treeHelp': 'Dolu kutu meyve zamanıdır.', 'al.days': '{n} gün', 'al.fishHelp': 'Dolu kutu o balığın geldiği mevsimdir.', 'al.shore': 'kıyı', 'al.pier': 'iskele', 'al.anyHour': 'her saat',
  'ah.drought': 'Yazın toprak çabuk kurur, kuyu işi artar.', 'ah.frost': 'Soğuk geceler ekini yakar. Örtü ve odun hazırla.', 'ah.storm': 'Rüzgâr ekini hırpalar, balık zor tutulur.', 'ah.pest': 'Böcek ekini kemirir. Arap sabunu bulundur.', 'ah.disease': 'Kirli ağılda hayvan hastalanır. İlaç pazarda.',

  // Defter
  'jr.title': 'Defter', 'jr.first': 'İlk işler', 'jr.how': 'Nasıl oynanır', 'jr.controls': 'Kontroller', 'jr.done': '{n}/{max} tamam',
  'jt.till': 'Çapayla bir karo toprak işle', 'jt.plant': 'Boş elle tohum ek', 'jt.water': 'Kovayı kuyudan doldur, sula', 'jt.feed': 'Yemlikleri doldur', 'jt.eat': 'Çantandan ekmek ye', 'jt.eggs': 'Süt sağ ya da yumurta topla', 'jt.wood': 'Baltayla odun kes', 'jt.fish': 'İskeleden bir balık tut', 'jt.sell': 'Pazarda bir şey sat', 'jt.sleep': 'Evde uyu, ertesi güne çık',
  'jh.field.t': 'Tarla', 'jh.field': 'Toprağı çapala, tohumu ek, her gün sula. Yabani ot ekinin suyunu çalar. Gübre toprağı besler. Tohumun mevsimine takvimden bak.',
  'jh.body.t': 'Sen', 'jh.body': 'Çapa, bel ve balta gücünü yer. Sedirde otur ya da uyu, gücün gelsin. Acıkınca çantandan ye, susayınca kuyudan iç. Soğukta eve gir, sobayı yak.',
  'jh.animals.t': 'Hayvanlar', 'jh.animals': 'Yemliği ve suluğu boş bırakma, ağılı yabayla temizle. Bakımlı keçi süt, bakımlı tavuk yumurta verir. Kilo alan hayvan daha pahalıya satılır.',
  'jh.fish.t': 'Balık', 'jh.fish': 'Oltanı al, denize dön, at. Şamandıra batınca çek. Sararken yay kırmızıya yaklaşırsa bırak, düşünce yine sar. İskelede daha iri balık olur.',
  'jh.money.t': 'Pazar', 'jh.money': 'Ürününü gündüz pazarda sat, tohum ve yem al. Bol satılan malın fiyatı düşer.',
  'jc.move': 'Yürü', 'jc.look': 'Etrafa bak', 'jc.zoom': 'Yaklaş, uzaklaş', 'jc.run': 'Koş', 'jc.use': 'Aleti kullan', 'jc.interact': 'Etkileş', 'jc.tool': 'Alet değiştir', 'jc.eat': 'Ye, iç', 'jk.eat': 'F', 'jm.eat': 'Acıkınca çıkan düğme ya da çanta', 'jc.panels': 'Çanta, hayvan, takvim, defter',
  'jk.move': 'W A S D', 'jk.look': 'Fareyle sürükle', 'jk.zoom': 'Fare tekeri', 'jk.run': 'Shift', 'jk.use': 'Boşluk ya da tık', 'jk.interact': 'E', 'jk.tool': '1-8, Q, R', 'jk.panels': 'I, H, C, J',
  'jm.move': 'Solda parmağını sürükle', 'jm.look': 'Sağda parmağını sürükle', 'jm.zoom': 'İki parmağını kıstır', 'jm.run': 'Çubuğu sonuna kadar it', 'jm.use': 'Sağ alttaki büyük düğme', 'jm.interact': 'Yanındaki küçük düğme', 'jm.tool': 'Alttaki alete dokun', 'jm.panels': 'Üstteki çanta düğmesi',

  // Duraklat, ayarlar, künye, son
  'ps.title': 'Mola', 'ps.resume': 'Oyuna dön', 'ps.save': 'Kaydet', 'ps.saved': 'Kaydedildi', 'ps.quit': 'Ana menüye dön',
  'set.title': 'Ayarlar', 'set.lang': 'Dil', 'set.quality': 'Görüntü kalitesi', 'set.q.auto': 'Otomatik', 'set.q.low': 'Düşük', 'set.q.medium': 'Orta', 'set.q.high': 'Yüksek', 'set.sound': 'Ses', 'set.volume': 'Genel', 'set.volSea': 'Deniz', 'set.volWeather': 'Rüzgâr ve yağmur', 'set.volAnimals': 'Hayvanlar', 'set.volWork': 'Adım ve alet', 'set.camera': 'Kamera', 'set.camSens': 'Bakış hızı', 'set.invertY': 'Dikey bakışı ters çevir', 'set.shake': 'Vuruşta sarsıntı', 'set.hints': 'Eylem ipuçları', 'set.safe': 'Kesintisiz ses', 'set.safeHelp': 'Ses kesik geliyorsa aç. Sesler biraz geç duyulur, uzak ayrıntılar azalır.', 'set.perf': 'Ölçüm', 'set.fps': 'Kare/sn göstergesi', 'set.fpsHelp': 'Oyunda saniyedeki kare sayısını, kaliteyi ve ses kesintilerini gösterir.',
  'fps.a': '{fps} kare/sn, en uzun {worst} ms', 'fps.b': '{q} kalite, çözünürlük %{res}', 'fps.c': 'ses {drops} kesinti, {latency} ms{safe}', 'fps.safe': ', kesintisiz',
  'cr.title': 'Künye', 'cr.by': 'Opus 5.6 ile yapıldı. Ticari değildir.', 'cr.shaders': 'Kullanılan shader ve teknikler', 'cr.none': 'Liste boş.', 'cr.author': '{author}, {license}', 'cr.open': 'Kaynağı aç',
  'go.title': 'Çiftlik sessiz kaldı', 'go.text': '{farm} {n} gün dayandı.', 'go.new': 'Yeni çiftlik kur', 'go.quit': 'Ana menü',
};

export const en = {
  'e.day': 'Day {day} begins',
  'e.season': '{Season} is here',
  'e.weather': 'The weather turned: {weather}',
  'e.hardshipStart': 'Hard days have begun', 'e.hardshipEnd': 'The hard days are over',
  'e.frostWarning': 'Frost tonight. Cover your crops.',
  'e.stormWarning': 'A storm is coming. Keep off the pier.',
  'e.tilled': 'Soil is ready to plant',
  'e.swing': 'One more swing', 'e.watered': 'You watered the soil',
  'e.planted': 'Planted {crop}', 'e.fertilized': 'Fertilised the soil', 'e.weeded': 'Pulled the weeds', 'e.weeded.cleared': 'Cleared the dead crop',
  'e.cropRipe': '{Crop} is ripe', 'e.cropWilt': '{Crop} is wilting, water it', 'e.cropDead': '{Crop} has died',
  'e.harvested': 'Picked {amount} {item}',
  'e.pestStart': 'Pests on your {crop}', 'e.pestTreated': 'Cleared the pests', 'e.covered': 'Covered the crop', 'e.covered.off': 'Took off the cover', 'e.covered.blown': 'The wind blew a cover away',
  'e.treePlanted': 'Planted a sapling: {tree}', 'e.fruitRipe': '{Tree} is ready to pick', 'e.treeHit': 'You swung the axe', 'e.treeFelled': 'You felled the tree', 'e.woodSplit': 'Split {amount} firewood',
  'e.fed': 'Filled the feed trough', 'e.watersFilled': 'Filled the water trough', 'e.cleaned': 'Cleaned the {pen}',
  'e.milked': 'Milked {amount}', 'e.eggsCollected': 'Collected {amount} egg', 'e.petted': '{name} liked that',
  'e.animalHungry': 'Your animals are hungry', 'e.animalHungry.name': '{name} is hungry', 'e.animalSick': '{name} is sick', 'e.animalTreated': '{name} took the medicine', 'e.animalDied': '{name} has died',
  'e.animalBorn': '{name} was born', 'e.animalGrown': '{name} is fully grown', 'e.eggLaid': 'A new egg in the coop',
  'e.bought': 'Bought {amount} {item}', 'e.bought.animal': '{name} joined your farm', 'e.sold': 'Sold {amount} {item}: +{money} akçe', 'e.sold.animal': 'Sold {name}: +{money} akçe',
  'e.cooked': 'Cooked {amount} {item}', 'e.ate': 'Ate {item}. Food +{gain}', 'e.ate.plain': 'Ate {item}', 'e.ate.drink': 'Drank {item}', 'e.mealStopped': 'You stopped eating', 'e.drank': 'Drank some water', 'e.slept': 'You woke up', 'e.rested': 'You had a short rest',
  'e.stoveLit': 'Lit the stove', 'e.stoveOut': 'The stove went out',
  'e.toolDull': '{Tool} is dull. Use the whetstone.', 'e.toolSharpened': '{Tool} is sharp again', 'e.canEmpty': 'The can is empty. Refill it at the well.', 'e.canFilled': 'Filled the watering can',
  'e.fishCaught': 'Caught {amount} {item}', 'e.baitFound': 'Found {amount} worm', 'e.composted': 'Left the manure to rot down', 'e.composted.ready': 'Compost is ready at the heap', 'e.composted.collect': 'Took the finished compost',
  'e.fishLost': 'The fish got away', 'e.animalHungry.water': '{name} is thirsty', 'e.animalTreated.self': '{name} got better', 'e.treeFelled.wood': 'You felled the tree: {amount} firewood', 'e.slept.early': 'You woke up early',
  'e.needLow': 'Look after yourself', 'e.needCritical': 'You cannot go on like this', 'e.collapsed': 'You collapsed', 'e.died': 'You have died',
  'nl.health': 'Your health is low', 'nl.stamina': 'You are tired. Rest a little.', 'nl.sleep': 'You are getting sleepy', 'nl.food': 'You are hungry', 'nl.water': 'You are thirsty', 'nl.warmth': 'You are cold',
  'nc.health': 'Your life is in danger', 'nc.stamina': 'You are worn out. Sit and rest.', 'nc.sleep': 'You are asleep on your feet. Go to bed.', 'nc.food': 'You are starving. Eat something.', 'nc.water': 'You are parched. Go to the well.', 'nc.warmth': 'You are freezing. Go home, light the stove.',
  'hs.drought': 'A drought has begun. Soil will dry fast.', 'hs.frost': 'Frost has set in. Cover crops, stock firewood.', 'hs.storm': 'The sea is up. Take care on the shore.', 'hs.pest': 'Pests are in the field. Check your crops.', 'hs.disease': 'Animal disease is about. Keep the pens clean.',
  'he.drought': 'The drought is over', 'he.frost': 'The frost has lifted', 'he.storm': 'The sea has settled', 'he.pest': 'The pests have gone', 'he.disease': 'The animal disease has passed',
  'hb.drought': 'Drought', 'hb.frost': 'Frost', 'hb.storm': 'Storm', 'hb.pest': 'Pests', 'hb.disease': 'Disease',

  'r.noStamina': 'You are too tired. Rest first.', 'r.noItem': 'You do not have what this needs.', 'r.noMoney': 'Not enough akçe.', 'r.noWater': 'The can is empty. Refill it at the well.',
  'r.wrongSeason': 'It will not grow this season.', 'r.notTilled': 'Hoe the soil first.', 'r.occupied': 'Something is already here.', 'r.notRipe': 'Not ripe yet.', 'r.nothing': 'Nothing to do here.',
  'r.tooHard': 'The soil is too hard. Water it first.', 'r.toolBroken': 'The tool is too blunt. Use the whetstone.', 'r.full': 'No room left.', 'r.alreadyDone': 'Already done.', 'r.notReady': 'Not ready yet.',
  'r.sick': 'The animal is sick. Give medicine first.', 'r.tooYoung': 'Still too young.', 'r.noAnimals': 'No animals here.', 'r.noWood': 'No firewood. Cut a tree with the axe.', 'r.marketClosed': 'The market is closed.',
  'r.notTired': 'You are not sleepy.', 'r.notHungry': 'You are not hungry.', 'r.farGoat': 'Go to the goat pen to do that.', 'r.farCoop': 'Go to the hen yard to do that.', 'r.farMarket': 'Go to the market to sell.', 'r.farHouse': 'Go into the house to do that.', 'r.invalid': 'You cannot do that now.', 'r.invalidSpot': 'You cannot cast here. Face the sea from the shore or pier.', 'r.dead': 'It is too late.',

  'v.till': 'Hoe the soil', 'v.water': 'Water', 'v.plant': 'Plant {item}', 'v.fertilize': 'Fertilise', 'v.weed': 'Pull weeds', 'v.harvest': 'Pick {item}', 'v.clear': 'Clear the dead crop',
  'v.soap': 'Spray soapy water', 'v.cover': 'Cover the crop', 'v.uncover': 'Take off the cover', 'v.plantTree': 'Plant {item}', 'v.waterTree': 'Water the tree', 'v.pickTree': 'Pick {item}', 'v.chop': 'Chop the tree', 'v.digBait': 'Dig for worms',
  'v.fillCan': 'Fill the can', 'v.eat': 'Eating: {item}', 'v.eat.drink': 'Drinking: {item}', 'v.drink': 'Drink', 'v.feed': 'Add feed', 'v.fillWater': 'Fill the water trough', 'v.clean': 'Clean up', 'v.collectEggs': 'Collect the eggs', 'v.milk': 'Milk', 'v.pet': 'Pet', 'v.treat': 'Give medicine',
  'v.enterHouse': 'Go inside', 'v.market': 'Visit the market', 'v.sharpen': 'Sharpen your tool', 'v.chest': 'Open the chest', 'v.compost': 'Add to the compost', 'v.sit': 'Sit and rest', 'v.sit.resting': 'Resting. Walk to get up.', 'v.cast.charge': 'Let go to cast', 'v.cast': 'Cast the line', 'v.strike': 'Strike!', 'v.reel': 'Reel in', 'v.light': 'Light the stove',
  'v.something': 'Use', 'v.noItem': 'Pick',

  'menu.new': 'New farm', 'menu.continue': 'Continue', 'menu.settings': 'Settings', 'menu.how': 'How to play', 'menu.credits': 'Credits', 'menu.saves': 'Saves', 'menu.demo': 'An Opus 5.6 demo', 'menu.nav': 'Main menu',
  'menu.save': '{farm}, day {day}, {season}', 'lang.pick': 'Language',
  'g.close': 'Close', 'g.back': 'Back', 'g.next': 'Next', 'g.yes': 'Yes', 'g.no': 'No', 'g.cancel': 'Cancel', 'g.less': 'Less', 'g.more': 'More', 'g.all': 'All', 'g.akce': 'akçe',
  'g.goat': 'Goat', 'g.chicken': 'Hen', 'g.day': '{n} days', 'g.min': '{n} min', 'g.hour': '{n} h', 'g.kg': '{n} kg',

  'new.title': 'New farm', 'new.level': 'How harsh should the seasons be?', 'new.custom': 'Set it yourself',
  'lv.0': 'Off', 'lv.1': 'Mild', 'lv.2': 'Harsh', 'lv.3': 'Very harsh',
  'new.needs': 'Hunger and fatigue', 'new.needs.0': 'Slow', 'new.needs.1': 'Normal', 'new.needs.2': 'Fast', 'new.needs.3': 'Very fast',
  'new.permadeath': 'Permanent death', 'new.permadeathHelp': 'If your health runs out, the farm ends and the save is deleted.',
  'new.farm': 'Set up your farm', 'new.name': 'Farm name', 'new.namePh': 'Toprak ve Deniz', 'new.look': 'Farmer', 'new.look.n': 'Farmer {n}', 'new.season': 'Starting season',
  'new.dayLen': 'How many minutes should a day last?', 'new.seasonLen': 'How many days should a season last?', 'new.animals': 'Starting animals', 'new.animals.none': 'None', 'new.animals.few': 'A few', 'new.animals.herd': 'A herd',
  'new.animalsHelp.none': 'Buy your animals at the market.', 'new.animalsHelp.few': '2 goats, 4 hens.', 'new.animalsHelp.herd': '5 goats, 9 hens and a rooster.',
  'new.money': 'Starting money', 'new.start': 'Go to the farm', 'new.slot': 'Save slot', 'new.overwrite': 'The farm in this slot ({farm}, day {day}) will be deleted.',
  'sv.title': 'Saves', 'sv.empty': 'Empty', 'sv.line': 'Day {day}, {season}, {money} akçe', 'sv.when': 'Last saved: {when}', 'sv.now': 'You are playing this one', 'sv.open': 'Open', 'sv.file': 'Save to file', 'sv.copy': 'Copy as text', 'sv.del': 'Delete', 'sv.delSure': 'Delete it? Tap again', 'sv.deleted': 'Save deleted',
  'sv.filed': 'Backup file is ready', 'sv.notFiled': 'The file could not be saved. Try copying it as text.', 'sv.copied': 'Backup text copied. Paste it into a note or a message to keep it.', 'sv.copyHand': 'Select all of this text and copy it:',
  'sv.back': 'Restore from a backup', 'sv.backHelp': 'The backup goes into the first empty slot. The farm you are playing stays as it is.', 'sv.pick': 'Choose a file', 'sv.paste': 'Paste text', 'sv.pasteHere': 'Paste the backup text you copied here', 'sv.load': 'Restore', 'sv.loaded': 'Backup placed in slot {n}', 'sv.bad': 'This is not a Toprak ve Deniz backup, or part of it is missing.', 'sv.full': 'All three slots are full. Delete one first.', 'sv.noStore': 'The browser does not allow saving. You may be in a private tab.',
  'sv.where': 'Saves stay in this browser only. Make a backup before you change phones or clear browser data.',

  'hud.needs': 'Needs', 'hud.dayLine': 'Day {day}, {season}', 'hud.bag': 'Bag', 'hud.menu': 'Pause', 'hud.money': 'Money', 'hud.forecast': 'Forecast', 'hud.tools': 'Tools', 'hud.seeds': 'What to plant?', 'hud.saved': 'Saved',
  'hud.use': 'Use', 'hud.interact': 'Interact', 'hud.seedsNone': 'No seeds in your bag. Buy some at the market.', 'hud.wrongSeason': 'out of season', 'hud.keyUse': 'Space',
  'fish.wait': 'Watch the float', 'fish.strike': 'Strike now!', 'fish.hold': 'Hold to reel in', 'fish.release': 'Let go, the line is tight', 'fish.nibble': 'A nibble, wait', 'fish.line': 'Line left',
 

  'inv.title': 'Bag', 'hud.eat': 'Hungry. Eat {item}', 'hud.noFood': 'Hungry, with no food. Buy bread at the market', 'hud.drink': 'Thirsty. Drink {item}', 'hud.toWell': 'Thirsty. Drink at the well', 'hs.cooking': 'Cooking: {item}', 'hs.ready': 'Ready: {amount} {item}', 'hs.eatNow': 'Eat now', 'hs.keep': 'Put in the bag', 'inv.empty': 'Your bag is empty. Pick crops, catch fish or buy at the market.', 'inv.eat': 'Eat', 'inv.drink': 'Drink', 'inv.pick': 'Tap something to see what it is for.', 'inv.sellAt': '{n} akçe at the market', 'inv.plant': 'Select to plant', 'inv.use': 'Select to use', 'inv.tools': 'Tools', 'inv.sharp': 'Sharp', 'inv.worn': 'Worn', 'inv.blunt': 'Very blunt', 'inv.waterLeft': 'Water: {n}/{max}',
  'cat.crop': 'Vegetables', 'cat.fruit': 'Fruit', 'cat.fish': 'Fish', 'cat.animal': 'Milk and eggs', 'cat.food': 'Meals', 'cat.seed': 'Seeds', 'cat.sapling': 'Saplings', 'cat.feed': 'Feed', 'cat.supply': 'Supplies',
  'use.egg': 'Goes into menemen.', 'use.fish': 'Grill it or sell it at the market.', 'use.hay': 'Put it in the goat trough.', 'use.grain': 'Hens and goats eat it.', 'use.manure': 'Compost it, or spade it into the field.', 'use.compost': 'Spade it into the field to feed the soil.', 'use.wood': 'For the stove and for cooking.', 'use.cover': 'Lay it over crops on frosty nights.', 'use.medicine': 'Give it to a sick animal.', 'use.soap': 'Spray it on crops with pests.', 'use.bait': 'Goes on your hook. Fish bite sooner.', 'use.seed': 'Plant in: {seasons}', 'use.sapling': 'Fruits in: {seasons}. Plant it in an orchard spot.',

  'mk.title': 'Market', 'mk.buy': 'Buy', 'mk.sell': 'Sell', 'mk.animals': 'Animals', 'mk.closed': 'The market is closed now. Open daily from {from} to {to}.', 'mk.per': '{n} per {unit}', 'mk.have': 'You have: {n}', 'mk.nothing': 'You have nothing to sell.', 'mk.qty': 'Quantity', 'mk.up': 'Price is high', 'mk.down': 'Price is low', 'mk.flat': 'Usual price',
  'mk.young.goat': 'Kid', 'mk.young.chicken': 'Chick', 'mk.f.goat': 'Nanny goat', 'mk.m.goat': 'Billy goat', 'mk.f.chicken': 'Hen', 'mk.m.chicken': 'Rooster', 'mk.adultHelp.goat': 'Nannies give milk.', 'mk.adultHelp.chicken': 'Hens lay eggs.', 'mk.youngHelp': 'Grows up in {n} days.', 'mk.space': 'Room: {n}/{max}', 'mk.sexF': 'Female', 'mk.sexM': 'Male', 'mk.sellAnimals': 'Sell animals', 'mk.buyAnimals': 'Buy animals', 'mk.noAnimals': 'You have no animals to sell.', 'mk.season': 'Plant now', 'mk.offSeason': 'Plant in: {seasons}',
  'mk.sellSure': 'Are you sure?', 'mk.fair': 'It is the big market day. Your goods sell for more.',

  'hs.title': 'House', 'hs.sleep': 'Sleep', 'hs.sleepHelp': 'You will wake around {time}.', 'hs.sleepBtn': 'Go to bed', 'hs.nap': 'Nap', 'hs.morning': 'Until morning', 'hs.hours': 'Hours', 'hs.stove': 'Stove', 'hs.stoveOn': 'Burning, {n} left.', 'hs.stoveOff': 'Out. Light it to warm the house.', 'hs.light': 'Light', 'hs.addWood': 'Add wood', 'hs.woodCost': '1 firewood', 'hs.rest': 'Rest', 'hs.restHelp': 'Gets some strength back.', 'hs.cook': 'Cook', 'hs.cookBtn': 'Cook', 'hs.missing': 'Missing: {list}', 'hs.today': 'Today', 'hs.todayNone': 'No work done yet today.', 'hs.anyFish': 'fish', 'hs.gives': 'Makes {n}, {time}',
  'st.harvested': 'Harvest', 'st.fish': 'Fish', 'st.eggs': 'Eggs', 'st.milk': 'Milk', 'st.wood': 'Firewood', 'st.earned': 'Earned', 'st.spent': 'Spent', 'st.days': 'Days',

  'an.title': 'Animals', 'an.far': 'Go to them to tend them: feeding, watering, cleaning and milking are done by hand.', 'an.goats': 'Goat pen', 'an.chickens': 'Hen coop', 'an.none.goat': 'You have no goats. The market sells them.', 'an.none.chicken': 'You have no hens. The market sells them.', 'an.feed': 'Feed', 'an.water': 'Water', 'an.dirt': 'Cleanliness', 'an.eggs': 'Nest: {n} eggs',
  'an.doFeed': 'Add feed', 'an.doWater': 'Add water', 'an.doClean': 'Clean', 'an.doEggs': 'Collect', 'an.food': 'Food', 'an.thirst': 'Water', 'an.health': 'Health', 'an.happy': 'Mood', 'an.age': '{n} days old', 'an.newborn': 'Newborn', 'an.pregnant': 'Pregnant, {n} days left', 'an.sick': 'Sick', 'an.sell': 'Sell', 'an.treat': 'Give medicine', 'an.doMilk': 'Milk',

  'al.title': 'Almanac', 'al.weather': 'Weather', 'al.crops': 'Crops', 'al.fish': 'Fish', 'al.now': '{season}, day {n} of {max}, year {year}', 'al.tomorrow': 'Tomorrow', 'al.dayN': 'Day {n}', 'al.forecast': 'Three day forecast', 'al.hardships': 'Seasonal hardships', 'al.active': 'Happening now', 'al.quiet': 'Quiet now', 'al.disabled': 'Off on this farm', 'al.cropHelp': 'Filled boxes are planting seasons.', 'al.trees': 'Fruit trees', 'al.treeHelp': 'Filled boxes are fruit seasons.', 'al.days': '{n} days', 'al.fishHelp': 'Filled boxes are the seasons each fish comes in.', 'al.shore': 'shore', 'al.pier': 'pier', 'al.anyHour': 'any hour',
  'ah.drought': 'Summer soil dries fast. Expect more trips to the well.', 'ah.frost': 'Cold nights burn crops. Keep covers and firewood.', 'ah.storm': 'Wind batters crops and fishing gets hard.', 'ah.pest': 'Pests eat crops. Keep soft soap at hand.', 'ah.disease': 'Animals fall sick in dirty pens. The market sells medicine.',

  'jr.title': 'Notebook', 'jr.first': 'First jobs', 'jr.how': 'How to play', 'jr.controls': 'Controls', 'jr.done': '{n} of {max} done',
  'jt.till': 'Work one plot with the hoe', 'jt.plant': 'Plant a seed with your bare hands', 'jt.water': 'Fill the can at the well and water', 'jt.feed': 'Fill the feed troughs', 'jt.eat': 'Eat bread from your bag', 'jt.eggs': 'Milk a goat or collect eggs', 'jt.wood': 'Cut firewood with the axe', 'jt.fish': 'Catch a fish from the pier', 'jt.sell': 'Sell something at the market', 'jt.sleep': 'Sleep at home until the next day',
  'jh.field.t': 'The field', 'jh.field': 'Hoe the soil, plant the seed, water it daily. Weeds steal water. Manure feeds the soil. The almanac shows when to plant each seed.',
  'jh.body.t': 'You', 'jh.body': 'Hoe, spade and axe wear you out. Sit on the bench or sleep to recover. Eat from your bag, drink from the well. When it is cold, go inside and light the stove.',
  'jh.animals.t': 'Animals', 'jh.animals': 'Keep feed and water filled, clean the pen with the pitchfork. Healthy goats give milk, healthy hens lay eggs. Heavier animals sell for more.',
  'jh.fish.t': 'Fishing', 'jh.fish': 'Take the rod, face the sea, cast. Strike when the float goes under. Let go when the gauge nears red, then reel again. Bigger fish swim off the pier.',
  'jh.money.t': 'The market', 'jh.money': 'Sell your goods by day, buy seeds and feed. Prices drop for goods you sell a lot of.',
  'jc.move': 'Walk', 'jc.look': 'Look around', 'jc.zoom': 'Zoom', 'jc.run': 'Run', 'jc.use': 'Use the tool', 'jc.interact': 'Interact', 'jc.tool': 'Switch tool', 'jc.eat': 'Eat, drink', 'jk.eat': 'F', 'jm.eat': 'The button that appears when hungry, or the bag', 'jc.panels': 'Bag, animals, almanac, notebook',
  'jk.move': 'W A S D', 'jk.look': 'Drag with the mouse', 'jk.zoom': 'Mouse wheel', 'jk.run': 'Shift', 'jk.use': 'Space or click', 'jk.interact': 'E', 'jk.tool': '1-8, Q, R', 'jk.panels': 'I, H, C, J',
  'jm.move': 'Drag on the left side', 'jm.look': 'Drag on the right side', 'jm.zoom': 'Pinch with two fingers', 'jm.run': 'Push the stick all the way', 'jm.use': 'The big button, bottom right', 'jm.interact': 'The small button beside it', 'jm.tool': 'Tap a tool at the bottom', 'jm.panels': 'The bag button at the top',

  'ps.title': 'Paused', 'ps.resume': 'Back to the farm', 'ps.save': 'Save', 'ps.saved': 'Saved', 'ps.quit': 'Quit to main menu',
  'set.title': 'Settings', 'set.lang': 'Language', 'set.quality': 'Graphics quality', 'set.q.auto': 'Auto', 'set.q.low': 'Low', 'set.q.medium': 'Medium', 'set.q.high': 'High', 'set.sound': 'Sound', 'set.volume': 'Overall', 'set.volSea': 'Sea', 'set.volWeather': 'Wind and rain', 'set.volAnimals': 'Animals', 'set.volWork': 'Steps and tools', 'set.camera': 'Camera', 'set.camSens': 'Look speed', 'set.invertY': 'Invert vertical look', 'set.shake': 'Shake on impact', 'set.hints': 'Action hints', 'set.safe': 'Steady sound', 'set.safeHelp': 'Turn on if the sound breaks up. Sounds arrive a little late and distant detail is reduced.', 'set.perf': 'Measurements', 'set.fps': 'Frame rate readout', 'set.fpsHelp': 'Shows frames per second, quality and sound dropouts while you play.',
  'fps.a': '{fps} fps, longest {worst} ms', 'fps.b': '{q} quality, {res}% resolution', 'fps.c': 'sound {drops} dropouts, {latency} ms{safe}', 'fps.safe': ', steady',
  'cr.title': 'Credits', 'cr.by': 'Made with Opus 5.6. Not for commercial use.', 'cr.shaders': 'Shaders and techniques used', 'cr.none': 'Nothing listed.', 'cr.author': '{author}, {license}', 'cr.open': 'Open source page',
  'go.title': 'The farm has gone quiet', 'go.text': '{farm} lasted {n} days.', 'go.new': 'Start a new farm', 'go.quit': 'Main menu',
};

const STR = { tr, en };
let lang = 'tr';
export const getLang = () => lang;
export function setLang(l) { lang = l === 'en' ? 'en' : 'tr'; return lang; }
export const hasKey = (k) => k in STR[lang];
export function t(key, params) {
  const s = STR[lang][key]; if (s == null) return key;
  return params ? s.replace(/\{(\w+)\}/g, (m, k) => (params[k] == null ? '' : String(params[k]))) : s;
}

// ---- Adlar ve sayılar ----------------------------------------------------------
export const nm = (o) => (o ? (o.name || o)[lang] : '');
export const lower = (s) => s.toLocaleLowerCase(lang);
export const upper1 = (s) => (s ? s[0].toLocaleUpperCase(lang) + s.slice(1) : s);
const FMT = {};
export function num(v, dec = 0) {
  const k = lang + dec; FMT[k] ||= new Intl.NumberFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', { maximumFractionDigits: dec });
  return FMT[k].format(v || 0);
}
export const itemName = (id) => nm(ITEMS[id]);
/** '3', '1,2 kg', '2 L' */
export const qtyText = (id, q) => { const u = ITEMS[id]?.unit; return u ? `${num(q, u === 'kg' && q < 10 ? 2 : 1)} ${u}` : num(q); };
export const clock = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
export const duration = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return [h && t('g.hour', { n: h }), (m || !h) && t('g.min', { n: m })].filter(Boolean).join(' '); };
export const seasonList = (ids) => ids.map((i) => lower(nm(SEASONS[i]))).join(', ');

const PEN = { goat: { tr: ['ağıl', 'Ağılı'], en: ['goat pen'] }, chicken: { tr: ['kümes', 'Kümesi'], en: ['hen coop'] } };
/** Sim olayından cümle üretir. */
export function eventText(ev) {
  const id = ev.item || (ev.fish && 'fish_' + String(ev.fish).replace(/^fish_/, '')) || (ev.type === 'woodSplit' && 'wood') || (ev.type === 'milked' && 'milk') || (ev.type === 'eggsCollected' && 'egg') || (ev.type === 'baitFound' && 'bait') || ev.crop;
  const q = ev.qty ?? ev.kg ?? 1, it = ITEMS[id] ? itemName(id) : '', cid = ev.crop || (CROPS[ev.item] && ev.item), crop = CROPS[cid] ? nm(CROPS[cid]) : it;
  const tree = FRUIT_TREES[ev.kind] ? nm(FRUIT_TREES[ev.kind]) : FRUIT_TREES[ev.item] ? it : crop, tool = TOOLS[ev.tool] ? nm(TOOLS[ev.tool]) : '';
  const seasonIx = typeof ev.season === 'number' ? ev.season : SEASONS.findIndex((s) => s.id === ev.season), season = nm(SEASONS[seasonIx]);
  const name = ev.name || (ANIMALS[ev.kind] ? nm(ANIMALS[ev.kind]) : ''), pen = PEN[ev.pen] || PEN.goat;
  let key = 'e.' + ev.type;
  if (ev.type === 'needLow' && ev.need) key = 'nl.' + ev.need; else if (ev.type === 'needCritical' && ev.need) key = 'nc.' + ev.need;
  else if (ev.type === 'hardshipStart' && ev.hardship) key = 'hs.' + ev.hardship; else if (ev.type === 'hardshipEnd' && ev.hardship) key = 'he.' + ev.hardship;
  else if (ev.type === 'animalHungry' && ev.name) key += ev.need === 'water' ? '.water' : '.name';
  else if (ev.type === 'weeded' && ev.cleared) key += '.cleared'; else if (ev.type === 'covered' && ev.on === false) key += ev.blown ? '.blown' : '.off';
  else if (ev.type === 'composted' && (ev.mode === 'ready' || ev.mode === 'collect')) key += '.' + ev.mode; else if (ev.type === 'animalTreated' && ev.self) key += '.self';
  else if (ev.type === 'ate' && (ev.item === 'milk' || !ev.gain)) key += ev.item === 'milk' ? '.drink' : '.plain';
  else if (ev.type === 'treeFelled' && ev.qty) key += '.wood'; else if (ev.type === 'slept' && ev.need) key += '.early';
  else if ((ev.type === 'bought' || ev.type === 'sold') && !ITEMS[ev.item] && ev.kind) key += '.animal';
  const unit = ITEMS[id]?.unit, amount = unit ? qtyText(id, q) : num(q) + (lang === 'en' && !['eggsCollected', 'woodSplit', 'baitFound', 'treeFelled'].includes(ev.type) ? ' ×' : '');
  return t(key, { ...ev, amount, item: lower(it), Item: it, crop: lower(crop), Crop: crop, tree: lower(tree), Tree: tree, tool: lower(tool), Tool: tool, season: lower(season), Season: season, name,
    weather: lower(WEATHER[ev.weather]?.[lang] || ''), money: num(ev.money), pen: pen[lang][0], PenAcc: pen.tr[1] });
}
/** hud.prompt -> metin */
export function promptText(p) {
  if (!p) return '';
  const it = p.item && ITEMS[p.item] ? itemName(p.item) : '';
  let s = !it && ['plant', 'harvest', 'plantTree', 'pickTree'].includes(p.verb) ? t(p.verb.startsWith('plant') ? 'v.something' : 'v.noItem') : t('v.' + p.verb, { item: lower(it), Item: it });
  if (p.verb === 'eat' && p.item === 'milk') s = t('v.eat.drink', { item: lower(it), Item: it }); if (p.verb === 'sit' && p.arg === 'resting') s = t('v.sit.resting'); if (p.verb === 'cast' && p.swings != null) s = t('v.cast.charge');
  if (p.arg && ['milk', 'pet', 'treat'].includes(p.verb)) s = `${p.arg}: ${lower(s[0]) + s.slice(1)}`;
  if (p.verb === 'sharpen' && TOOLS[p.arg]) s = `${s}: ${lower(nm(TOOLS[p.arg]))}`;
  return s;
}
