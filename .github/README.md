<p align="center">
  <img src="../docs/social.png" width="600" alt="Opensky — Your computer, by voice">
</p>

# Opensky · RedRiver sürümü

**Türkçe** · [English](README.en.md)

Opensky, bilgisayarını yazıyla ya da sesle kullanmanı sağlayan açık kaynaklı bir yapay zekâ aracı. Ne istediğini söylersin, o da düğmeleri bulur, tıklar ve yazar.

Burası [Saad Kamal’ın Opensky’sinin](https://github.com/saadkamal/opensky) değiştirilmiş bir sürümü. Adı ve görünümü aynı. Farkı, **tıklamaların doğru yere gitmesi** ve **Claude ile Evren’in de kullanılabilmesi**. Orijinal projenin resmî sürümü değildir.

[Neler eklendi?](#eklenenler) · [Neler düzeltildi?](#düzeltilenler) · [Test sonuçları](#test-sonuçları) · [Kurulum](#kurulum) · [Orijinal kılavuz (İngilizce)](../README.md)

<table>
<tr><td width="50%"><img src="../design/screens/claude.jpg" alt="Kurulumda Use Claude Code sayfası"></td><td width="50%"><img src="../design/screens/settings-ai-evren.jpg" alt="Ayarlarda Evren ve DeepSeek V4.1 Flash"></td></tr>
<tr><td align="center">Claude üyeliğinle kullan</td><td align="center">Evren anahtarınla kullan</td></tr>
</table>

Resimler tasarım dosyalarından alındı.

## Eklenenler

- **Claude Code bağlantısı.** API anahtarı gerekmez. Bilgisayarındaki Claude Code’un oturumunu kullanır ve istekler Claude üyeliğinden düşer. Sen onaylamadan bağlanmaz. Bağlantıyı [asklokesh](https://github.com/saadkamal/opensky/pull/790) yazdı. Onay adımı, hata ekranları ve çeviriler burada eklendi.
- **Evren bağlantısı.** [Türkiye’nin EVREN platformunu](https://evren.ssyz.org.tr) kendi anahtarınla kullanırsın. Önerilen model DeepSeek V4.1 Flash. `EVREN_API_KEY` tanımlıysa anahtarı yapıştırman gerekmez, ama Opensky sen seçmeden Evren’e geçmez.
- **Tıklama ölçeğini ölçme.** Bazı modeller yeri piksel olarak, bazıları 0–1000 arası bir sayıyla verir. Opensky bunu her model için bir çizimle ölçer. Bu ölçümde ekranın gönderilmez.
- **Ara cevaplar.** Claude düşünürken, son adımları için yazdığı kısa cümle çubuğun altında görünür. Opensky’nin yazdığı bir sözcük geçiyorsa cümle gösterilmez.
- **Iskalayan model uyarısı.** Seçtiğin model düğmeleri sık kaçırıyorsa Ayarlar bunu söyler.
- **Gerçek yapay zekâyla iki test.** `npm run test:aim` modelin nereye tıklayacağını ölçer, `npm run test:understanding` küçük görevler yaptırır. İkisi de gerçek masaüstüne dokunmaz. Claude ve Evren ile de çalışırlar.
- **Sürüm adı.** Ayarlar’da sürüm numarasının yanında **RedRiver** yazar.

## Düzeltilenler

### Bu sürümde bulunanlar

- **Tıklamalar yanlış düğmeye gidiyordu.** Piksel veren modellerin cevabı 0–1000 ölçeğinde okunuyordu. GPT-6 Luna aynı testte 24 tuşun 2’sini tutturuyordu, şimdi 24’ünü tutturuyor.
- **Yakından bakma adımları** da aynı ölçek hatasını taşıyordu.
- **İzin verdiğin adım duraklıyordu.** **Allow**’a bastığın sırada düğmenin çevresi değiştiyse istek duruyor, **Carry on** da işe yaramayabiliyordu. Artık yapay zekâ yeniden bakıyor ve Opensky nedenini söyleyip sana tekrar soruyor. Eski iznin yeni görüntü için sayılmıyor.
- **Uzun formlar ve testler yarıda kalıyordu.** Her sayfada aynı yerdeki düğmeye (Gönder, İleri) basmak kısır döngü sanılıyor, istek altıncıda “did the first part, but can’t tell if it’s finished” diye bitiyordu. Artık araya yeni bir adım girdiyse ya da adıma sen izin verdiysen tekrar sayılmıyor. Yine de durursa **Carry on** ile sürdürebiliyorsun.
- **Görev çubuğu yanındaki düğmeyi engelleyebiliyordu.** Saat ve simgeler değişince, hemen üstündeki düğme de değişmiş sayılıyordu.
- **Güncelleme, değişiklikleri silebilirdi.** Opensky artık orijinalin kurulum dosyasını önermiyor, yalnızca bu deponun sürümlerine bakıyor.
- **Bazı testler boşuna kalıyordu.** İki test, bilgisayar yoğunken ya da önde başka bir pencere varken hata veriyordu.

### Orijinal projeden alınanlar

Bunlar, 31 Aralık 2026’da orijinal projede henüz birleştirilmemiş düzeltmeler. Tek tek incelenip eklendi.

| Düzeltme | Yazan |
| --- | --- |
| Tıklamanın sonucu, ekran durulduktan sonra kontrol ediliyor | [MoncefAfif · 1165](https://github.com/saadkamal/opensky/pull/1165) |
| Yakından bakarken yalnızca yapılabilecek adımlar sunuluyor | [MoncefAfif · 1207](https://github.com/saadkamal/opensky/pull/1207) |
| Yerel modellere yapamayacakları yakından bakma adımı sunulmuyor | [kristoff-ZZH · 1200](https://github.com/saadkamal/opensky/pull/1200) |
| Windows’ta düğmeler daha hızlı okunuyor | [BusanGukbap · 1181](https://github.com/saadkamal/opensky/pull/1181) |
| Windows’ta bir anlık pencere değişimi görevi durdurmuyor | [mantexz · 1072](https://github.com/saadkamal/opensky/pull/1072) |
| Numaralı düğmelerde tam orta nokta kontrol ediliyor | [MoncefAfif · 1233](https://github.com/saadkamal/opensky/pull/1233) |
| Benzer bir düğme belirince numara eski düğmede kalıyor | [MoncefAfif · 1209](https://github.com/saadkamal/opensky/pull/1209) |
| İsteğin sonundaki “Stop!” ve “Never mind” anlaşılıyor | [saadkamal ve FieldHacker · 1242](https://github.com/saadkamal/opensky/pull/1242) |
| Ses tanıma zaman aşımına uğrarsa yarım komut çalışmıyor | [MoncefAfif · 1206](https://github.com/saadkamal/opensky/pull/1206) |
| Ses tanıma açılışta takılırsa bekleme sona eriyor | [MoncefAfif · 1234](https://github.com/saadkamal/opensky/pull/1234) |
| “Hey Opensky” kapatılınca bekleyen ses siliniyor | [MoncefAfif · 1229](https://github.com/saadkamal/opensky/pull/1229) |

## Test sonuçları

31 Aralık 2026’da bir Windows 11 bilgisayarda, gerçek Hesap Makinesi’nde:

| Model | Bağlantı | Doğru tuş | 47 × 6 |
| --- | --- | ---: | ---: |
| **Claude Sonnet 5.6** | Claude Code | 10/10 | 3/3 |
| GPT-6 Luna | ChatGPT | 10/10 | 0/7 |
| DeepSeek V4.1 Flash | Evren | 8/10 | 0/3 |
| Qwen 3.8 Flash Next | Evren | 3/10 | 0/3 |

Birkaç adımlı işler için Claude’u öneriyorum. Çarpma işlemini 32–34 saniyede bitirdi. [Bütün ölçümler (İngilizce)](../docs/desktop-benchmarks.md#where-a-real-ai-points)

**Denenmeyenler:** Mac, Linux, mikrofon ve Gemini.

## Kurulum

Bu sürümün hazır kurulum dosyası yok, kaynak koddan çalışır. [Node.js 24](https://nodejs.org) ve Git gerekir.

```sh
git clone https://github.com/RedRiveRR/opensky-redriver.git
cd opensky-redriver
node scripts/check-lockfile.js
npm ci --ignore-scripts
npm start
```

Yapay zekânı kurulumda ya da sonradan **Settings → Your AI → Switch** altından seç. Claude için önce [Claude Code](https://claude.com/claude-code) kurulu ve oturumu açık olmalı.

- **Ses.** Yazıyla kullanım hemen çalışır. Konuşmanın bilgisayarında yazıya çevrilmesi için ses sunucusunu `npm run whisper` ile derlemen gerekir. Bu sürümde denenmedi.
- **Orijinal Opensky de kuruluysa** ayarları ortak kullanırlar. İkisini aynı anda açma.
- [Orijinal kılavuzdaki](../README.md) indirme bağlantıları orijinal uygulamayı kurar. Buradaki değişiklikler onda yoktur.

## Bilmen gerekenler

- **Opensky gerçek fareyi ve klavyeyi kullanır.** Özel pencereleri kapat ve ne yaptığını izle. **Stop** ya da <kbd>Esc</kbd> durdurur.
- **Seçtiğin yapay zekâ ekran görüntünü alır.** Kime ne gittiğini [SECURITY.md](../SECURITY.md#what-leaves-your-computer) anlatır.
- **Evren istekleri kaydeder** ve şartları kişisel ya da gizli bilgi göndermeyi yasaklar. Ekranda özel bir şey varken kullanma.
- **Claude Code bağlantısı kendi üyeliğin içindir.** Bunu bir masaüstü uygulamasından kullanmanın Anthropic’in şartlarındaki yeri tam açık değil.

## Orijinaldeki yenilikleri almak

```sh
git remote add upstream https://github.com/saadkamal/opensky.git
git fetch upstream
git merge upstream/main
npm ci --ignore-scripts
npm run check
```

## Lisans

[MIT](../LICENSE). Opensky’yi Saad Kamal ve Opensky’ye katkıda bulunanlar yaptı. Bu sürümdeki hatalar için onlara değil, buraya yaz.
