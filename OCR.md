# Optional local English OCR

PDF conversion defaults to fixed-layout images. For OCR, explicitly check **Add searchable, reflowable text**, then **Recognize scanned pages (English OCR)**. The OCR checkbox is disabled until searchable output is selected; turning searchable output off also turns OCR off. Both start unchecked for every newly chosen file. OCR never silently switches the default layout.

Existing selectable text is reused. Image-only pages, and image-bearing pages with very sparse/incidental native text, are OCR candidates. Reliable native regions take priority when merging recognized words so an existing header is not duplicated. English recognition can omit words or make mistakes. Handwriting, other languages, faint/small print, rotated pages and complex reading order are not reliable. Every OCR page keeps its original page-image reference. Insufficient recognition leaves the page as a clearly labeled image, rather than dropping it or pretending it is searchable.

## Download and offline use

Pinned Tesseract.js/core **7.0.0** and `@tesseract.js-data/eng` **1.0.0** are built into versioned same-origin static URLs. No CDN, telemetry, document upload or external OCR service is used. The app's initial offline cache excludes all OCR assets. The first actual OCR candidate downloads about **14.1 MiB** of English data, one worker and compatible LSTM engine variants. Every downloaded asset is checked against its built SHA-256 and byte length before caching. No OCR model download occurs when OCR is off, or when an OCR-enabled document already has sufficient native text everywhere.

Static OCR assets use their own versioned CacheStorage cache and survive ordinary safe app updates. Only engine/model bytes are cached, never source images or recognized text. Once setup finishes, a fresh worker can recognize scans after an offline reload. Incomplete setup or storage eviction is reported honestly: connect once and finish setup again. The normal **Ready offline** indicator refers to the base app; it is not a promise that an unused OCR model is installed. iOS can evict either cache.

## Bounded work and cancellation

One native browser Worker is reused for a conversion and terminated at completion, failure or cancellation, including initialization. Folio uses the pinned Tesseract worker message protocol directly so it has the worker handle immediately, without global Worker overrides, nested workers, or an uncancellable initialization promise. A dependency upgrade must rerun these protocol/recognition tests.

Pages rasterize serially at no more than **2 megapixels** for OCR, with a 3000-pixel width / 4000-pixel full-page height bound. Only text/TSV output is requested; large hierarchy/image/debug outputs are disabled. TSV is limited to a separate 2 MiB result budget. Confidence and text-amount checks control whether recognition is usable; original images are retained even for successful recognition. Native text/XHTML, input/output, archive and decoded-image safeguards remain. There is no new fixed page-count cap.

A single worker still uses substantial WASM memory. PDF.js also retains source data. OCR can exhaust an iPhone earlier than ordinary conversion, including below the 500 MiB acceptance limit. Page/pixel bounds and a single worker are not an unlimited-memory guarantee. Keep Folio open, check the result, and split large books when needed.

## Verification and primary references

Actual Chromium/WebKit mobile UI tests cover cold setup/initialization cancellation, active recognition cancellation/retry, native text reuse, a scan with an incidental native header, insufficient text fallback, offline reload recognition, cache eviction recovery, one-worker peak, default off/no OCR requests, and source/output privacy. Synthetic scanned print is slightly skewed and blurred. A genuine public-domain [1910 Pippa Passes scan](https://commons.wikimedia.org/wiki/File:Pippa_Passes_1910.djvu), page 20, additionally exercises historical print; recognized body text is readable but some faint words/header text are omitted. This is not perfect transcription. Fixtures and outputs are local/ignored.

There is no attached physical iPhone or Apple Books session. These are mobile browser-engine tests; iOS memory, thermal/battery behavior, real Files/share/Home Screen behavior and broad scan accuracy still need physical-device testing. No iPhone time or peak-memory guarantee is made.

Upstream [API](https://github.com/naptha/tesseract.js/blob/v7.0.0/docs/api.md), [performance guidance](https://github.com/naptha/tesseract.js/blob/v7.0.0/docs/performance.md) and [worker source](https://github.com/naptha/tesseract.js/blob/v7.0.0/src/worker-script/index.js) inform the implementation. Tesseract.js accepts images, so PDF.js first produces a bounded local raster. A single reused worker follows upstream memory/performance guidance. Folio's explicit CacheStorage model cache replaces the worker's extra IndexedDB model copy. Core, worker and data-package license/attribution files are bundled beside the versioned assets.
