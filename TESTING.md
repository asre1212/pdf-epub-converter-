# Verification record

Verified 2026-12-05 with generated synthetic documents only. No private document or conversion output is committed or uploaded. Fixture files, downloaded browser engines and results stay in ignored `test-results/`.

## Optional searchable PDF text release

**Add searchable, reflowable text** is a native PDF-only checkbox, unchecked for each newly chosen file. Tests verify keyboard Space activation, accessible label, hidden control for EPUB input, reset between files, default fixed-layout output and explicitly selected reflowable output. No stored preference changes the default.

Chromium and WebKit mobile UI tests pass for real selectable PDF text, joined wrapped lines, inferred paragraphs/headings, column order, safe escaped literal markup, mixed native/scanned pages and image-only PDFs. Independent ZIP/XML checks confirm EPUB 3 reflowable metadata, semantic XHTML, responsive images, no fixed viewport, all spine pages and valid CRCs. Browser text search selects “café”; selected text is actual text, and increasing font size at a narrower viewport increases layout height. Latin accents, Greek, Cyrillic and Chinese are present in the extracted XHTML with source Unicode mappings. A text EPUB converted back to PDF retains selectable Latin/Greek/Cyrillic text and reading order. The bundled PDF font does not cover Chinese; the existing font-coverage warning appears, so this is not a claim of universal PDF script support or source-font/style preservation.

The public [W3C two-column reading-order example](https://www.w3.org/WAI/WCAG22/working-examples/pdf-reading-order/reading-order-2cols-word.pdf) passes the expected **List → Header One → Another list → Another Header One** order in both engines. It is an optional local test fixture, never committed or rehosted. Complex reading order remains best effort.

A five-page mixed PDF produces five ordered spine items, four pages of extracted text and one clearly labeled image-only page. The scan and a figure-bearing text page each retain a full-page raster reference; independent per-band pixel comparisons verify the actual images. An entirely scanned PDF visibly reports **images only — not searchable**, and its EPUB contains the page image and no-OCR explanation. No page or detected figure is silently omitted. Image references are not reconstructed inline figures, and their pixels are not searchable.

A **601-page selectable-text PDF** converts through the real UI in both engines, with every numbered page verified in order. Mid-document cancellation and successful retry work. A valid single-page PDF with excessive in-page text triggers the separate **2 MiB extracted-markup guard**, then a normal conversion succeeds. Reader cancellation passes an Error reason as required by PDF.js, and document abort closes the active text stream before terminating its worker, avoiding stranded pending reads. New logical text-working and XHTML byte budgets bound work without adding a page-count cap. The text option also accepted real **33.0 MiB and 494.4 MiB** synthetic raster PDFs in Chromium, honestly reporting image-only output, preserving all 1/15 pages, and keeping main-thread Blob reads at or below 64 MiB. Their page-image payloads exactly match the independently verified default-mode outputs; there is no new image-quality reduction. The near-limit searchable-package fallback passes EPUBCheck. This does not establish that a 500 MiB file fits an iPhone. The current default mode also completed the **1,001-page PDF → EPUB → PDF** roundtrip online/offline in Chromium, with all raster sequence markers independently verified.

Offline reload completes both the text option and the unchecked default. The extracted XHTML is byte-identical online/offline within each engine. Runtime requests remain app-origin asset GETs only; no documents, results or remote EPUB resources are sent. The existing update suite still protects an active conversion, unsaved output and another tab's selected file, then updates/reloads safely and remains available offline. Original mobile suites pass in Chromium and WebKit for both directions, Files/download/share invocation, error recovery and 320/390/768 CSS-pixel widths.

Official **EPUBCheck 5.4.0: 0 fatals, 0 errors, 0 warnings** on the native, mixed, scanned, 601-page, W3C and default fixed-layout exports. Independent PyMuPDF/Pillow checks verify actual text and image content. As a synthetic size example, the 1,529,380-byte three-page text PDF produces a 4,922-byte reflowable EPUB rather than the 153,406-byte Chromium fixed-layout EPUB; text is retained as Unicode, without rasterizing or lowering its quality. Output is never matched to input size.

No physical iPhone or Apple Books is attached: these are mobile-viewport Chromium/WebKit tests. Actual iOS Files/share/Home Screen behavior and mobile memory still require device checks. At the original searchable-text release, OCR was not included. The later separate optional OCR shipment is recorded in SHIPMENTS.md; it still adds no OCR startup download. [OCR.md](OCR.md) explains the primary-library findings and physical-iPhone memory/time/accuracy validation needed for a reliable opt-in OCR follow-up. Neither scan recognition nor universal formatting/reading order is claimed.

Reproduce with `python3 tests/text-fixtures.py`, `node tests/text.mjs`, and `python3 tests/check_text.py`. Set `TEST_BROWSER=webkit` with an installed engine, or `LIVE_URL` for production. With the existing large fixtures generated, `TEST_LARGE_TEXT=1` also exercises the 33/494 MiB PDF inputs in the text option. To include W3C, download the linked public PDF to `test-results/text/w3c-columns.pdf` and set `TEST_W3C=1`. Validate the generated `test-results/text/*-*.epub` files with the official EPUBCheck jar. All fixtures/results stay local and ignored.

## Page, image, section and entry quotas removed

The former 200-page PDF rejection and the indirect 400-image / 500-section / 2,000-entry cutoffs have been removed. The current synthetic fixture is **1,001 numbered PDF pages**. Its fixed-layout EPUB has **1,001 spine sections, 1,001 distinct page images and 2,006 ZIP entries**, and it converts back into a **1,001-page PDF** through the actual mobile-style UI, online and after offline reload. This crosses all former count thresholds. Counts still describe progress and order; no application count quota replaces them.

Every raster page carries a binary sequence marker. Independent checks verify all page markers, complete EPUB spine/navigation order, archive CRCs and roundtrip PDF page count/order. OCR additionally checks readable titles before and after the old 200/400/500 boundaries and on the last page. Online/offline payloads match within each tested engine. Tests use Chromium and WebKit mobile emulation, not a physical iPhone.

Sequential loading and existing byte/pixel/output protections remain. New 32 MiB cumulative markup and logical layout-work budgets bound the structural exposure previously constrained by counts. The work budget uses a conservative 192-byte allowance per visited node plus UTF-16 text storage; it is not a guarantee about exact heap usage. A direct reader test accepts 3,001 tiny archive entries within the directory-byte budget, while still checking consumed checksums, overlaps, cancellation and dishonest expansion sizes.

Genuine excessive resources are tested through the UI: a valid 25-megapixel PNG, a chapter over 2 MiB, a stored resource of 64 MiB + 1 byte, more than 2 MiB of central-directory metadata, more than 32 MiB of consumed markup, and excessive valid element structure. Each is rejected for its actual byte/pixel/work guard, and a subsequent normal conversion succeeds. Oversized PNG construction streams repeated rows, avoiding an unnecessary decoded-image allocation in the fixture generator.

Mid-document cancellation, successful recovery, native-download behavior and user-activation-preserving share invocation remain covered. Safe-update tests protect an active conversion, unsaved output and another tab’s selected file before safely updating/reloading; the updated app remains usable offline. No input document or conversion output is uploaded.

The earlier 257-page tests exposed a WebKit canvas-transform issue; explicit identity state and an opaque readback-optimized canvas remain enabled. Independent page-content checks, rather than page counts alone, verify the result.

There is no unlimited-memory claim. Remaining ceilings are resource/structural bytes, decoded pixels, working-image bytes, file/output size, device memory and ZIP32 format constraints. ZIP32’s 65,534-file format boundary permits at most 32,765 Folio PDF pages per exported EPUB before other guards; package XML and directory-byte limits may be reached earlier depending on actual metadata. See README for exact values.

## 500 MB release

The UI accepts PDF and EPUB sources up to **500 MiB (524,288,000 bytes)**. The test set includes actual raster illustration books with readable page numbers, not padding added merely to inflate a file. Near-limit sources contain 15 PDF pages and 16 EPUB chapters/images.

| Source | Source MiB | Chromium output MiB | WebKit output MiB |
| --- | ---: | ---: | ---: |
| PDF, above former ceiling | 33.0 | 0.60 EPUB | 0.60 EPUB |
| EPUB, above former ceiling | 30.5 | 0.99 PDF | 1.29 PDF |
| PDF, near new ceiling | 494.4 | 9.0 EPUB | 9.0 EPUB |
| EPUB, near new ceiling | 488.2 | 15.7 PDF | 20.5 PDF |

Both Chromium and WebKit 26 completed all four conversions through the actual touch/mobile UI at 390×844. Above-30 MB sources also converted after offline reload in both directions. Chromium uses the network-offline toggle; WebKit uses a stopped origin server because its automation offline toggle can return an engine-internal navigation error.

Instrumented main-thread `Blob.arrayBuffer()` calls reject any read over 64 MiB. Actual maximum reads for the near-limit PDF were **34,340,864 bytes** (about 32.8 MiB), and **262,144 bytes** for the near-limit EPUB. Every included source image was consumed; this demonstrates chunked/lazy input access, not constant total memory usage. PDF.js reserves a source-sized worker buffer and retains fetched source data, so real 500 MB PDFs may still exceed a phone’s memory.

Independent ZIP/XML/PyMuPDF/Pillow checks confirm every output page/image, reading order and selectable EPUB-to-PDF text. Tesseract recognizes the first and last synthetic scan markers after conversion. Encoded raster payload hashes match across repeated and offline conversions within each engine; file metadata/UUIDs are not required to match. Text remains text in EPUB-to-PDF output. JPEG quality remains 0.90, with the existing pixel bounds and lossless PNG/original-image choices when smaller.

A sparse file of **500 MiB + 1 byte** is rejected by the real UI before any Blob read, without allocating a 500 MB buffer. The former 201-page negative fixture now converts successfully; the PDF page-count rejection has been removed. Cancellation during both near-limit formats returns to the selected-file state, and subsequent conversions succeed.

## Regression and defensive parsing

Passed in mobile Chromium and WebKit:

- PDF→EPUB, EPUB 2/3→PDF, portrait/landscape pages, scans, embedded images and 3-page roundtrip.
- Offline reload followed by both conversion directions, cancellation and recovery.
- Password/copy protection, EPUB DRM, malformed PDF/XML, missing images, unsafe paths, entity declarations, expansion bombs, oversized inputs and wrong formats.
- Hostile scripts/events/frames/CSS/remote images remain inert. Test request logs show no document uploads or external resource requests.
- Share call preserves user activation; cancellation retains output; explicit download and Save-button download fallback work. Sharing is stubbed in automated tests, not a real iOS share sheet.
- No horizontal overflow at 320, 390 and 768 CSS pixels.

Lazy ZIP reader checks additionally prove unused entries are not read, consumed resources require correct checksums, dishonest declared inflation sizes and overlapping entries are rejected, and cancellation is honored.

Service-worker update checks prove an installed update waits during conversion and for unsaved output, respects another tab with an open document, activates/reloads automatically once all tabs are safe, and remains usable offline without reinstalling.

Independent small-fixture comparisons use per-band pixel differences so a mostly-white page cannot hide moved, flipped or missing text. A shared-font cleanup regression caught during development was fixed; shared font state is retained while individual page buffers are released.

Official EPUBCheck 5.4.0 reports **0 fatals, 0 errors, 0 warnings** on generated small and near-limit fixed-layout EPUBs. `npm audit --omit=dev` reports **0 vulnerabilities** at verification time.

## Limits and device coverage

These are **browser-engine tests with mobile emulation, not physical iPhone tests**. Safari Home Screen installation, native Files picker behavior, actual iOS share-sheet/Files saving and memory/eviction behavior still need physical-device verification. A file below 500 MB can fail because of device memory or the separate byte/archive/resource/output protections documented in the app and README. PDF conversion has no fixed page-count cap. The image, section and application ZIP-entry count quotas are removed. Actual byte/pixel/working-memory and ZIP32 constraints still apply in both directions. The ZIP32 output entry ceiling is checked explicitly; package-size accounting includes local headers, central directory and end records. SVG, publisher fonts/CSS, complex layout and universal script coverage retain their documented limitations. Save output before manually closing or reloading the app.

Reproduce with `tests/fixtures.py`, `tests/mobile.mjs`, `tests/zip-reader.mjs`, `tests/updates.mjs`, `tests/large-fixtures.py`, `tests/large.mjs`, `tests/check_outputs.py` and `tests/check_large.py`, `tests/long-fixture.py`, `tests/long.mjs`, `tests/check_long.py` and `tests/zip-writer.mjs`, `tests/resource-fixtures.py` and `tests/resources.mjs`. Use `LIVE_URL` for production testing, `TEST_BROWSER=webkit` for WebKit, and `CHROME_PATH` if using a local Chromium executable. The optional `TEST_IGNORE_CERT_ERRORS=1` test-only flag accommodates the managed HTTPS proxy in this environment; it does not alter the app.
