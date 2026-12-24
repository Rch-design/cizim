# cizim

Alçıpan / plâtrerie işleri için plan çizimi, metraj, devis ve fatura uygulaması (v1).
Arayüz Türkçe, devis ve fatura belgeleri Fransızca.

## Çalıştırma

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # tsc + vite build -> dist/
npm run preview  # build çıktısını sunar
```

## Özellikler

- **Planlar**: çok odalı plan çizimi (oda taşıma, duvar sürükleme, ölçüye dokunup cm yazma, birleşik odalar,
  duvar tipi doublage / cloison / dokunulmayacak, duvar kalınlığı, plaka tipi standart / hydro / yangın,
  kapı ve pencere, kalem, geri al, yakınlaştırma). Net duvar / tavan / yalıtım alanı ve tahmini malzeme listesi.
  Çatı katı hesabı. Plan + metraj yazdırma (PDF).
- **Devis**: plandan tek tıkla (m² bazlı işçilik+malzeme satırları ve/veya ayrıntılı malzeme listesi),
  fiyat listesinden veya elle satır ekleme, bölüm başlıkları, HT / TVA / TTC (varsayılan TVA %0 →
  "TVA non applicable, article 293 B du CGI"), durum takibi.
- **Fatura**: devisten dönüştürme (bağlantılı kalır), ödeme durumu.
- **Numaralandırma**: `D-2026-001`, `F-2026-001` — yıl bazlı, silinse bile numara tekrar kullanılmaz.
- **Müşteriler**, **Ayarlar** (firma bilgileri, fiyat listesi, alt notlar, yedek indir / geri yükle,
  eski Placo Plan yedeğini içe aktarma).
- Veriler tarayıcıda `localStorage` içinde saklanır.

## Kod yapısı

```
src/
  plan/     geometry.ts (duvar/kenar hesapları), calc.ts (metraj, malzeme, çatı katı),
            render.ts (SVG çizimi), model.ts (düzenleme işlemleri), PlanCanvas.tsx, PlanEditor.tsx
  data/     types.ts, store.ts (localStorage + React hook), documents.ts (numara, toplamlar,
            plandan satır, devis -> fatura), entities.ts (müşteri, proje), defaults.ts (fiyat listesi)
  docs/     DocEditor.tsx, LinesEditor.tsx, DocumentView.tsx (yazdırılabilir A4 belge)
  pages/    Planlar, Müşteriler, Devis/Fatura listeleri, Ayarlar
```
