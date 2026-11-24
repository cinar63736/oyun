# Şehir Sürüş — Play Store paketi

Bu klasör oyunun web kodunu (`www/`) ve Android'e paketlemek için gereken ayarları içerir.

## Önce telefonda dene
`www/index.html` bir web oyunudur. Bir web sunucusuna koyup telefonda açarak da oynayabilirsin
(modeller büyük olduğu için dosyadan çift tıklayarak açmak çalışmaz, sunucu gerekir).

## Bilgisayarsız yol (GitHub Actions) — APK ve Play Store AAB
1. github.com'da ücretsiz hesap aç, yeni bir **private** depo oluştur.
2. Bu klasördeki **tüm dosyaları** (gizli `.github` klasörü dahil) depoya yükle (Add file → Upload files).
3. **Deneme APK'sı:** Actions sekmesi → "Android APK (deneme)" → Run workflow. 10-15 dk sonra çalıştırmanın sayfasından
   `sehir-surus-debug-apk` dosyasını indir, telefona kur.
4. **İmza anahtarı (bir kez):** Actions → "1 - Imza anahtari olustur" → Run. Bitince `imza-anahtari-GIZLI-SAKLA` dosyasını indir.
   İçindeki `upload.jks` dosyasını ve `BILGILER.txt` dosyasını **güvenli bir yere yedekle** (kaybedersen güncelleme yükleyemezsin).
5. Depoda Settings → Secrets and variables → Actions → New repository secret:
   - `KEYSTORE_B64` = `upload.jks.b64` dosyasının içindeki uzun yazı
   - `KEYSTORE_PASSWORD` = `BILGILER.txt` içindeki SIFRE
6. **Play Store dosyası:** Actions → "2 - Play Store AAB (imzali)" → Run workflow (sürüm numarasını her yüklemede 1 artır).
   Çıkan `sehir-surus-play-aab` içindeki `.aab` dosyasını indir.
7. [Play Console](https://play.google.com/console) hesabı aç (tek seferlik 25 USD) → yeni uygulama → `.aab` yükle.
   Play App Signing'i kabul et (varsayılan).

## Play Console formu için hazır cevaplar
- Paket adı: `com.obez.sehirsurus` (yayından sonra değişmez; istersen `capacitor.config.json` içinde yayından ÖNCE değiştir).
- Veri güvenliği: veri toplanmıyor, paylaşılmıyor. Reklam yok. Hesap yok. İnternet gerekmiyor.
- Gizlilik politikası: `PRIVACY_POLICY_TR.md` içindeki metni (e-postanı yazarak) bir web sayfasına koy, adresini forma gir.
  (Ücretsiz: GitHub Pages ya da bir Google Sites sayfası.)
- Hedef kitle: 13+ ya da 18+; içerik derecelendirme: hafif araç çarpışması (şiddet yok, kan yok).
- Mağaza görselleri: 512x512 simge, 1024x500 öne çıkan görsel, en az 2 telefon ekran görüntüsü (oyundan al).
- Yeni kişisel hesaplarda yayından önce kapalı testte en az 12 kişiyle 14 gün test şartı olabilir; Play Console'da yazar.
- Uygulama simgesi: Capacitor varsayılan simgesini kullanır. Kendi simgeni `android/app/src/main/res/mipmap-*` içine koymak
  için Android Studio → Image Asset aracını kullan (veya bana simge fikrini söyle, hazırlayayım).

## Lisans / atıf (ZORUNLU)
Modeller CC BY 4.0. Oyundaki "Hakkında" ekranında yazar adları var, **kaldırma**. Mağaza açıklamasına da ekle:
- CCity Building Set 1 (şehir: yollar, binalar, nesneler) — Neberkenezer, Sketchfab
- Modern Night Building – Game Ready (gökdelenler) — Ishxxn, Sketchfab
- Modern Two-Story Motel — ahmadmughal2023, Sketchfab
- Abandoned Building – Lowpoly — Frid.blend, Sketchfab
- Ducati XDiavel S — amogusstrikesback2, Sketchfab
- Honda PCX — DevanirGrau, Sketchfab
- Honda Civic Type-R — shindedhirendra780, Sketchfab
- Peugeot 301 FREE — arturalmakaew, Sketchfab (jant/lastik sonradan eklendi)
- Police car — Mateusz Woliński (jeandiz), Sketchfab
- Apartments (ev) — SrMonteiro, Sketchfab
- Blue Mosque, Istanbul (night lit) — Dimiter, Sketchfab
Lisans: https://creativecommons.org/licenses/by/4.0/ — "Değişiklik yapıldı: sadeleştirildi, dokular küçültüldü, parçalar birleştirildi."

**Kullanılmayan (lisans nedeniyle) modeller:** BMW 135i, BMW M5 E39, Renault Clio RS (CC BY-NC-SA — ticari yayında kullanılamaz).
Bunları Play Store sürümüne koyma.

## Marka uyarısı
Menüde gerçek marka adı geçmiyor ("Şehir Scooteri", "Spor Hatchback", "Aile Sedanı"). Modellerde ise gerçek araçların
şekli ve bazılarında logolar var (Honda, Peugeot). Mağaza incelemesinde marka şikayeti riski olabilir; gerekirse logolar kaldırılır.
Karakter kodla üretilmiştir (gerçek kişi taraması kullanılmadı).

## Oyunda neler var
- Büyük şehir + 3 şeritli çift yönlü otoban halkası, gece/gündüz döngüsü (1 gerçek sn = 1 oyun dakikası).
- Gerçek araç modelleriyle trafik, şehirde yürüyen kalıcı yayalar, yayalarla diyalog (yol tarifi, kurye işi, sadaka).
- Camide namaz: vakit girince seccadede namaz kıl → saygınlık artar, vakti kaçırırsan düşer. Saygınlık kurye kazancını ve NPC tavrını etkiler.
- Camiye gir: kapının önünde GİR → içeride imam ve cemaat var; yeşil halkada NAMAZ ile cemaatle namaz kıl (+2 bonus), imamla konuş (dua, namaz vakitleri), ÇIK ile dışarı çık.

## Fizik testi
`npm test` fizik motorunu test eder.
