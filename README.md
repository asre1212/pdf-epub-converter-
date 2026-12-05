# pdf-epub-converter-

Folio is a small, iPhone-first **PDF ↔ EPUB converter**. It runs in your browser, performs every conversion locally, and works offline after its first complete load. No document uploads, telemetry, accounts, API keys, or paid services.

## Use on iPhone

Open [Folio](https://asre1212.github.io/pdf-epub-converter-/) in Safari. Choose a file using the native Files picker, tap Convert, then tap **Save to Files**. On supported iOS versions this opens the system share sheet; choose **Save to Files** there. A separate **Download a copy** control remains available when file sharing is unsupported or fails. Cancelling the share sheet keeps the output available.

Use Safari → Share → **Add to Home Screen** to install. Wait for **Ready offline** before going offline. Initial offline setup caches about 9 MB of app libraries, fonts, character maps, and decoders. Documents and conversion results are never put in the service worker cache or persisted by the app. Save a result before closing/reloading; iOS can evict app memory or offline storage.

Updates download on later online visits. They wait during conversions and while a selected document or converted output remains open. Every open Folio tab must report that it is safe before the waiting worker activates. When safe, the app updates and reloads without reinstalling. A download or successful share call cannot prove that a user saved the file, so Folio retains output until **Convert another file** explicitly clears it.

## Conversion behavior

- **PDF → EPUB:** PDF.js renders every page sequentially, including scans, into a valid fixed-layout EPUB 3. JPEG pages retain orientation/aspect ratio with up to 4 megapixels per page. The EPUB contains navigation, page navigation, viewport metadata, manifest and spine entries for all pages. This is image-based: no OCR, reflow, searchable text, interactive PDF forms, attachments, or accessibility text reconstruction.
- **EPUB 2/3 → PDF:** Parse the container/package and follow the complete spine order. Produce selectable text with headings, lists, bold, italics, paragraphs, and embedded PNG/JPEG/GIF/WebP raster images. Images are bounded and converted locally. Publisher stylesheets, complex tables/layouts, embedded fonts, SVG, audio, video, active content, and remote/data-URL images are not reproduced. Conversion notes identify omitted active/remote/unsupported content. Bundled Roboto fonts cover common Latin/Greek/Cyrillic text; other scripts or symbols may render incorrectly and trigger a warning. Complex script shaping and right-to-left publication layout are not guaranteed.
- Password-protected PDFs, PDFs restricting copying, ZIP encryption, and EPUB DRM are rejected honestly. Font-obfuscation metadata is tolerated only for the two standard font-obfuscation algorithms; publisher fonts are not used or deobfuscated.
- Input limits: 30 MB, 200 PDF pages, 2,000 archive entries, 100 MB total expanded EPUB, 30 MB per entry, maximum compression ratio 250:1 for entries above 1 MB, 2 MB per XML/chapter file, 500 spine items, 2 million text characters, 400 raster images, 16 megapixels per source image, and 80 MB output. A device may run out of memory sooner; split large books first.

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

Builds pin dependencies in `package-lock.json`. All runtime dependencies, PDF worker code, fonts, CMaps, WASM and licenses are copied/bundled into `dist`; nothing loads from a CDN. A content hash versions the service worker cache. `dist`, downloaded test engines, local fixtures, and conversion outputs are excluded from Git.

The repository preserves the original README heading and existing initial commit. `.github/workflows/pages.yml` builds and publishes `dist` via GitHub Actions when `main` changes. Pages source must be **GitHub Actions**. No server is needed.

## Verification

The fixtures are generated synthetic documents only. Python fixture/output checks use PyMuPDF, Pillow and pypdf; UI tests use Playwright.

```sh
python3 tests/fixtures.py
# Install Playwright Chromium or set CHROME_PATH to an available executable.
npm test
node tests/updates.mjs
python3 tests/check_outputs.py
# Optional official independent EPUB validation:
java -jar /path/to/epubcheck.jar test-results/from-pdf.epub
```

See [TESTING.md](TESTING.md) for observed results and remaining device checks. `LIVE_URL` can point the mobile UI suite at production. No fixture or output files are published.
