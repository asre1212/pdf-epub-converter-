# pdf-epub-converter-

Folio is a small, iPhone-first **PDF ↔ EPUB converter**. It runs in your browser, performs every conversion locally, and works offline after its first complete load. No document uploads, telemetry, accounts, API keys, or paid services.

## Use on iPhone

Open [Folio](https://asre1212.github.io/pdf-epub-converter-/) in Safari. Choose a file using the native Files picker, leave the optional searchable-text checkbox unchecked for the original page layout, tap Convert, then tap **Save to Files**. For PDFs with selectable text, check **Add searchable, reflowable text** before converting if you want text that can reflow and be searched. The checkbox starts unchecked for each newly chosen file. On supported iOS versions this opens the system share sheet; choose **Save to Files** there. A separate **Download a copy** control remains available when file sharing is unsupported or fails. Cancelling the share sheet keeps the output available.

Use Safari → Share → **Add to Home Screen** to install. Wait for **Ready offline** before going offline. Initial offline setup caches about 9 MB of app libraries, fonts, character maps, and decoders. Optional English OCR has a separate first-use download of about 14.1 MiB and becomes available offline after setup completes; no bulk OCR download happens at startup. Documents and conversion results are never put in the service worker cache or persisted by the app. Save a result before closing/reloading; iOS can evict app memory or offline storage.

Updates download on later online visits. They wait during conversions and while a selected document or converted output remains open. Every open Folio tab must report that it is safe before the waiting worker activates. When safe, the app updates and reloads without reinstalling. A download or successful share call cannot prove that a user saved the file, so Folio retains output until **Convert another file** explicitly clears it.

## Conversion behavior

- **PDF → EPUB, default:** PDF.js renders every page sequentially, including scans, into a valid fixed-layout EPUB 3. JPEG or PNG pages retain orientation/aspect ratio with up to 4 megapixels per page. Navigation, page navigation, viewport metadata, manifest and spine include all pages. This default is image-based; it does not make the text searchable or reflowable.
- **PDF → EPUB, optional searchable text:** The PDF-only **Add searchable, reflowable text** checkbox is unchecked for every newly chosen file and has a native keyboard/screen-reader label. PDF.js streams real Unicode text items one page at a time. Geometry/direction infer basic paragraphs, headings, word spacing, wrapped lines and a clear two-column gutter. The EPUB 3 contains semantic XHTML text and responsive images, without a fixed viewport or fixed text dimensions. EPUB readers can select/search the text and change font size. Original fonts, precise formatting, tables, mathematical/complex layout, vertical/rotated text and universally correct reading order are not promised. Source font emphasis is best effort where exposed by PDF.js.
- **Mixed/scanned PDFs:** Pages with no usable selectable text remain labeled page images; detected figures, visual paths, unusual orientation or replacement glyphs retain a full-page image reference alongside extracted text. Figures are preserved as page references rather than reconstructed inline illustrations. The result explicitly identifies image-only pages and unsearchable image content. Entirely scanned inputs remain images and are clearly labeled **not searchable**. With OCR unchecked, no recognition is attempted; an existing erroneous/incomplete OCR layer may also be extracted. Interactive PDF forms/attachments are not reconstructed. The separate English OCR checkbox requires searchable output, downloads its static engine/model only when needed, and can recognize image-only or sparsely labeled scans. It retains original images and warns about errors or insufficient text. See [OCR behavior and device limits](OCR.md).
- **EPUB 2/3 → PDF:** Parse the container/package and follow the complete spine order. Produce selectable text with headings, lists, bold, italics, paragraphs, and embedded PNG/JPEG/GIF/WebP raster images. Images are bounded and converted locally. Publisher stylesheets, complex tables/layouts, embedded fonts, SVG, audio, video, active content, and remote/data-URL images are not reproduced. Conversion notes identify omitted active/remote/unsupported content. Bundled Roboto fonts cover common Latin/Greek/Cyrillic text; other scripts or symbols may render incorrectly and trigger a warning. Complex script shaping and right-to-left publication layout are not guaranteed.
- **Optional PDF navigation:** “Link existing PDF contents” imports author bookmarks and safe internal links. “Auto-generate chapter bookmarks” independently finds confident English chapter headings, optionally using lazy OCR for scanned heading candidates without forcing reflow. Source destinations win when both are selected. Printed/scanned TOC links require unique heading matches and consistent physical-page offsets. Ambiguous items are skipped; every page remains. See [chapter behavior and limits](CHAPTERS.md) and [separate shipment evidence](SHIPMENTS.md).
- Password-protected PDFs, PDFs restricting copying, ZIP encryption, and EPUB DRM are rejected honestly. Font-obfuscation metadata is tolerated only for the two standard font-obfuscation algorithms; publisher fonts are not used or deobfuscated.
- Input ceiling in both directions: **500 MiB (524,288,000 bytes)**, shown as 500 MB in the interface. This is file acceptance, not a guarantee that every 500 MB book fits every phone. Output size is chosen by content; it is never padded or scaled to match the source.
- There are **no application quotas for pages, reading-order sections, image occurrences, or ZIP entry counts** in either direction. Long documents process in order and can be cancelled. Counts are used for progress and navigation, plus the ZIP format’s own fields.
- Independent protections remain: a 2 MiB ZIP central directory, 1 GiB total declared expanded EPUB, 64 MiB per resource (packed or expanded), 250:1 expansion above 1 MiB, 2 MiB per XML/chapter resource, 32 MiB cumulative consumed markup bytes, a 32 MiB logical layout-work budget, 2 million text characters, 16 megapixels per decoded source image, a 96 MiB aggregate optimized EPUB-image budget, and 256 MiB output. PDF range reads are serialized and capped at 64 MiB. Optional text extraction additionally has an 8 MiB per-page logical text-working budget, 2 MiB per-page extracted XHTML budget and 32 MiB total extracted XHTML budget. Oversized text fails clearly without silently truncating it; leave the text option unchecked or split the PDF. Path, header, overlap, checksum, encryption and zip-bomb checks remain in force.
- These are not unlimited files or unlimited memory. Device memory and actual resource/metadata sizes can stop a conversion below the input/output ceilings. The logical layout budget charges 192 bytes per visited node plus two bytes per text code unit; it bounds structural work rather than measuring exact JavaScript heap usage. Images decode and normalize one at a time; the PDF backend drops decoded PNG data after embedding, while optimized encoded resources remain under the image budget.
- ZIP32 supports at most 65,534 entries in this app; ZIP64 is not implemented. Default fixed-layout output uses two resources per PDF page plus four shared files, permitting at most **32,765 pages** from the ZIP32 fields alone. Optional text output uses one XHTML file per page plus an image only when needed (up to 65,530 all-text pages from ZIP32 alone). Actual text, metadata, byte and device-memory budgets can be reached far earlier. The 2 MiB package-XML and central-directory limits can also stop very large roundtrips based on actual metadata size, not a page quota. The writer counts complete headers and directory bytes before adding each entry. Split or simplify a book that reaches a real resource or format boundary.


## Large-file handling and compression

PDF input uses `PDFDataRangeTransport` over local `File.slice()` reads. Reads are serialized, auto-fetch/stream download is disabled, and each request is capped at 64 MiB. **PDF.js still reserves a source-sized byte array in its worker and retains fetched source ranges.** A fully used 500 MB scanned PDF can therefore require hundreds of megabytes plus rendering memory and fail on an iPhone. This is not constant-memory PDF processing. The app avoids first creating a whole-file ArrayBuffer on the main thread and reads no remote document URL.

EPUB input reads a small ZIP tail and directory, validates the full manifest/central directory, then opens only container, package, encryption, spine and referenced image resources. Unused attachments/fonts are not decompressed. Local headers, bounds and CRC are verified when a resource is consumed. Stored resources remain File-backed Blob slices, with CRC read in 256 KiB chunks. Deflated resources are inflated in 16 KiB compressed chunks into bounded Blob parts and checked against declared size and checksum. A dishonest expansion is rejected as soon as the bounded chunk output exceeds its declared limit. The entire ZIP is never unpacked or copied into memory.

PDF pages needing images render one at a time at the existing maximum 144 dpi / 4 megapixels / 4096 pixels per edge. The app compares quality-0.90 JPEG with lossless PNG and keeps the smaller; text/line-art pages can remain lossless. A Blob ZIP writer references each completed image and small headers without a second contiguous full-output ZIP allocation. Per-page canvas/image buffers are released; shared font state remains valid between pages.

EPUB text remains selectable. Images retain the existing 2000-pixel-long-edge / quality-0.90 policy. Smaller existing PNGs and JPEGs are preserved when appropriate, avoiding an unnecessary lossy generation; EXIF images are normalized. Optimized images cross to the PDF worker as immutable Blobs, then binary buffers, avoiding base64 expansion. Main-thread image references are dropped after the worker acknowledges loading them. PDF text streams are compressed, and PDF output is collected as Blob parts rather than concatenated into one final Buffer. PDF layout and optimized image resources still occupy bounded memory; output assembly is not a guarantee against OS memory eviction.


## Privacy and parsing

Original EPUB markup never enters the live document or a frame. XML is parsed inertly, external DTD declarations are removed and custom/internal entities are rejected, and a small text/image representation is constructed from supported elements. Scripts, events, frames, forms, external CSS and external assets cannot execute or load. ZIP headers, bounds, names, duplicates, checksums, encryption and expansion limits are checked before use. Archive paths remain inside the archive. PDF.js uses a local worker with evaluation/XFA disabled and strict error handling. PDF creation runs in a separate, cancellable worker. CSP restricts network connections to the app origin; bundled WebAssembly decoders are allowed. Hosting necessarily requests app assets from GitHub, which may log site visits; file contents do not leave the device.

These limits reduce exposure to malformed private documents, but do not guarantee processing every PDF or EPUB. Browser/library bugs and mobile memory limits remain possible.

## Development

Node 22+:

```sh
npm ci --ignore-scripts
npm run build
python3 -m http.server 8080 --directory dist
```

Builds pin dependencies in `package-lock.json`. All runtime dependencies, PDF worker code, fonts, CMaps, WASM and licenses are copied/bundled into `dist`; nothing loads from a CDN. A content hash versions the service worker cache. `dist`, downloaded test engines, local fixtures, and conversion outputs are excluded from Git. Font licenses remain bundled.

The repository preserves the original README heading and existing initial commit. `.github/workflows/pages.yml` builds and publishes `dist` via GitHub Actions when `main` changes. Pages source must be **GitHub Actions**. No server is needed.

## Verification

The fixtures are generated synthetic documents only. Python fixture/output checks use PyMuPDF, Pillow and pypdf; long-output OCR checks additionally require Tesseract on PATH; UI tests use Playwright.

```sh
python3 tests/fixtures.py
python3 tests/text-fixtures.py
# Install Playwright Chromium or set CHROME_PATH to an available executable.
npm test
node tests/text.mjs
python3 tests/check_text.py
node tests/updates.mjs
python3 tests/check_outputs.py
python3 tests/long-fixture.py
python3 tests/resource-fixtures.py
node tests/long.mjs
python3 tests/check_long.py
node tests/zip-writer.mjs
node tests/zip-reader.mjs
node tests/resources.mjs
# Large real synthetic raster books (about 1 GB total fixtures; never uploaded):
python3 tests/large-fixtures.py
node tests/large.mjs
python3 tests/check_large.py
# Optional official independent EPUB validation:
java -jar /path/to/epubcheck.jar test-results/from-pdf.epub
```

See [TESTING.md](TESTING.md) for observed results and remaining device checks. `LIVE_URL` can point the mobile UI suite at production. No fixture or output files are published.
