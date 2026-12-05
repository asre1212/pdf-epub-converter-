from pathlib import Path
import fitz,os
count=int(os.environ.get('LONG_PAGES','1001'))
r=Path(f'test-results/long-{count}');r.mkdir(parents=True,exist_ok=True)
doc=fitz.open()
for number in range(1,count+1):
 p=doc.new_page(width=180,height=240)
 p.draw_rect(fitz.Rect(12,12,168,17),color=None,fill=(.17,.32,.25))
 p.insert_text((13,35),f'FOLIO PAGE {number:04d}',fontsize=10)
 p.insert_text((13,50),f'Page {number} of {count}. Synthetic local conversion test.',fontsize=5)
 p.insert_text((13,62.5),'Every page must stay in this exact reading order.',fontsize=5)
 for bit in range(12):
  value=(number>>bit)&1;x=20+11*bit
  p.draw_rect(fitz.Rect(x,80,x+9,90),color=(.5,.5,.5),fill=(0,0,0)if value else(1,1,1),width=.5)
 p.insert_text((13,110),'A long document should be limited by its real resources,',fontsize=5)
 p.insert_text((13,120),'not rejected simply because it passes page 200.',fontsize=5)
doc.save(r/f'{count}-pages.pdf',deflate=True);doc.close()
print(f'Generated {count}-page synthetic PDF:',(r/f'{count}-pages.pdf').stat().st_size,'bytes')
