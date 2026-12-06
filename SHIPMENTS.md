# Optional-feature shipments

Changes are deployed separately, with a live production check before the next feature.

## 1 — Link existing PDF contents

The PDF-only checkbox starts unchecked for each file. It imports source PDF bookmark hierarchy and explicit/named destinations, orders sibling bookmarks by physical page while retaining their hierarchy, retains physical-page targets independently of printed page numbers, and adds tappable internal links over fixed-layout page images. In reflow mode, confidently intersecting native text runs become links; unmatched source links appear in a labeled fallback list. Destination anchors are stable source-page anchors. Imported navigation is labeled as source PDF bookmarks, not generated chapters.

External URLs/actions and unresolved destinations are omitted; original source scripts/markup never execute. A separate 2 MiB structural-byte budget bounds navigation parsing/packaging. Existing input, image, output, text and ZIP safeguards remain. A PDF without source bookmarks or link annotations still has every source page in EPUB navigation; this shipment does not guess printed contents or generate headings.

Verified through 390px mobile UI in Chromium/WebKit: checkbox keyboard label and per-file reset; default off; imported hierarchy; named and explicit destinations; a printed-page offset; real clicks on exported visible TOC links in fixed/reflow layouts; offline conversion and link targets; escaping and external-link omission. EPUBCheck validates exported packages. Source outlines with parent destinations after their descendants can still produce a reading-order warning; destinations are not falsified to hide that source inconsistency. Default format/Files/download/share/error/offline and safe-update regression suites remain enabled. No physical iPhone/Apple Books was available; cross-reader hotspot behavior still needs device verification. Test data is synthetic and remains local.

Reproduce: `python3 tests/nav-fixtures.py`, `node tests/nav.mjs`; set `TEST_BROWSER=webkit` or `LIVE_URL` as appropriate. Outputs stay in ignored `test-results/nav/`.
