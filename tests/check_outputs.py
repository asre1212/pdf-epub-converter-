from pathlib import Path
import io,json,zipfile,xml.etree.ElementTree as E
import fitz
from PIL import Image,ImageChops,ImageStat
r=Path('test-results');checks=[]
ns={'opf':'http://www.idpf.org/2007/opf','x':'http://www.w3.org/1999/xhtml'}
with zipfile.ZipFile(r/'from-pdf.epub')as z:
 assert z.infolist()[0].filename=='mimetype' and z.infolist()[0].compress_type==0
 assert z.read('mimetype')==b'application/epub+zip';opf=E.fromstring(z.read('EPUB/package.opf'));assert opf.attrib['version']=='3.0'
 assert opf.find("opf:metadata/opf:meta[@property='rendition:layout']",ns).text=='pre-paginated'
 spine=opf.findall('opf:spine/opf:itemref',ns);assert len(spine)==3
 original=fitz.open(r/'three-pages.pdf')
 for i in range(1,4):
  page=E.fromstring(z.read(f'EPUB/page-{i}.xhtml'));src=page.find('x:body/x:img',ns).attrib['src'];assert src in [f'images/page-{i}.jpg',f'images/page-{i}.png']
  jpg=Image.open(io.BytesIO(z.read('EPUB/'+src))).convert('RGB');p=original[i-1];pix=p.get_pixmap(matrix=fitz.Matrix(jpg.width/p.rect.width,jpg.height/p.rect.height),alpha=False);expected=Image.frombytes('RGB',(pix.width,pix.height),pix.samples).resize(jpg.size)
  diff_image=ImageChops.difference(jpg,expected);diff=sum(ImageStat.Stat(diff_image).mean)/3;assert diff<7,(i,diff)
  # White page area must not hide moved, flipped, or missing text. Check every horizontal band.
  band_errors=[sum(ImageStat.Stat(diff_image.crop((0,j*jpg.height//10,jpg.width,(j+1)*jpg.height//10))).mean)/3 for j in range(10)]
  assert max(band_errors)<7,(i,band_errors)
  checks.append(f'EPUB page {i}: visual mean pixel error {diff:.3f}/255')
 for name in z.namelist():
  if name.endswith(('.xml','.opf','.xhtml')):E.fromstring(z.read(name))
for name in ['book2.pdf','book3.pdf','offline.pdf']:
 doc=fitz.open(r/name);text='\n'.join(p.get_text()for p in doc);assert text.index('CHAPTER ALPHA')<text.index('FIRST LIST ITEM')<text.index('SECOND LIST ITEM')<text.index('CHAPTER OMEGA')<text.index('END OF BOOK')
 assert sum(len(p.get_images())for p in doc)>=1
 fonts={s['font'] for p in doc for b in p.get_text('dict')['blocks'] if 'lines'in b for l in b['lines']for s in l['spans']}
 assert any('Italic'in f for f in fonts) and any('Medium'in f for f in fonts),(name,fonts)
 checks.append(f'{name}: selectable text, spine order, embedded image, bold and italic fonts verified ({len(doc)} pages)')
doc=fitz.open(r/'roundtrip.pdf');assert len(doc)==3;assert all(len(p.get_images())>=1 for p in doc)
checks.append('PDF → EPUB → PDF: all 3 pages and raster images preserved')
(r/'independent-report.json').write_text(json.dumps(checks,indent=2));print('\n'.join(checks))
