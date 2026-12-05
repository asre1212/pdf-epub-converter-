from pathlib import Path
import io,zipfile,fitz
from PIL import Image,ImageDraw
from pypdf import PdfReader,PdfWriter
ROOT=Path('test-results');ROOT.mkdir(exist_ok=True)
im=Image.new('RGB',(600,400),'#dbe7cf');d=ImageDraw.Draw(im);d.rectangle((40,40,560,360),fill='#40634b');d.ellipse((210,90,390,270),fill='#f9d47b');buf=io.BytesIO();im.save(buf,format='PNG');picture=buf.getvalue();(ROOT/'picture.png').write_bytes(picture)
pdf=fitz.open();p=pdf.new_page(width=400,height=600);p.insert_text((35,60),'SYNTHETIC PAGE ONE',fontsize=20);p.insert_image(fitz.Rect(35,100,365,320),stream=picture);p=pdf.new_page(width=600,height=400);p.insert_image(p.rect,stream=picture);p=pdf.new_page(width=400,height=600);p.insert_text((35,60),'SYNTHETIC LAST PAGE',fontsize=20);pdf.save(ROOT/'three-pages.pdf');pdf.close()
w=PdfWriter();w.append(str(ROOT/'three-pages.pdf'));w.encrypt('synthetic-secret');w.write(str(ROOT/'protected.pdf'))
w=PdfWriter();w.append(str(ROOT/'three-pages.pdf'));w.encrypt('',owner_password='owner',permissions_flag=4);w.write(str(ROOT/'restricted.pdf'))
(ROOT/'broken.pdf').write_bytes(b'%PDF-1.7\nTHIS IS NOT A PDF')
container='''<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="Book/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'''
def book(name,version='3.0',mutate=None):
 opf=f'''<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="{version}" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-book</dc:identifier><dc:title>Synthetic Reading Order</dc:title><dc:language>en</dc:language></metadata><manifest><item id="second" href="second.xhtml" media-type="application/xhtml+xml"/><item id="first" href="first.xhtml" media-type="application/xhtml+xml"/><item id="pic" href="images/picture.png" media-type="image/png"/></manifest><spine><itemref idref="first"/><itemref idref="second"/></spine></package>'''
 data={'mimetype':b'application/epub+zip','META-INF/container.xml':container.encode(),'Book/content.opf':opf.encode(),'Book/first.xhtml':b'''<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>One</title></head><body><h1>CHAPTER ALPHA</h1><p>First chapter, with <strong>bold words</strong>, <em>italic words</em>, and a link.</p><ol><li>FIRST LIST ITEM</li><li>SECOND LIST ITEM</li></ol><img src="images/picture.png" alt="Synthetic picture"/></body></html>''','Book/second.xhtml':b'''<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Two</title></head><body><h1>CHAPTER OMEGA</h1><p>END OF BOOK. All text stays in reading order.</p></body></html>''','Book/images/picture.png':picture}
 if mutate:mutate(data)
 with zipfile.ZipFile(ROOT/name,'w') as z:
  for k,v in data.items():z.writestr(k,v,compress_type=zipfile.ZIP_STORED if k=='mimetype' else zipfile.ZIP_DEFLATED)
book('book3.epub');book('book2.epub','2.0',mutate=lambda d:d.update({'Book/first.xhtml':d['Book/first.xhtml'].replace(b'<?xml version="1.0"?>',b'<?xml version="1.0"?><!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">').replace(b'First chapter',b'First&amp; &nbsp;chapter')}))
book('hostile.epub',mutate=lambda d:d.update({'Book/first.xhtml':b'''<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Hostile</title><link rel="stylesheet" href="https://example.invalid/steal.css"/></head><body onload="fetch('https://example.invalid/load')"><h1>SAFE CONTENT</h1><script>fetch('https://example.invalid/script')</script><img src="https://example.invalid/image.png"/><iframe src="https://example.invalid/frame"/><p>Still readable</p></body></html>'''}))
book('drm.epub',mutate=lambda d:d.update({'META-INF/encryption.xml':b'<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><EncryptedData xmlns="http://www.w3.org/2001/04/xmlenc#"><EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes256-cbc"/></EncryptedData></encryption>'}))
book('traversal.epub',mutate=lambda d:d.update({'../bad':b'bad'}))
book('missing-image.epub',mutate=lambda d:d.pop('Book/images/picture.png'))
book('entity.epub',mutate=lambda d:d.update({'Book/first.xhtml':b'<!DOCTYPE html [<!ENTITY ext SYSTEM "https://example.invalid/a">]><html><body>&ext;</body></html>'}))
book('malformed.epub',mutate=lambda d:d.update({'Book/first.xhtml':b'<html><body><p>Broken</body></html>'}))
book('bomb.epub',mutate=lambda d:d.update({'huge.txt':b'0'*(31*1024*1024)}))
(ROOT/'unsupported.txt').write_text('hello')
with (ROOT/'oversized.pdf').open('wb') as f:
 f.truncate(500*1024*1024+1)  # Sparse file: metadata guard, no giant allocation.
