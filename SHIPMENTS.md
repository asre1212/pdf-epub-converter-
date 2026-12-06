# Optional-feature shipments

Changes are deployed separately, with a live production check before the next feature.

## 1 — Link existing PDF contents

The PDF-only checkbox starts unchecked for each file. It imports source PDF bookmark hierarchy and explicit/named destinations, orders sibling bookmarks by physical page while retaining their hierarchy, retains physical-page targets independently of printed page numbers, and adds tappable internal links over fixed-layout page images. In reflow mode, confidently intersecting native text runs become links; unmatched source links appear in a labeled fallback list. Destination anchors are stable source-page anchors. Imported navigation is labeled as source PDF bookmarks, not generated chapters.

External URLs/actions and unresolved destinations are omitted; original source scripts/markup never execute. A separate 2 MiB structural-byte budget bounds navigation parsing/packaging. Existing input, image, output, text and ZIP safeguards remain. A PDF without source bookmarks or link annotations still has every source page in EPUB navigation; this shipment does not guess printed contents or generate headings.

Verified through 390px mobile UI in Chromium/WebKit: checkbox keyboard label and per-file reset; default off; imported hierarchy; named and explicit destinations; a printed-page offset; real clicks on exported visible TOC links in fixed/reflow layouts; offline conversion and link targets; escaping and external-link omission. EPUBCheck validates exported packages. Source outlines with parent destinations after their descendants can still produce a reading-order warning; destinations are not falsified to hide that source inconsistency. Default format/Files/download/share/error/offline and safe-update regression suites remain enabled. No physical iPhone/Apple Books was available; cross-reader hotspot behavior still needs device verification. Test data is synthetic and remains local.

Reproduce: `python3 tests/nav-fixtures.py`, `node tests/nav.mjs`; set `TEST_BROWSER=webkit` or `LIVE_URL` as appropriate. Outputs stay in ignored `test-results/nav/`.

## 2 — Optional English scan recognition

Requires the independently selected searchable-text checkbox; default fixed layout remains unchanged. Uses one immediately cancellable Tesseract.js 7.0.0 native Worker, bounded page-at-a-time rasters, native-region reuse and confidence-based fallback. Engine/model assets are local/versioned, lazily downloaded (14.1 MiB), integrity checked and cached separately. App updates preserve that static cache; no document/image/text data is persisted or uploaded.

Actual Chromium/WebKit mobile UI recognition covers slightly skewed/blurred English scans, mixed native/raster pages, incidental native headers without duplication, insufficient text retained as images, cancellation during setup and recognition, recovery, worker peak one, offline reload and evicted-cache errors. OCR-off tests prove no OCR asset requests and unchanged fixed layout. Historical public-domain print additionally demonstrates readable body recognition and imperfect faint-text coverage. EPUBCheck validates OCR output; recognized EPUB text remains selectable when converted back to PDF. Safe-update tests also check static OCR cache retention. Original conversions, source navigation, Files/download/share and parsing safeguards remain regression tested.

OCR is English-only and fallible; original references stay available. No physical iPhone, Apple Books, battery/thermal or real-device memory benchmark was available. See OCR.md for exact choices and limits. Reproduce with `tests/ocr-fixtures.py` and `tests/ocr.mjs`; optional `TEST_PUBLIC_SCAN=1` uses the separately downloaded public-domain scan in ignored test-results/ocr/.

## 3 — Independent generated chapter bookmarks

The new checkbox remains unchecked per PDF and does not alter fixed/reflow selection or enable scan-body transcription. Native geometry and conservative English heading patterns identify candidates; scans can use the existing lazy English OCR engine on bounded heading regions. A separate evidence pass keeps compact metadata, skips repeated/ambiguous headers and verifies printed/scanned TOC links by unique real headings plus consistent Roman/Arabic physical-page offsets. Generated entries are explicitly labeled. Imported source navigation wins, with duplicate targets removed.

Native and raster fixtures cover no-source/no-TOC chapter discovery, four front-matter/chapter starts, numbering offsets, repeated-header rejection, fixed/reflow anchors, real visible-link taps, source/generated priority, default off/no startup OCR, cancellation/recovery and offline recognition. EPUBCheck validates generated packages. An early WebKit cancellation exposed PDF.js operator promises that could remain pending after worker teardown; explicit abort-aware awaits now release the UI while normal teardown completes. See CHAPTERS.md for algorithm, tests and limitations. No physical iPhone/Apple Books is attached.

## 4 — Icon-only update

The authored high-contrast book-and-arrows SVG is shared by the favicon and app header. Opaque PNG exports provide 32px browser fallback, 180px Apple touch, 192/512px PWA and a separate 512px maskable asset. Artwork sits inside the maskable safe circle. Versioned `folio-v2-*` URLs prevent reuse of old image URLs; existing app identity/scope and old icon assets remain for compatibility. Conversion runtime and workers are byte-identical to shipment 3.

The assets and manifest are checked for dimensions, opacity, contrast and safe area, and the normal mobile conversion/offline/update workflow is regression-tested after publication. iOS can retain an existing installed Home Screen icon even after app code updates. New installs use the new icon; existing app conversions/updates remain independent of the icon cache. Do not delete the app merely to receive converter updates. Actual installed-icon refresh was not verifiable without a physical iPhone.

Deployment record before the icon shipment: source links `71fb097` / `8b531bf69ed3fa3c`; OCR `fd16635` / `776af941f7a889cd`; chapter generation `f218275` / `d7a674d6bb340b60`. Each was deployed and production-regression verified before the next shipment began.
