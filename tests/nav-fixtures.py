from pathlib import Path
import fitz
from pypdf import PdfReader,PdfWriter
from pypdf.generic import TextStringObject,NameObject
out=Path('test-results/nav');out.mkdir(parents=True,exist_ok=True)
d=fitz.open()
for i in range(5):
 p=d.new_page(width=600,height=800)
 if i==1:
  p.insert_text((50,70),'CONTENTS',fontsize=22)
  p.insert_text((50,110),'Chapter One ........ 1',fontsize=14)
  p.insert_text((50,150),'Subtopic ........... 2',fontsize=14)
 else:p.insert_text((50,70),['Cover','','Roman front matter','Chapter One','Subtopic'][i],fontsize=22)
 p.insert_text((50,300),f'PHYSICAL SOURCE PAGE {i+1}',fontsize=12)
p=d[1]
p.insert_link({'kind':fitz.LINK_GOTO,'from':fitz.Rect(45,90,500,115),'page':3,'to':fitz.Point(0,0)})
p.insert_link({'kind':fitz.LINK_GOTO,'from':fitz.Rect(45,130,500,155),'page':4,'to':fitz.Point(0,0)})
p.insert_link({'kind':fitz.LINK_URI,'from':fitz.Rect(45,180,500,205),'uri':'https://example.invalid/private'})
d.set_toc([[1,'PART <I> & safe',4],[2,'Subtopic',5],[1,'Contents',2]])
d.save(out/'explicit.pdf');d.close()
r=PdfReader(out/'explicit.pdf');w=PdfWriter();w.append(r);w.add_named_destination('chapter-one',3)
# Replace one explicit source link and one bookmark with the named destination.
ann=w.pages[1]['/Annots'][0].get_object();ann.pop('/A',None);ann[NameObject('/Dest')]=TextStringObject('chapter-one')
root=w._root_object['/Outlines']['/First'].get_object();root.pop('/A',None);root[NameObject('/Dest')]=TextStringObject('chapter-one')
with (out/'navigation.pdf').open('wb')as f:w.write(f)
print('Synthetic named/explicit source bookmarks and linked TOC with printed-page offset created')
