<img src="apps/web/public/tophane-logo.png" width="64" height="64" alt="">

# tophanekumandaboard — Pano Simülatörü

**Kumanda ve Kontrol Atölyesi 10** (Tophane TEK ve EM L) için pano simülatörü:
gerçek seçmeli kumanda-motor kartının birebir SVG kopyası üzerinde kablo çek,
devreyi canlı çalıştır — lambalar, kontaktörler, termik röle, ZR zaman rölesi,
kısa devre ve motor davranışı gerçek zamanlı çözülür. MEB kitabındaki TEMRİN
devreleri tek tıkla kurulur; devreler tarayıcıya ve sunucuya kaydedilir.

Oluşturma: [T3 Code](https://t3.codes)

## 🎬 Simülasyon

![Pano simülasyonu — TEMRİN 5 kuruluyor ve çalışıyor](docs/video/simulasyon.gif)

*TEMRİN 5 devresi tek tek kuruluyor, sonra çalıştırılıyor — Remotion ile
gerçek pano bileşeni ve gerçek simülasyon motoru kare kare render edildi.*

**[MP4 — 1920×1080, tam kalite](docs/video/simulasyon.mp4)** ·
yeniden üretmek için: `npm run video:render`

## 📸 Ekran Görüntüleri

Pano sanatı, gerçek kartın fotoğrafından birebir modellendi:

| Gerçek pano (fotoğraf) | Simülatör (birebir SVG kopyası) |
| --- | --- |
| <img src="assets/board.jpg" width="455" alt=""> | <img src="ui_screens/01_dark_overview.png" width="455" alt=""> |

Arayüz — koyu ve açık tema, denetçi çubuğu, mobil görünüm:

| Genel görünüm (koyu) | Devreler — MEB TEMRİN'leri |
| --- | --- |
| <img src="ui_screens/01_dark_overview.png" width="455" alt=""> | <img src="ui_screens/05_sidebar_devreler.png" width="455" alt=""> |
| **Cihazlar** — sigortalar, paket şalter, acil stop, termik, ZR | **Ayarlar** — kablo geometrisi (kaydırıcı), uç vurgusu, sesler |
| <img src="ui_screens/04_sidebar_cihazlar.png" width="455" alt=""> | <img src="ui_screens/07_sidebar_ayarlar.png" width="455" alt=""> |
| **Açık tema** | **Mobil görünüm (koyu)** |
| <img src="ui_screens/08_light_overview.png" width="455" alt=""> | <img src="ui_screens/10_mobile_dark.png" width="455" alt=""> |

## Devreler

| Devre | Ne yapar |
| --- | --- |
| **TEMRİN 4** — İkaz Lambası (S0 × H1) | b1 (S0) durdur butonuyla harici kırmızı lamba (H1) yanar; S0 basılıyken lamba söner. |
| **TEMRİN 5** — Bastıkça Çalıştırmalı (S1 × K1) | b2 (S1) basılıyken motor çalışır (mühürleme yok); H1 kırmızı = durdu, H2 yeşil = çalışıyor. |
| **TEMRİN 6** — Mühürlemeli Sürekli Çalıştırma | b2 (S1) ile başlatılır; c1.m1 mühürleme kontağı sürekli çalışmayı sağlar; b1 (S0) ile durur. |
| **TEMRİN 7** — Kesik ve Sürekli (s.51) | b3 jog basılıyken kesik çalışma; b2 start ile mühürlemeli sürekli çalışma. |
| **TEMRİN 8** — İki Merkezden Kumanda (s.53) | Durdur butonları seri (b1+b2), başlat butonları paralel (b3+b4); mühürleme ile sürekli çalışma. |
| **TEMRİN 10** — Devir Yönü, Elektriksel Kilit (s.57) | b2 ileri K1, b3 geri K2; karşılıklı NC kontaklar kilitler. K2'de R↔T yer değiştirir. |
| **TEMRİN 11** — Devir Yönü, Butonsal Kilit (s.59) | Jog butonları karşı mührü bozar; diğer joga basınca yön anında değişir. |
| **TEMRİN 13** — Düz Zaman Rölesi (s.63) | b2 başlatır; ZR (d2, düz 10 sn) dolunca motoru durdurur. |
| **TEMRİN 15** — Sınır Anahtarı (s.67) | İleri/geri çalışmada sınır butonu b4 (+ d1 röle) uç konumu durdurur. |
| **TEMRİN 16** — Bir Butonla Çalıştır/Durdur (s.69) | Tek buton b2: ilk basış K1→K3 çalıştırır, ikinci basış K2 ile durdurur. |
| **TEMRİN 19** — Bir Fazlı Motor, Sürekli (s.76) | Ana sargı U, yardımcı sargı V (C+SA iç model), ortak N W'den. Motor anahtarı 1 Fazlı'ya alınır. |
| **TEMRİN 20** — Bir Fazlı Motor, Yön Değiştirme (s.78) | Yardımcı sargı akım yönü K1/K2 ile değişir: K1 ileri, K2 geri. |

Devreler sekmesinden adım adım kurulum açıklamalarıyla tek tıkla panoya kurulur.
Sol paneldeki **Devre Çizimi** kurulu devrenin kumanda (ayrı R) ve güç (R·S·T)
şemasını çizer; çizimdeki cihaza gelince pano üzerindeki cihaz ile giriş/çıkış
kabloları vurgulanır. Aynı paneldeki **Motor Tipi** anahtarı motoru
3 fazlı ↔ 1 fazlı yardımcı sargılı arasında çevirir.

**Bağlantı kuralları:** kumanda ayrı R (sağda Rc) ile beslenir. Üç fazlı
devrelerde güç R·S·T hattıdır ve termiğin sarı üç ana kutbundan
(e.m1.b · e.m2.b · e.m3.b) kontaktörün **alt üç NO kontağına**
(x1←R→U, x2←S→V, x3←T→W) gider; geri yönde R ile T yer değiştirir.
İstisnalar: TEMRİN 4'te motor gücü yoktur; TEMRİN 19/20'de tek faz R,
alt NO kutuplara bölünür (U ana sargı, V yardımcı sargı) ve W ortak
nötr dönüşüdür (W→Mp). Giriş soldadır (.a), çıkış sağdadır (.b);
buton NC bloğu c1 (giriş) → c2 (çıkış), NO bloğu nc (giriş) → no (çıkış).

## Öne Çıkanlar

- **Birebir pano sanatı** — cihaz görselleri, soket koordinatları, baskılar ve
  dokular gerçek fotoğraftan hiç değiştirilmeden SVG'ye işlendi.
- **Kablo çekme** — 5 renkli palet; TTR (güç) kablosu kalın çizilir, ~120 birim
  yakınındaki güç ucunu otomatik yakalar; yol stili **Asılı / Düz / Yumuşak**.
- **Canlı çözücü** — lambalar, K1–K4 kontaktörleri, d1 röle, ZR sayacı (düz/ters),
  termik aşırı yük, kısa devre tespiti, motor yönü, faz kayıpları ve kontaktörsüz
  motor besleme uyarısı.
- **Sentezlenen sesler** — kontaktör çakması, motor uğultusu, termik/short-circuit
  sesleri Web Audio ile kod içinde; `public/sounds/*.wav` konursa dosyalar kullanılır.
- **Kayıt** — tarayıcı + sunucu; JSON dışa/içe aktarma.
- **Apple HIG temelinde arayüz** — koyu/açık tema, WCAG AA kontrast,
  `prefers-reduced-motion` desteği; kısayollar: `Ctrl+Z` geri al, `Delete` sil,
  `Shift` zincir çekim.

## Çalıştırma

```bash
npm install           # çalışma alanları: apps/web (React 19 + Vite 7), apps/server
npm run dev           # http://localhost:5173  (proxy /api → :8787)
npm run server        # kayıt API — http://localhost:8787 (dosyada saklar)
npm run build         # apps/web: tsc -b && vite build
```

Sunucu kapalıyken kayıtlar yalnız tarayıcıya yazılır; uygulama çalışmaya devam eder.

### Simülasyon videosu (Remotion)

```bash
npm run video         # Remotion Studio'da canlı önizleme
npm run video:render  # → docs/video/simulasyon.mp4 (1920×1080, 30 fps)
npm run video:gif     # → docs/video/simulasyon.gif (README'de gömülü)
```

`apps/video` uygulama kodunu kopyalamaz: kompozisyon, gerçek `Board` bileşenini
ve saf simülasyon motorunu her karede baştan ileri saran belirleyici bir sürücüyle
render eder — video, uygulamanın ta kendisidir.

## Davranış Testleri

`behave.mjs` gerçek tarayıcıda (Puppeteer) motorun davranışını ölçer: TEMRİN 4/5/6
senaryoları, kısa devre → termik, ZR düz/ters zamanlama, motor yönü ve faz
hataları, kayıt API turu.

```powershell
npm run server        # önce kayıt sunucusu (:8787)
$env:CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium-1248\chrome-win64\chrome.exe"
node behave.mjs
```

Son satır `PAGE_ERRORS: []` olmalı — sayfa hataları boş demektir. Ekran
görüntüsü için: `node shot.mjs <url> <out.png>` (CHROME yine gerekli).

## Mimari

```
apps/web/src/
  board/render.tsx      pano sanatı + kablo çizimi (birebir, kilitli)
  board/geometry.ts     soket tablosu — koordinatlar fotoğraftan, KİLİTLİ
  sim/                  çözücü (BFS) + model + React döngüsü
  audio/sfx.ts          ses sentezi + .wav örnek köprüsü
  store.ts              durum, localStorage, kayıt belgesi
  ui/                   başlık · cihazlar · devreler · kayıtlar · ayarlar · durum çubuğu
apps/server/index.mjs   /api/saves — dosya tabanlı CRUD
apps/video/             Remotion simülasyon videosu (kare sürücüsü + kompozisyon)
visual_spec.md          gerçek fotoğraftan okunmuş görsel envanter
```

Pano sanatı kasıtlı olarak kilitlidir: `geometry.ts` koordinatları ve `styles.css`
pano sınıfları değiştirilmez; arayüz kabuğu bu kilitin çevresinde tasarlanır.
Simge: `apps/web/public/tophane-logo.png` (uygulama logosu ve favicon); `apps/web/public/icon.svg` de korunur.
