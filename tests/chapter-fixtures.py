from pathlib import Path
import io
import fitz
from PIL import Image,ImageDraw,ImageFont
out=Path('test-results/chapters');out.mkdir(parents=True,exist_ok=True)
# Two independent numbering regimes: Roman front matter and Arabic body, both with offsets.
for scanned in [False,True]:
 d=fitz.open()
 for i in range(1,9):
  p=d.new_page(width=600,height=800)
  heading={1:'CONTENTS',2:'PREFACE',3:'INTRODUCTION',5:'CHAPTER ONE',7:'CHAPTER TWO'}.get(i)
  if i==1:
   rows=[('CONTENTS',70,26),('PREFACE ........ i',140,16),('INTRODUCTION ... ii',180,16),('CHAPTER ONE .... 1',220,16),('CHAPTER TWO .... 3',260,16)]
  else:
   rows=[('CHAPTER RUNNING',25,9)]
   if heading:rows.append((heading,170,26))
   rows.extend([('A quiet garden opens beyond the old wall.',320,14),('The gentle morning brings light to every leaf.',350,14),('This body paragraph is ordinary readable text.',380,14)])
  if scanned:
   im=Image.new('RGB',(1200,1600),'white');draw=ImageDraw.Draw(im)
   for text,y,size in rows:draw.text((100,y*2-2*size),text,fill='black',font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',size*2))
   data=io.BytesIO();im.save(data,format='PNG');p.insert_image(p.rect,stream=data.getvalue())
  else:
   for text,y,size in rows:p.insert_text((50,y),text,fontsize=size,fontname='helv')
 d.save(out/('scanned.pdf'if scanned else'native.pdf'))
 if not scanned:
  d.set_toc([[1,'AUTHOR CHAPTER ONE',5]])
  d.save(out/'source-and-generated.pdf');d.set_toc([[1,'AUTHOR PART',2],[2,'AUTHOR CHAPTER ONE',5],[2,'AUTHOR CHAPTER TWO',7]]);d.save(out/'nested-source.pdf')
 d.close()
# No source contents or bookmarks at all: infer chapters directly from raster headings.
d=fitz.open('test-results/chapters/scanned.pdf');d.select([4,5,6,7]);d.save(out/'no-toc-scans.pdf');d.close()
# Repeated running headings without any chapter starts must not generate bookmarks.
d=fitz.open()
for i in range(4):
 p=d.new_page(width=600,height=800);p.insert_text((50,25),'CHAPTER ONE',fontsize=9);p.insert_text((50,300),'Ordinary body text without a chapter title.',fontsize=14)
d.save(out/'running-only.pdf');d.close()
print('Native/scanned contents with Roman and Arabic offsets, no-TOC raster chapters, source priority, running-header ambiguity')
