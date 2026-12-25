# cizim

Alçıpan / plâtrerie işleri için çok odalı plan çizimi ve metraj uygulaması. Arayüz Türkçe.

Canlı adres: https://rch-design.github.io/cizim/ (`main`e her push'ta `.github/workflows/pages.yml` yeniden yayınlar). Veriler her cihazın kendi tarayıcısında saklanır; cihazlar arası taşımak için Planlar sayfasındaki yedek indir / geri yükle kullanılır.

## Çalıştırma

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # tsc + vite build -> dist/
```

## Özellikler

- **Planlar**: oda ekleme/taşıma, duvar sürükleme, ölçüye dokunup cm yazma, odaları birleştirme,
  duvar tipi (doublage / cloison / dokunulmayacak) ve kalınlığı, plaka tipi (standart / hydro / yangın),
  kapı ve pencere, kalem, geri al, yakınlaştırma. Net duvar, tavan ve yalıtım alanı, tahmini malzeme
  listesi, çatı katı hesabı, plan + metraj yazdırma (PDF).
- **Müşteriler**: müşteri kartları; planlar bir müşteriye bağlanabilir.
- Veriler tarayıcıda `localStorage` içinde saklanır.

## Kod yapısı

```
src/
  plan/   geometry.ts, calc.ts (metraj, malzeme, çatı katı), render.ts (SVG), model.ts,
          PlanCanvas.tsx, PlanEditor.tsx, SlopeCalculator.tsx
  data/   types.ts, store.ts (localStorage + React hook), entities.ts (müşteri, proje)
  pages/  ProjectsPage.tsx, ClientsPage.tsx
```
