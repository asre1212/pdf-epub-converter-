"""Render the authored SVG mark to opaque app icons; requires PyMuPDF for development only."""
from pathlib import Path
import fitz
root=Path(__file__).resolve().parents[1]/'public/icons'
doc=fitz.open(root/'folio-book-arrows-v2.svg')
page=doc[0]
for size in [32,180,192,512]:
 pix=page.get_pixmap(matrix=fitz.Matrix(size/page.rect.width,size/page.rect.height),alpha=False)
 assert pix.width==size and pix.height==size
 pix.save(root/f'folio-v2-{size}.png')
(root/'folio-v2-maskable-512.png').write_bytes((root/'folio-v2-512.png').read_bytes())
print('Rendered opaque 32/180/192/512 and maskable-512 PNG icons from SVG')
