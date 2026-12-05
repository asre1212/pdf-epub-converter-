from pathlib import Path
import io,json,zipfile
import fitz,numpy as np
from PIL import Image,ImageDraw,ImageFont
r=Path('test-results/large');r.mkdir(parents=True,exist_ok=True)
w,h=4800,2400
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',100)
pdf=fitz.open();first_pdf=None;image_sizes=[]
# Real included raster illustrations, not file padding. One resource is decoded at a time.
with zipfile.ZipFile(r/'near-500.epub','w',compression=zipfile.ZIP_STORED) as z:
 z.writestr('mimetype','application/epub+zip')
 z.writestr('META-INF/container.xml','<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="Book/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 manifest=[];spine=[]
 for i in range(1,17):
  pixels=np.random.default_rng(6000+i).integers(0,256,(h,w,3),dtype=np.uint8)
  im=Image.fromarray(pixels);del pixels
  draw=ImageDraw.Draw(im);draw.rectangle((0,0,w,180),fill='white');draw.text((80,20),f'FOLIO LARGE PAGE {i:02d}',font=font,fill='black')
  image=io.BytesIO();im.save(image,format='PNG',compress_level=1);png=image.getvalue();image_sizes.append(len(png))
  z.writestr(f'Book/image-{i}.png',png)
  chapter=f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter {i}</title></head><body><h1>SECTION {i:02d}</h1><p>Readable text stays selectable. Synthetic illustration {i} follows.</p><img src="image-{i}.png" alt="Folio synthetic page {i}"/></body></html>'
  z.writestr(f'Book/chapter-{i}.xhtml',chapter)
  manifest.extend([f'<item id="c{i}" href="chapter-{i}.xhtml" media-type="application/xhtml+xml"/>',f'<item id="i{i}" href="image-{i}.png" media-type="image/png"/>']);spine.append(f'<itemref idref="c{i}"/>')
  if i==1:
   one=fitz.open();p=one.new_page(width=800,height=400);p.insert_image(p.rect,stream=png);one.save(r/'above-30.pdf',deflate=False);one.close()
   with zipfile.ZipFile(r/'above-30.epub','w',compression=zipfile.ZIP_STORED)as small:
    for item in z.infolist():small.writestr(item.filename,z.read(item.filename))
    small.writestr('Book/package.opf','<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">large-small</dc:identifier><dc:title>Large Synthetic Book</dc:title><dc:language>en</dc:language></metadata><manifest>'+''.join(manifest)+'</manifest><spine>'+''.join(spine)+'</spine></package>')
  if i<=15:
   page=pdf.new_page(width=800,height=400);page.insert_image(page.rect,stream=png)
  print(f'Included real image {i}: {len(png)/1024/1024:.2f} MiB',flush=True)
  del png,image,im
 z.writestr('Book/package.opf','<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">large-near-limit</dc:identifier><dc:title>Large Synthetic Book</dc:title><dc:language>en</dc:language></metadata><manifest>'+''.join(manifest)+'</manifest><spine>'+''.join(spine)+'</spine></package>')
pdf.save(r/'near-500.pdf',deflate=False);pdf.close()
many=fitz.open()
for i in range(201):many.new_page()
many.save(r/'too-many-pages.pdf');many.close()
files={p.name:p.stat().st_size for p in r.glob('*') if p.suffix in ['.pdf','.epub']}
assert 30*1024**2<files['above-30.epub']<40*1024**2
assert 480*1024**2<files['near-500.epub']<=500*1024**2
assert 480*1024**2<files['near-500.pdf']<=500*1024**2
(r/'fixtures.json').write_text(json.dumps(files,indent=2));print(json.dumps(files,indent=2),flush=True)
