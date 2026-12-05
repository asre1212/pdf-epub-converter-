from pathlib import Path
import fitz
r=Path('test-results/long');r.mkdir(parents=True,exist_ok=True)
doc=fitz.open();count=257
for number in range(1,count+1):
 p=doc.new_page(width=360,height=480)
 p.draw_rect(fitz.Rect(24,24,336,34),color=None,fill=(.17,.32,.25))
 p.insert_text((26,70),f'FOLIO PAGE {number:04d}',fontsize=20)
 p.insert_text((26,100),f'Page {number} of {count}. Synthetic local conversion test.',fontsize=10)
 p.insert_text((26,125),'Every page must stay in this exact reading order.',fontsize=10)
 for bit in range(12):
  value=(number>>bit)&1;x=40+22*bit
  p.draw_rect(fitz.Rect(x,160,x+18,180),color=(.5,.5,.5),fill=(0,0,0)if value else(1,1,1),width=.5)
 p.insert_text((26,220),'A long document should be limited by its real resources,',fontsize=10)
 p.insert_text((26,240),'not rejected simply because it passes page 200.',fontsize=10)
doc.save(r/'257-pages.pdf',deflate=True);doc.close()
print('Generated 257-page synthetic PDF:',(r/'257-pages.pdf').stat().st_size,'bytes')
