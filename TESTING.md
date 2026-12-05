# Verification record

Synthetic fixtures only. The local test artifacts remain under ignored `test-results/`; they are not deployed or committed. Production Pages publishes the same content-hashed runtime assets that were tested locally. The live site and its Ready offline state were also checked in the cloud browser.

Passed in Chromium and WebKit 26 with touch/mobile viewport emulation (2026-12-05):

- Choose/convert/download PDF→EPUB and EPUB 2/3→PDF through the actual UI.
- Mixed text, raster illustration, full-page scan, portrait/landscape pages, and final page preservation; PDF→EPUB→PDF roundtrip.
- Offline reload followed by successful conversions in both directions. Chromium uses the network-offline toggle; WebKit uses an actually stopped origin server because its automation offline toggle returned an engine-internal navigation error.
- Cancellation, retry, protection errors, malformed PDF/XML, missing images, unsafe archive paths, entity declarations, expansion bombs, oversized files, wrong formats, and recovery to subsequent conversions.
- Hostile EPUB scripts/events/iframes/CSS/remote images produce no external network requests; content is inert and warnings are shown.
- User-activation-preserving file-share invocation (test stub), share cancellation retaining output, explicit download, and Save button download fallback. This does not exercise a real iOS share sheet or Files app.
- Layout has no horizontal overflow at widths 320, 390, and 768 CSS pixels. Mobile screenshots were inspected.
- Update installed during a real PDF conversion does not interrupt it. Unsaved output blocks activation. Another tab with a selected file vetoes activation. After both tabs are safe, activation/reload succeeds without reinstall and the updated app reloads offline.

Independent PyMuPDF/Pillow/XML/ZIP checks:

- Every PDF page appears as a distinct EPUB spine item with an embedded JPEG and valid XHTML.
- Visual mean pixel error between the three original rendered pages and EPUB page JPEGs is 0.438, 0.412, and 0.325 out of 255, respectively.
- EPUB→PDF text is selectable; ALPHA/list/OMEGA/end markers follow the OPF spine order even when manifest ordering differs. Embedded raster images and bold/italic font spans are present.
- Roundtrip PDF has all 3 pages and a raster image on every page.
- Official EPUBCheck 5.4.0 reports **0 fatals, 0 errors, 0 warnings** on the generated fixed-layout EPUB.
- `npm audit --omit=dev`: **0 vulnerabilities** at verification time.

Remaining limits: no physical iPhone was available. Safari Home Screen installation, the native Files picker UI, real iOS share-sheet/Files saving and memory/eviction behavior still need device verification. Chromium/WebKit emulation and mocked sharing are not physical iPhone tests. SVG, publisher fonts/CSS, complex layout, and universal script coverage are intentionally limited as documented in the app and README. Save output before manually closing/reloading or allowing the OS to suspend/evict the app.
