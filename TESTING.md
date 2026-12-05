# Verification record

Verified 2026-12-05 with generated synthetic documents only. No private document or conversion output is committed or uploaded. Fixture files, downloaded browser engines and results stay in ignored `test-results/`.

## PDF page-cap removal

The former 200-page PDF rejection is removed. A numbered **257-page** synthetic PDF was converted through the actual mobile-style UI to fixed-layout EPUB 3, then back to a **257-page PDF**, both online and after offline reload. Chromium and WebKit use the same local-only conversion pipeline. Every raster page carries a binary sequence marker; independent checks verify all 257 markers, EPUB spine/navigation order, and all 257 roundtrip PDF pages. OCR additionally checks the readable titles on pages 1, 200, 201 and 257. Online/offline page payloads match within each engine.

The long WebKit test exposed intermittent canvas transform corruption that page counts alone would miss. An explicit identity transform and an opaque, readback-optimized CPU canvas fixed it; all page markers and visual checks are required before accepting the result. The render remains sequential with the existing pixel bounds and page buffers released after encoding.

Cancellation after at least ten rendered pages returns to the selected-file state, and a subsequent full offline roundtrip succeeds. Download and user-activation-preserving share invocation pass. Safe-update tests still protect an active conversion, unsaved output and another tab’s selected file, then activate/reload safely and remain usable offline. No source documents or output files are uploaded.

ZIP output accounts for the complete central directory and headers, and rejects ZIP32 entry-count overflow before producing an invalid file. The 500 MiB input limit and all independent pixel, resource, archive, image-working-budget and output guards remain. Very long files can still exceed these safeguards or available device memory; this release does not promise unlimited document lengths.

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

These are **browser-engine tests with mobile emulation, not physical iPhone tests**. Safari Home Screen installation, native Files picker behavior, actual iOS share-sheet/Files saving and memory/eviction behavior still need physical-device verification. A file below 500 MB can fail because of device memory or the separate page/archive/resource/output protections documented in the app and README. PDF conversion has no fixed page-count cap. A very long generated EPUB may still exceed the separate EPUB-input limits of 500 reading-order sections, 400 image occurrences or 2,000 ZIP entries when converting back. The ZIP32 output entry ceiling is checked explicitly; package-size accounting includes local headers, central directory and end records. SVG, publisher fonts/CSS, complex layout and universal script coverage retain their documented limitations. Save output before manually closing or reloading the app.

Reproduce with `tests/fixtures.py`, `tests/mobile.mjs`, `tests/zip-reader.mjs`, `tests/updates.mjs`, `tests/large-fixtures.py`, `tests/large.mjs`, `tests/check_outputs.py` and `tests/check_large.py`, `tests/long-fixture.py`, `tests/long.mjs`, `tests/check_long.py` and `tests/zip-writer.mjs`. Use `LIVE_URL` for production testing, `TEST_BROWSER=webkit` for WebKit, and `CHROME_PATH` if using a local Chromium executable. The optional `TEST_IGNORE_CERT_ERRORS=1` test-only flag accommodates the managed HTTPS proxy in this environment; it does not alter the app.
