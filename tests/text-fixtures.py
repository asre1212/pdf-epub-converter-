"""Synthetic searchable, multilingual, mixed and long PDFs. Never upload outputs."""
from pathlib import Path
import io
import fitz
from PIL import Image,ImageDraw
out=Path('test-results/text');out.mkdir(parents=True,exist_ok=True)
fontroot=Path('/usr/share/fonts/truetype/dejavu')
font=fontroot/'DejaVuSans.ttf'

def text(p,xy,s,size=12,style=''):
 f={'bold':'DejaVuSans-Bold.ttf','italic':'DejaVuSans-Oblique.ttf'}.get(style,'DejaVuSans.ttf')
 p.insert_text(xy,s,fontsize=size,fontname='dv'+style,fontfile=str(fontroot/f))
def native(d):
 p=d.new_page(width=595,height=842)
 text(p,(40,50),'Readable text example',22,'bold')
 text(p,(40,90),'A searchable sentence starts here and continues')
 text(p,(40,108),'across a wrapped line with selectable words.')
 text(p,(40,150),'A second paragraph keeps its own place.')
 text(p,(40,185),'Accents: café, naïve, déjà vu, Straße, mañana.')
 text(p,(40,220),'Ελληνικά: Καλημέρα κόσμε. Русский: Привет мир.')
 text(p,(40,255),'Literal text: <script>alert(1)</script> & safely escaped.')
 p.insert_text((40,290),'Bold phrase',fontsize=12,fontname='hebo');p.insert_text((40,325),'Italic phrase',fontsize=12,fontname='heit')
 p=d.new_page(width=595,height=842)
 text(p,(40,50),'Columns follow a logical reading order',20,'bold')
 for i,word in enumerate(['one','two','three']):
  text(p,(40,100+i*20),'Left column line '+word+'.')
  text(p,(330,100+i*20),'Right column line '+word+'.')
 p=d.new_page(width=595,height=842)
 p.insert_text((40,60),'中文测试：可搜索的文字。',fontsize=18,fontname='china-s')
 return d
im=Image.new('RGB',(900,1200),'white');draw=ImageDraw.Draw(im);draw.rectangle((30,30,870,1170),outline='navy',width=12);draw.text((100,300),'SCANNED PAGE - PIXELS ONLY',fill='black',font_size=35);draw.rectangle((100,600,800,900),fill=(20,120,190))
b=io.BytesIO();im.save(b,format='PNG');scan=b.getvalue()
d=native(fitz.open());d.save(out/'native.pdf');d.close()
d=fitz.open();p=d.new_page(width=450,height=600);p.insert_image(p.rect,stream=scan);d.save(out/'scan.pdf');d.close()
d=native(fitz.open());p=d.new_page(width=450,height=600);p.insert_image(p.rect,stream=scan)
p=d.new_page(width=595,height=842);text(p,(40,60),'A figure must remain visible',20,'bold');text(p,(40,100),'This caption is real selectable text.');p.insert_image(fitz.Rect(100,160,400,560),stream=scan)
d.save(out/'mixed.pdf');d.close()
d=fitz.open()
for i in range(1,602):
 p=d.new_page(width=300,height=400);text(p,(25,50),f'Searchable source page {i:04d}',13);text(p,(25,85),'A short paragraph in reading order.')
d.save(out/'long-text.pdf');d.close()
print('Synthetic native/mixed/scan/601-page text fixtures created in',out)

# A valid PDF text stream whose escaped XHTML exceeds the per-page byte budget.
d=fitz.open();p=d.new_page(width=595,height=842);p.insert_text((20,50),'seed',fontsize=8,fontname='helv');d.update_stream(p.get_contents()[0],(('BT /helv 8 Tf 1 0 0 1 20 50 Tm ('+'A<&'*40+') Tj ET\n')*6000).encode());d.save(out/'text-budget.pdf',deflate=True);d.close()
