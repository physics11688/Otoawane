"""Collect labelled individual notes from the official Iowa MIS 2012 pages."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json, re, urllib.parse
from prepare_models import fetch, Links
BASE="https://theremin.music.uiowa.edu/MIS-Pitches-2012/"
OUT=Path("_pitch_test/expanded")
OUT.mkdir(parents=True,exist_ok=True)
notes={"C":0,"D":2,"E":4,"F":5,"G":7,"A":9,"B":11}
sources={
 "bb-clarinet":["MISBbClarinet2012.html"],
 "flute":["MISFlute2012.html"],
 "oboe":["MISOboe2012.html"],
 "bassoon":["MISBassoon2012.html"],
 "alto-sax":["MISAltoSaxophone2012.html","MISAltoSax2012.html"],
 "bb-trumpet":["MISBbTrumpet2012.html","MISTrumpet2012.html"],
 "f-horn":["MISFrenchHorn2012.html","MISHorn2012.html"],
 "trombone":["MISTenorTrombone2012.html","MISTrombone2012.html"],
 "tuba":["MISTuba2012.html"],
}
entries={}
for inst,pages in sources.items():
 for page in pages:
  try:
   p=Links();p.feed(fetch(BASE+page).decode("utf8",errors="replace"))
  except Exception as e:
   print("PAGE_SKIP",page,str(e),flush=True);continue
  count=0
  for href in p.links:
   url=urllib.parse.urljoin(BASE+page,href.replace(" ","%20"))
   name=urllib.parse.unquote(urllib.parse.urlsplit(url).path).rsplit("/",1)[-1]
   m=re.search(r"\.(pp|p|mp|mf|f|ff)\.([A-G])([b#]?)([1-7])\.(?:stereo|mono)\.aiff?$",name,re.I)
   if not m or urllib.parse.urlsplit(url).hostname!="theremin.music.uiowa.edu":continue
   dyn,letter,acc,octave=m.groups();midi=(int(octave)+1)*12+notes[letter.upper()]+{"b":-1,"#":1,"":0}[acc]
   key=(inst,dyn.lower(),midi)
   entries[key]=dict(instrument=inst,dynamics=dyn.lower(),midi=midi,note=letter+acc+octave,file=inst+"-"+name,url=url)
   count+=1
  print("PAGE",inst,page,count,flush=True)
  if count:break
# Keep every clarinet note at every available dynamic; sample other instruments
# across the entire range, every third semitone per dynamic.
selected=[]
for key,row in sorted(entries.items()):
 if row["instrument"]=="bb-clarinet" or row["midi"]%3==0:selected.append(row)
def download(row):
 try:
  path=OUT/row["file"]
  if not path.exists():path.write_bytes(fetch(row["url"]))
  if path.read_bytes()[:4]!=b"FORM":raise ValueError("not AIFF")
  return row
 except Exception as e:
  print("AUDIO_SKIP",row["file"],str(e),flush=True);return None
with ThreadPoolExecutor(max_workers=10) as pool:
 rows=[r for r in pool.map(download,selected) if r]
print("COLLECTED",len(rows),flush=True)
if not rows:raise RuntimeError("No recordings")
(OUT/"manifest.json").write_text(json.dumps(rows),encoding="utf8")
