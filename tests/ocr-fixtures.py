from pathlib import Path
import io
import fitz
from PIL import Image,ImageDraw,ImageFont,ImageFilter
out=Path('test-results/ocr');out.mkdir(parents=True,exist_ok=True)
font='/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'
im=Image.new('RGB',(1200,1600),(249,247,240));dr=ImageDraw.Draw(im)
for xy,t,size in [((95,150),'CHAPTER ONE',54),((95,260),'THE QUIET GARDEN',44),((95,400),'A small bird rested beside the old stone wall.',30),((95,460),'Sunlight warmed the leaves after the rain.',30),((95,520),'The open gate led toward a peaceful orchard.',30),((95,580),'Every reader can search these words locally.',30)]:dr.text(xy,t,font=ImageFont.truetype(font,size),fill=(25,25,20))
im=im.rotate(.3,resample=Image.Resampling.BICUBIC,fillcolor=(249,247,240)).filter(ImageFilter.GaussianBlur(.2));b=io.BytesIO();im.save(b,format='PNG');scan=b.getvalue()
d=fitz.open();p=d.new_page(width=600,height=800);p.insert_image(p.rect,stream=scan);d.save(out/'scan.pdf');d.close()
d=fitz.open();p=d.new_page(width=600,height=800);p.insert_text((45,70),'SELECTABLE NATIVE CHAPTER',fontsize=21);p.insert_text((45,115),'The native Unicode text remains exact: cafe and garden.',fontsize=12)
p=d.new_page(width=600,height=800);p.insert_image(p.rect,stream=scan);p.insert_text((45,40),'ARCHIVE HEADER',fontsize=10)
p=d.new_page(width=600,height=800);p.draw_rect(fitz.Rect(80,80,500,500),color=(.1,.2,.8),fill=(.1,.2,.8));d.set_toc([[1,'Native source',1],[1,'Recognized scan',2]]);d.save(out/'mixed.pdf');d.close()
print('Real raster OCR fixtures: slightly skewed/noisy English print, native+scan with incidental header, insufficient text page')
