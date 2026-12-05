"""Independent XML/ZIP/PyMuPDF/Pillow checks of synthetic UI exports."""
from pathlib import Path
import io,json,zipfile,xml.etree.ElementTree as E
import fitz
from PIL import Image,ImageChops,ImageStat
r=Path('test-results/text');ns={'o':'http://www.idpf.org/2007/opf','x':'http://www.w3.org/1999/xhtml'}
reports=[]
for prefix in ['chromium-','webkit-','live-']:
 if not (r/(prefix+'long.epub')).exists(): continue
 for name,n,images in [('native',3,0),('mixed',5,2),('scan',1,1),('long',601,0),('offline-native',3,0)]:
  with zipfile.ZipFile(r/(prefix+name+'.epub')) as z:
   assert z.testzip() is None
   assert z.infolist()[0].filename=='mimetype' and z.infolist()[0].compress_type==0
   opf=E.fromstring(z.read('EPUB/package.opf'));assert opf.find("o:metadata/o:meta[@property='rendition:layout']",ns).text=='reflowable'
   manifest={i.attrib['id']:i.attrib['href'] for i in opf.findall('o:manifest/o:item',ns)}
   assert [manifest[i.attrib['idref']]for i in opf.findall('o:spine/o:itemref',ns)]==[f'page-{i}.xhtml'for i in range(1,n+1)]
   assert len([x for x in z.namelist()if x.startswith('EPUB/images/')])==images
   for path in z.namelist():
    if path.endswith(('.xml','.opf','.xhtml')): E.fromstring(z.read(path))
   if name in ['native','offline-native','mixed']:
    page=E.fromstring(z.read('EPUB/page-1.xhtml'));text=''.join(page.itertext())
    assert 'café, naïve, déjà vu, Straße, mañana' in text
    assert 'Καλημέρα κόσμε. Русский: Привет мир.'in text
    assert 'continues across a wrapped line' in text
    assert len(page.findall('.//x:p',ns))>=7 and page.find('.//x:h2',ns)is not None
    assert page.find('.//x:script',ns)is None
    assert '中文测试：可搜索的文字。'in ''.join(E.fromstring(z.read('EPUB/page-3.xhtml')).itertext())
    cols=''.join(E.fromstring(z.read('EPUB/page-2.xhtml')).itertext());assert cols.index('Left column line three')<cols.index('Right column line one')
   if name=='long':
    for i in range(1,n+1):assert f'Searchable source page {i:04d}'in ''.join(E.fromstring(z.read(f'EPUB/page-{i}.xhtml')).itertext())
   if name in ['mixed','scan']:
    source=fitz.open(r/(name+'.pdf'))
    for i in ([4,5]if name=='mixed'else[1]):
     chapter=E.fromstring(z.read(f'EPUB/page-{i}.xhtml'));img=chapter.find('.//x:img',ns);actual=Image.open(io.BytesIO(z.read('EPUB/'+img.attrib['src']))).convert('RGB')
     p=source[i-1];pix=p.get_pixmap(matrix=fitz.Matrix(actual.width/p.rect.width,actual.height/p.rect.height),alpha=False);expected=Image.frombytes('RGB',(pix.width,pix.height),pix.samples).resize(actual.size);diff=ImageChops.difference(actual,expected)
     bands=[sum(ImageStat.Stat(diff.crop((0,j*actual.height//10,actual.width,(j+1)*actual.height//10))).mean)/3 for j in range(10)]
     assert max(bands)<7,(prefix,name,i,bands)
  reports.append(f'{prefix}{name}: EPUB3 XML/CRC/spine, {n} source pages, {images} retained page images')
 doc=fitz.open(r/(prefix+'roundtrip.pdf'));text='\n'.join(p.get_text()for p in doc)
 for s in ['café','naïve','Straße','Καλημέρα κόσμε','Привет мир','searchable sentence']:assert s in text,(prefix,s)
 assert text.index('Left column line three')<text.index('Right column line one')
 reports.append(prefix+'roundtrip.pdf: extracted selectable Latin/Greek/Cyrillic text and order preserved; CJK PDF-font coverage intentionally unsupported')
(r/'independent-report.json').write_text(json.dumps(reports,indent=2));print('\n'.join(reports))
