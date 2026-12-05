from pathlib import Path
import zipfile,struct,zlib
r=Path('test-results/resources');r.mkdir(parents=True,exist_ok=True)
container='<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="Book/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
def base(z,chapter):
 z.writestr('mimetype','application/epub+zip')
 z.writestr('META-INF/container.xml',container)
 z.writestr('Book/package.opf','<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-resources</dc:identifier><dc:title>Synthetic resource guards</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-12-05T00:00:00Z</meta></metadata><manifest><item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="pic" href="image.png" media-type="image/png"/></manifest><spine><itemref idref="chapter"/></spine></package>')
 z.writestr('Book/chapter.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Guard</title></head><body>'+chapter+'</body></html>')
 z.writestr('Book/nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="chapter.xhtml">Chapter</a></li></ol></nav></body></html>')
def chunk(tag,data):return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data)&0xffffffff)
# A real valid 25-megapixel PNG, compressed a row at a time without allocating its decoded pixels.
c=zlib.compressobj(6);parts=[];row=b'\0'+bytes(5000*3)
for _ in range(5000):parts.append(c.compress(row))
parts.append(c.flush());png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',5000,5000,8,2,0,0,0))+chunk(b'IDAT',b''.join(parts))+chunk(b'IEND',b'')
with zipfile.ZipFile(r/'oversized-pixels.epub','w',compression=zipfile.ZIP_STORED)as z:base(z,'<p>A genuinely oversized decoded image</p><img src="image.png" alt="Synthetic black image"/>');z.writestr('Book/image.png',png)
with zipfile.ZipFile(r/'oversized-chapter.epub','w',compression=zipfile.ZIP_STORED)as z:base(z,'<p>'+('x'*(2*1024*1024))+'</p>')
with zipfile.ZipFile(r/'oversized-entry.epub','w',compression=zipfile.ZIP_STORED)as z:
 base(z,'<p>Valid source with a genuinely excessive stored attachment.</p>')
 with z.open('Book/oversized.bin','w')as f:
  block=bytes(64*1024)
  for _ in range(1024):f.write(block)
  f.write(b'x')
with zipfile.ZipFile(r/'oversized-directory.epub','w',compression=zipfile.ZIP_STORED)as z:
 base(z,'<p>Excessive directory bytes, not a count quota.</p>')
 for i in range(5000):z.writestr(f'Book/extra-{i:04d}-'+('a'*395),b'')
# Many small pieces of valid markup consume real bytes/work; neither case is a page-count quota.
package='<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">markup-budget</dc:identifier><dc:title>Markup budget</dc:title><dc:language>en</dc:language></metadata><manifest>'
package+=''.join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>'for i in range(33))+'</manifest><spine>'
package+=''.join(f'<itemref idref="c{i}"/>'for i in range(33))+'</spine></package>'
with zipfile.ZipFile(r/'excessive-markup.epub','w',compression=zipfile.ZIP_STORED)as z:
 z.writestr('mimetype','application/epub+zip');z.writestr('META-INF/container.xml',container);z.writestr('Book/package.opf',package)
 chapter='<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Budget</title></head><body><p>Small visible text</p><!--'+('x'*(1024*1024))+'--></body></html>'
 for i in range(33):z.writestr(f'Book/c{i}.xhtml',chapter)
with zipfile.ZipFile(r/'excessive-layout.epub','w',compression=zipfile.ZIP_STORED)as z:base(z,'<p>Small visible text</p>'+('<span/>'*180000))
print('Generated resource fixtures:',{p.name:p.stat().st_size for p in r.glob('*.epub')})
