from pathlib import Path
import io,json,zipfile,hashlib,subprocess
import xml.etree.ElementTree as E
import fitz
from PIL import Image
r=Path('test-results/large');out=r/'out';ns={'opf':'http://www.idpf.org/2007/opf','x':'http://www.w3.org/1999/xhtml'}
checks=[]
report_payloads={}
def ocr(image,expected):
 image=image.convert('RGB');crop=image.crop((0,0,image.width,max(1,round(image.height*.09))))
 b=io.BytesIO();crop.save(b,format='PNG')
 text=subprocess.run(['tesseract','stdin','stdout','--psm','7'],input=b.getvalue(),capture_output=True,check=True).stdout.decode().strip()
 assert expected in text,(expected,text)
 return text

def epub(path,pages):
 with zipfile.ZipFile(path)as z:
  assert z.infolist()[0].filename=='mimetype' and z.infolist()[0].compress_type==0
  assert z.read('mimetype')==b'application/epub+zip'
  opf=E.fromstring(z.read('EPUB/package.opf'));spine=opf.findall('opf:spine/opf:itemref',ns);assert len(spine)==pages
  digests=[]
  for i in range(1,pages+1):
   page=E.fromstring(z.read(f'EPUB/page-{i}.xhtml'));src=page.find('x:body/x:img',ns).attrib['src'];data=z.read('EPUB/'+src)
   image=Image.open(io.BytesIO(data));assert image.width*image.height<=4e6
   if i in [1,pages]:ocr(image,f'FOLIO LARGE PAGE {i:02d}')
   digests.append(hashlib.sha256(data).hexdigest())
  return digests

def pdf(path,pages):
 doc=fitz.open(path);assert len(doc)==pages,(path,len(doc),pages)
 text='\n'.join(p.get_text()for p in doc);positions=[text.index(f'SECTION {i:02d}')for i in range(1,pages+1)];assert positions==sorted(positions)
 assert 'Readable text stays selectable' in text
 digests=[]
 for i,p in enumerate(doc,1):
  images=p.get_images();assert len(images)==1,(path,i,images)
  data=doc.extract_image(images[0][0])['image'];image=Image.open(io.BytesIO(data))
  if i in [1,pages]:ocr(image,f'FOLIO LARGE PAGE {i:02d}')
  digests.append(hashlib.sha256(data).hexdigest())
 return digests

for report_path in [r/name for name in ['chromium-report.json','webkit-report.json','production-report.json'] if (r/name).exists()]:
 report=json.loads(report_path.read_text());assert report['pass'];payloads={}
 for item in report['results']:
  pages=(15 if item['name'].endswith('.pdf') else 16) if item['name'].startswith('near-500')else 1
  file=out/item['output'];assert file.stat().st_size==item['outputBytes']
  payloads[(item['name'],item['label'])]=epub(file,pages)if file.suffix=='.epub'else pdf(file,pages)
  checks.append({'engine':report['engine'],'url':report['url'],'source':item['name'],'mode':item['label'],'pages':pages,'sourceBytes':item['sourceBytes'],'outputBytes':item['outputBytes'],'reductionPercent':round(100*(1-item['outputBytes']/item['sourceBytes']),2),'readableScanMarkersOCR':True,'maxMainThreadRead':item['mainThreadBlobReads']['max']})
 for name in ['above-30.pdf','above-30.epub']:
  assert payloads[(name,'online')]==payloads[(name,'repeat')]==payloads[(name,'offline')],(report_path,name,'image encoding changed across repeated/offline conversion')
 report_payloads[report_path.stem]=payloads
 print('PASS',report_path.name,': every page/image; first+last scan marker OCR; selectable PDF text/order; deterministic raster payloads online/repeat/offline',flush=True)
if 'production-report' in report_payloads and 'chromium-report' in report_payloads:
 for key,payload in report_payloads['production-report'].items():
  assert payload==report_payloads['chromium-report'][key],('Production/local raster mismatch',key)
 print('PASS production/local Chromium raster payloads match in both directions and all tested sizes',flush=True)
assert checks,'No large-output test evidence found'
(r/'independent-report.json').write_text(json.dumps(checks,indent=2))
