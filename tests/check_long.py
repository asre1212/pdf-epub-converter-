from pathlib import Path
import io,json,zipfile,hashlib,subprocess,os
import xml.etree.ElementTree as E
import fitz
from PIL import Image
count=int(os.environ.get('LONG_PAGES','1001'))
r=Path(f'test-results/long-{count}');ns={'o':'http://www.idpf.org/2007/opf','x':'http://www.w3.org/1999/xhtml','e':'http://www.idpf.org/2007/ops'}
def marker(data,expected,ocr=False):
 im=Image.open(io.BytesIO(data)).convert('RGB');sx=im.width/360;sy=im.height/480
 number=0
 for bit in range(12):
  x=round((49+22*bit)*sx);y=round(170*sy)
  if sum(im.getpixel((x,y)))<3*128:number|=1<<bit
 assert number==expected,(number,expected)
 if ocr:
  crop=im.crop((0,round(40*sy),im.width,round(85*sy)));b=io.BytesIO();crop.save(b,format='PNG')
  text=subprocess.run(['tesseract','stdin','stdout','--psm','7'],input=b.getvalue(),capture_output=True,check=True).stdout.decode()
  assert f'FOLIO PAGE {expected:04d}' in text,(expected,text)
 return hashlib.sha256(data).hexdigest()
def epub(path):
 with zipfile.ZipFile(path)as z:
  assert z.testzip()is None
  assert len(z.infolist())==2*count+4
  assert z.infolist()[0].filename=='mimetype'and z.infolist()[0].compress_type==0
  p=E.fromstring(z.read('EPUB/package.opf'));items={x.attrib['id']:x.attrib['href']for x in p.findall('o:manifest/o:item',ns)};spine=p.findall('o:spine/o:itemref',ns);assert len(spine)==count
  hashes=[]
  for number,item in enumerate(spine,1):
   assert item.attrib['idref']==f'page{number}'
   doc=E.fromstring(z.read('EPUB/'+items[item.attrib['idref']]));src=doc.find('x:body/x:img',ns).attrib['src'];hashes.append(marker(z.read('EPUB/'+src),number,number in [1,200,201,400,401,500,501,count]))
  nav=E.fromstring(z.read('EPUB/nav.xhtml'))
  for n in nav.findall('x:body/x:nav',ns):assert [a.attrib['href']for a in n.findall('.//x:a',ns)]==[f'page-{i}.xhtml'for i in range(1,count+1)]
  return hashes
def pdf(path):
 d=fitz.open(path);assert len(d)==count,(path,len(d));hashes=[]
 for number,p in enumerate(d,1):
  images=p.get_images();assert len(images)==1,(number,len(images));data=d.extract_image(images[0][0])['image'];hashes.append(marker(data,number,number in [1,200,201,400,401,500,501,count]))
 return hashes
seen={}
for folder in ['chromium','webkit','production']:
 if not(r/folder/'report.json').exists():continue
 report=json.loads((r/folder/'report.json').read_text());assert report['pass']
 online=epub(r/folder/'online.epub');offline=epub(r/folder/'offline.epub');assert online==offline
 back=pdf(r/folder/'online-roundtrip.pdf');offline_back=pdf(r/folder/'offline-roundtrip.pdf');assert back==offline_back
 seen[folder]=online
 print('PASS',folder,f': {count} EPUB spine/nav/image pages and {count} roundtrip PDF pages in exact order; every barcode verified; boundary-page OCR; online/offline payloads match',flush=True)
assert seen,'No reports found'
if 'production'in seen and'chromium'in seen:assert seen['production']==seen['chromium'];print('PASS production and local Chromium image payloads match',flush=True)
