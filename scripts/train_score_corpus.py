#!/usr/bin/env python3
"""Train a compact, transposition-invariant statistical model from open scores.

Only aggregated transitions are published, not the input scores. The model learns
joint pitch/duration tokens, metrical context, two-note history, phrase endings,
and accompaniment pitch-class context. All counts come from parsed scores.
"""
import concurrent.futures as cf
import collections as C
import html.parser
import io
import json
import math
import random
import sys
import urllib.request
import urllib.parse
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

CATALOGUES = {
    "song": "https://fourscoreandmore.org/openscore/lieder/",
    "classical": "https://fourscoreandmore.org/openscore/stringquartets/",
}
# Conservative composer allowlist: all died before 1940; avoid newer arrangements.
COMPOSERS = ("Bach", "Mozart", "Haydn", "Beethoven", "Schubert", "Schumann",
             "Brahms", "Mendelssohn", "Fauré", "Debussy", "Grieg", "Dvořák",
             "Chopin", "Purcell", "Handel", "Händel", "Weber", "Liszt",
             "Wolf", "Mahler", "Tchaikovsky", "Tchaikovsky", "Borodin",
             "Gounod", "Bizet", "Saint-Saëns", "Smetana", "Franck", "Rossini",
             "Bellini", "Donizetti", "Schutz", "Schütz", "Telemann")
EARLY = ("joplin", "foster", "traditional", "sousa", "bland", "berlin",
         "cohan", "carmichael", "handy", "turpin", "lamb", "blake")
# For anthology files, use only explicitly identified older composers.
EARLY = ("joplin", "foster", "sousa", "bland", "cohan", "turpin", "lamb")
DURATIONS = {3, 4, 6, 9, 12, 18, 24, 36, 48}
def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent":"Otoawane-corpus-research/1.0"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return res.read(20_000_001)
class Catalogue(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(); self.row=False; self.words=[]; self.links=[]; self.items=[]
    def handle_starttag(self, tag, attrs):
        if tag=="tr": self.row=True; self.words=[]; self.links=[]
        if self.row and tag=="a":
            href=dict(attrs).get("href","")
            if ".mxl" in href.lower() or href.lower().endswith(".musicxml"):
                self.links.append(href)
    def handle_data(self, data):
        if self.row: self.words.append(data)
    def handle_endtag(self, tag):
        if tag=="tr" and self.row:
            text=" ".join(self.words)
            if any(name.casefold() in text.casefold() for name in COMPOSERS):
                self.items.extend(self.links)
            self.row=False
def catalogue(group):
    base=CATALOGUES[group]
    parser=Catalogue(); parser.feed(fetch(base).decode("utf-8","replace"))
    urls=sorted(set(urllib.parse.urljoin(base,x) for x in parser.items))
    urls=[u for u in urls if urllib.parse.urlparse(u).scheme=="https"]
    random.Random(11688).shuffle(urls)
    return [(group,u) for u in urls[:(420 if group=="song" else 240)]]
def anthology():
    base="https://dataverse.lib.virginia.edu"
    endpoint=base+"/api/datasets/:persistentId/?persistentId=doi:10.18130/V3/C4RD06"
    data=json.loads(fetch(endpoint))
    files=data["data"]["latestVersion"]["files"]
    return [("early",base+"/api/access/datafile/"+str(f["dataFile"]["id"])) for f in files
            if f["dataFile"]["filename"].lower().endswith((".xml",".musicxml",".mxl"))][:350]
def xml_root(data):
    if data[:2]==b"PK":
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            names=[n for n in z.namelist() if n.lower().endswith((".xml",".musicxml")) and not n.startswith("META-INF/")]
            if not names: raise ValueError("empty MXL")
            data=z.read(names[0])
    root=ET.fromstring(data)
    for e in root.iter(): e.tag=e.tag.split("}")[-1]
    return root
def midi(n):
    p=n.find("pitch")
    if p is None: return None
    return 12*(int(p.findtext("octave"))+1)+{"C":0,"D":2,"E":4,"F":5,"G":7,"A":9,"B":11}[p.findtext("step")]+int(float(p.findtext("alter","0")))
def parts(root):
    out=[]
    for part in root.findall("part"):
        bars=[]; divisions=1; beats=4; beat_type=4; fifths=0; mode="major"
        for measure in part.findall("measure"):
            a=measure.find("attributes")
            if a is not None:
                divisions=int(a.findtext("divisions",str(divisions)))
                beats=int(a.findtext("time/beats",str(beats)))
                beat_type=int(a.findtext("time/beat-type",str(beat_type)))
                fifths=int(a.findtext("key/fifths",str(fifths)))
                mode=a.findtext("key/mode",mode)
            if divisions<=0: raise ValueError("divisions")
            t=0; last=0; events=[]
            for n in measure:
                tag=n.tag
                if tag in ("backup","forward"):
                    delta=round(int(n.findtext("duration","0"))*12/divisions)
                    t+=delta if tag=="forward" else -delta
                if tag!="note" or n.find("grace") is not None: continue
                d0=int(n.findtext("duration","0"))*12/divisions
                d=round(d0)
                if abs(d-d0)>.001 or not d: continue
                chord=n.find("chord") is not None
                start=last if chord else t
                if not chord: last=t; t+=d
                tie={x.get("type") for x in n.findall("tie")}
                events.append((start,d,midi(n),n.findtext("voice","1"),"stop" in tie,"start" in tie))
            bars.append((beats,beat_type,fifths,mode,events))
        out.append(bars)
    return out
def parse(group,url):
    root=xml_root(fetch(url))
    if root.tag!="score-partwise": return None
    if group=="early":
        creator=" ".join(e.text or "" for e in root.findall(".//creator") if e.get("type")=="composer").lower()
        if not any(n in creator for n in EARLY): return None
    pp=parts(root)
    if not pp or not pp[0]: return None
    # First staff/part is the melodic line in vocal lead sheets and first violin scores.
    # Do not flatten piano chords into an invented melody.
    # Keep only consecutive complete 4/4 or 2/2 bars, with supported note values.
    output=[]; segment=[]; previous_key=None
    for i,(beats,bt,fifths,mode,events) in enumerate(pp[0]):
        key=(fifths,mode)
        if key!=previous_key and segment: output.append(segment); segment=[]
        previous_key=key
        if (beats,bt) not in ((4,4),(2,2)): 
            if segment: output.append(segment); segment=[]
            continue
        tonic=(7*fifths+(9 if mode=="minor" else 0))%12
        voices=C.Counter(e[3] for e in events if e[2] is not None)
        if not voices:
            if segment: output.append(segment); segment=[]
            continue
        voice=voices.most_common(1)[0][0]
        melody=sorted((e for e in events if e[3]==voice),key=lambda x:x[0])
        t=0; row=[]; valid=True
        for start,d,p,_,tin,tout in melody:
            if start!=t or d not in DURATIONS or t+d>48:
                valid=False; break
            # Relative pitch class and written direction are learned jointly.
            # Tie continuations are retained as tokens, not separate attacks.
            if p is None: token=f"r:{d}:0"
            else: token=f"{(p-tonic)%12}:{d}:{int(tin)+2*int(tout)}"
            # Observed accompaniment sonority (pitch-class bitmask), not guessed Roman numeral.
            mask=0
            for other in pp[1:]:
                if i>=len(other): continue
                for st,du,mp,*_ in other[i][4]:
                    if mp is not None and st<=start<st+du: mask |= 1<<((mp-tonic)%12)
            row.append((start,token,p,mask)); t+=d
        if valid and t==48 and len(row)>=2 and any(x[2] is not None for x in row):
            segment.append((mode,row))
        else:
            if segment: output.append(segment); segment=[]
    if segment: output.append(segment)
    return output or None

class Trainer:
    def __init__(self):
        self.tables=C.defaultdict(C.Counter); self.harmony=C.defaultdict(C.Counter)
        self.pieces=0; self.bars=0; self.events=0
    def add(self,segments):
        if not segments:return
        self.pieces+=1
        for seg in segments:
            prev="^"; prev2="^"; oldpitch=None; oldmask=0
            for b,(mode,row) in enumerate(seg):
                self.bars+=1
                mode="minor" if mode=="minor" else "major"
                for i,(at,token,p,mask) in enumerate(row):
                    self.events+=1
                    # Context includes rhythmic position, phrase endings and previous two events.
                    pc,d,tie=token.split(":"); interval=0 if p is None or oldpitch is None else p-oldpitch
                    # Absolute key-relative class, actual signed interval, duration, ties.
                    value=f"{token}:{interval}"
                    end=int(b==len(seg)-1)
                    keys=[f"{mode}|{at}|{prev2}|{prev}",f"{mode}|{at}|{prev}",f"{mode}|{at}",f"{mode}|{at}|end{end}"]
                    for key in keys:self.tables[key][value]+=1
                    if mask:
                        self.harmony[f"{mode}|{at//12}|{oldmask}"][str(mask)]+=1
                        self.harmony[f"{mode}|{at//12}"][str(mask)]+=1
                        oldmask=mask
                    prev2,prev=prev,token
                    if p is not None: oldpitch=p
    def result(self):
        # Prune rare higher-order histories, keeping backoff coverage.
        tables={k:v.most_common(48) for k,v in self.tables.items() if len(k.split("|"))<=3 or sum(v.values())>=2}
        harm={k:v.most_common(24) for k,v in self.harmony.items() if len(k.split("|"))<=2 or sum(v.values())>=2}
        return {"pieces":self.pieces,"bars":self.bars,"events":self.events,"tables":tables,"harmony":harm}
def selftest():
    t=Trainer()
    row=[(0,"0:12:0",60,145),(12,"2:12:0",62,145),(24,"4:12:0",64,145),(36,"0:12:0",60,145)]
    t.add([[("major",row),("major",row)]])
    a=t.result();assert a["pieces"]==1 and a["bars"]==2 and a["events"]==8
    assert a["tables"]["major|12|0:12:0"][0][0]=="2:12:0:2"
    print("synthetic aggregation self-test OK")
def main():
    selftest()
    if "--self-test" in sys.argv:return
    out=Path(sys.argv[1]);out.parent.mkdir(parents=True,exist_ok=True)
    if out.exists():
        try:
            old=json.loads(out.read_text())
            if old.get("schema")==1 and sum(x["pieces"] for x in old["groups"].values())>=20:
                print("Using validated cached model");return
        except Exception:pass
    tasks=[]
    for group in CATALOGUES:
        try:tasks.extend(catalogue(group))
        except Exception as e:print("catalogue unavailable",group,str(e))
    try:tasks.extend(anthology())
    except Exception as e:print("anthology unavailable",str(e))
    trainers={k:Trainer() for k in ("song","classical","early")}
    errors=C.Counter()
    def run(item):
        group,url=item
        try:return group,parse(group,url),None
        except Exception as e:return group,None,type(e).__name__
    with cf.ThreadPoolExecutor(max_workers=8) as pool:
        for group,segments,error in pool.map(run,tasks):
            if error:errors[group]+=1
            if segments:trainers[group].add(segments)
    groups={k:t.result() for k,t in trainers.items() if t.pieces>=10}
    print("Parsed corpus:",{k:{"pieces":v["pieces"],"bars":v["bars"],"events":v["events"]} for k,v in groups.items()},"errors",dict(errors))
    if sum(v["pieces"] for v in groups.values())<20:raise RuntimeError("Insufficient parsed scores; no model published")
    model={"schema":1,"sources":CATALOGUES|{"early":"https://doi.org/10.18130/V3/C4RD06"},"groups":groups}
    tmp=out.with_suffix(".tmp");tmp.write_text(json.dumps(model,separators=(",",":"),ensure_ascii=False),encoding="utf8");tmp.replace(out)
if __name__=="__main__":main()
