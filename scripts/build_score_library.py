#!/usr/bin/env python3
"""Collect intact monophonic score excerpts. No composition or statistical sampling."""
import collections
import concurrent.futures
import csv
import hashlib
import io
import json
import random
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

SOURCES = {"song": "OpenScore/Lieder", "classical": "OpenScore/StringQuartets"}
# Explicit historical composers; do not silently accept recent compositions.
HISTORICAL = {"Bach","Mozart","Haydn","Beethoven","Schubert","Schumann","Brahms",
"Mendelssohn","Fauré","Debussy","Grieg","Dvořák","Chopin","Purcell","Handel",
"Händel","Weber","Liszt","Wolf","Mahler","Tchaikovsky","Borodin","Gounod","Bizet",
"Saint-Saëns","Smetana","Franck","Rossini","Bellini","Donizetti","Telemann",
"Arriaga","Schutz","Schütz","Hummel","Spohr","Bruch","Raff","Reger","Bruckner"}
EARLY = {"joplin","foster","sousa","bland","cohan","turpin","lamb","dacre","bennett",
         "sullivan","emmett","root","work","wells","mckee","von tilzer","robinson"}
METERS = {(2,4),(3,4),(4,4),(2,2),(6,8)}
TICKS = {"whole":48,"half":24,"quarter":12,"eighth":6,"16th":3}
SUPPORTED = {3,4,6,9,12,18,24,36,48}
NAT = [0,2,4,5,7,9,11]
LETTERS = [3,0,4,1,5,2,6]
def fetch(url):
    req=urllib.request.Request(url,headers={"User-Agent":"Otoawane-score-library/2.0"})
    with urllib.request.urlopen(req,timeout=25) as response:
        data=response.read(20_000_001)
    if len(data)>20_000_000: raise ValueError("large score")
    return data
def raw(repo,path):
    return "https://raw.githubusercontent.com/"+repo+"/main/"+urllib.parse.quote(path,safe="/")
def browser(repo,path):
    return "https://github.com/"+repo+"/blob/main/"+urllib.parse.quote(path,safe="/")
def tied_ok(rows):
    flat=[e for row in rows for e in row]
    for i,(p,d,t,f) in enumerate(flat):
        if p is None and f:return False
        if f&1 and i and (flat[i-1][0]!=p or not flat[i-1][3]&2):return False
        if f&2 and i+1<len(flat) and (flat[i+1][0]!=p or not flat[i+1][3]&1):return False
    return True
def triplets_ok(row):
    at=0;i=0
    while i<len(row):
        d=row[i][2]
        if d==4:
            if at%12 or len(row)<i+3 or any(x[2]!=4 for x in row[i:i+3]):return False
            i+=3;at+=12
        else:i+=1;at+=d
    return True
def make_entries(records,info):
    out=[];run=[];status=None
    def flush():
        nonlocal run
        if len(run)>=4 and tied_ok([x[4] for x in run]):
            start,key,mode,meter,_=run[0]
            # If mode is absent preserve the actual signature and use its relative-major
            # reference. Do not claim it is definitely a major-key composition.
            known=mode in ("major","minor"); mode=mode if known else "major"
            out.append({**info,"id":info["id"]+"-"+str(start),"key":key,
                "mode":mode,"modeKnown":known,"tonic":(7*key+(9 if mode=="minor" else 0))%12,
                "meter":list(meter),"start":start,"bars":[x[4] for x in run]})
        run=[]
    for r in records:
        if r is None:flush();status=None;continue
        key=r[1:4]
        if key!=status:flush();status=key
        if run and r[0]!=run[-1][0]+1:flush()
        run.append(r)
    flush();return out
def parse_mscx(data,info):
    score=ET.fromstring(data).find("Score")
    if score is None:return []
    meta={n.get("name"):n.text or "" for n in score.findall("metaTag")}
    # Repository license is CC0. Also reject contradictory per-score notices.
    rights=meta.get("copyright","")
    if rights and "CC0" not in rights.upper():return []
    staffs=score.findall("Staff")
    if not staffs:return []
    staff=staffs[0]
    title=meta.get("movementTitle") or meta.get("workTitle") or info["title"]
    info={**info,"title":title,"composer":meta.get("composer") or info["composer"]}
    key=0;mode="";meter=(4,4);records=[]
    for number,bar in enumerate(staff.findall("Measure"),1):
        voices=bar.findall("voice")
        if not voices:records.append(None);continue
        v=voices[0]
        ks=v.find("KeySig")
        if ks is not None:key=int(ks.findtext("accidental","0"));mode=ks.findtext("mode","")
        ts=v.find("TimeSig")
        if ts is not None:meter=(int(ts.findtext("sigN")),int(ts.findtext("sigD")))
        if len(voices)!=1 or meter not in METERS or abs(key)>7 or any(x.tag in {"Tuplet","endTuplet","location","Ottava","grace","acciaccatura","appoggiatura","Tremolo","tremolo"} for x in v.iter()):
            records.append(None);continue
        total=48*meter[0]//meter[1];events=[];valid=True
        for event in v:
            if event.tag not in ("Chord","Rest"):continue
            typ=event.findtext("durationType","")
            d=total if typ=="measure" and event.tag=="Rest" else TICKS.get(typ,0)
            dots=int(event.findtext("dots","0"))
            if dots==1:d=d*3/2
            if dots>1 or d not in SUPPORTED:valid=False;break
            d=int(d)
            if event.tag=="Rest":events.append([None,None,d,0]);continue
            notes=event.findall("Note")
            if len(notes)!=1:valid=False;break
            note=notes[0]
            if note.find("pitch") is None or note.find("tpc") is None:valid=False;break
            pitch=int(note.findtext("pitch"));tpc=int(note.findtext("tpc"))
            l=LETTERS[(tpc-13)%7]
            ds=[o*7+l for o in range(9) if abs(pitch-(12*(o+1)+NAT[l]))<=2]
            if not ds or note.find("Tie") is not None or note.find("endSpanner") is not None:valid=False;break
            flags=0
            for tie in note.findall("Spanner"):
                if tie.get("type")=="Tie":
                    if tie.find("prev") is not None:flags|=1
                    if tie.find("next") is not None:flags|=2
            events.append([pitch,ds[0],d,flags])
        if valid and sum(e[2] for e in events)==total:records.append((number,key,mode,meter,events))
        else:records.append(None)
    return make_entries(records,info)
def get_catalogue(group,repo):
    if group=="song":
        rows=json.loads(fetch(raw(repo,"data/corpus_conversion.json")))
        paths=[r["in"].removeprefix("../") for r in rows]
    else:
        rows=csv.DictReader(io.StringIO(fetch(raw(repo,"data/scores.tsv")).decode("utf-8-sig")),delimiter="\t")
        paths=["scores/"+r["path"]+"/sq"+r["id"]+".mscx" for r in rows]
    paths=[p for p in paths if len(p.split("/"))>=3 and p.split("/")[1].split(",")[0] in HISTORICAL]
    # Round-robin across composers for variety rather than selecting only Schubert.
    rng=random.Random(11688);rng.shuffle(paths)
    by=collections.defaultdict(list)
    for p in paths:by[p.split("/")[1]].append(p)
    picked=[]
    while by and len(picked)<(400 if group=="song" else 240):
        for k in list(by):
            picked.append(by[k].pop())
            if not by[k]:del by[k]
    return [(group,repo,p) for p in picked]
def parse_early(data,info):
    root=ET.fromstring(data)
    for n in root.iter():n.tag=n.tag.split("}")[-1]
    if root.tag!="score-partwise":return []
    names=[n.text or "" for n in root.findall(".//creator") if n.get("type")=="composer"]
    creator=" ".join(names)
    # Exact surname match, not a broad free-text substring.
    # Exclude contemporary arrangements from the work selection; CC0 edition credits retained.
    if not any(re.search(r"\b"+re.escape(k)+r"\b",creator.lower()) for k in EARLY):return []
    info={**info,"composer":creator,"title":root.findtext("work/work-title") or root.findtext("movement-title") or info["title"]}
    part=root.find("part")
    if part is None:return []
    records=[];key=0;mode="";meter=(4,4);div=1
    for number,bar in enumerate(part.findall("measure"),1):
        a=bar.find("attributes")
        if a is not None:
            div=int(a.findtext("divisions",str(div)));key=int(a.findtext("key/fifths",str(key)))
            if a.find("key") is not None:mode=a.findtext("key/mode","")
            meter=(int(a.findtext("time/beats",str(meter[0]))),int(a.findtext("time/beat-type",str(meter[1]))))
        if div<=0 or meter not in METERS or abs(key)>7 or bar.find("backup") is not None or bar.find("forward") is not None:
            records.append(None);continue
        total=48*meter[0]//meter[1];events=[];valid=True
        for n in bar.findall("note"):
            if n.find("grace") is not None or n.find("chord") is not None or n.find("unpitched") is not None:valid=False;break
            d=float(n.findtext("duration","0"))*12/div
            if abs(d-round(d))>1e-6 or round(d) not in SUPPORTED:valid=False;break
            d=round(d)
            if n.find("rest") is not None:events.append([None,None,d,0]);continue
            p=n.find("pitch")
            if p is None:valid=False;break
            l="CDEFGAB".index(p.findtext("step"));o=int(p.findtext("octave"));acc=float(p.findtext("alter","0"))
            if acc!=int(acc) or abs(acc)>2:valid=False;break
            pitch=12*(o+1)+NAT[l]+int(acc)
            ties={t.get("type") for t in n.findall("tie")}
            flags=int("stop" in ties)+2*int("start" in ties)
            events.append([pitch,o*7+l,d,flags])
        if valid and sum(e[2] for e in events)==total and triplets_ok(events):records.append((number,key,mode,meter,events))
        else:records.append(None)
    return make_entries(records,info)
def early_catalogue():
    base="https://dataverse.lib.virginia.edu"
    url=base+"/api/datasets/:persistentId/?persistentId=doi:10.18130/V3/C4RD06"
    data=json.loads(fetch(url))["data"]["latestVersion"]["files"]
    return [("early",str(x["dataFile"]["id"]),x["dataFile"]["filename"]) for x in data
            if x["dataFile"]["filename"].lower().endswith(".xml")][:350]
def process(task):
    group,repo,path=task
    try:
        if group=="early":
            url="https://dataverse.lib.virginia.edu/api/access/datafile/"+repo
            info={"id":"uva-"+repo,"title":path.removesuffix(".xml"),"composer":"","group":group,
                  "source":"https://dataverse.lib.virginia.edu/file.xhtml?fileId="+repo,
                  "license":"CC0-1.0"}
            return parse_early(fetch(url),info)
        info={"id":Path(path).stem,"title":path.split("/")[-2].replace("_"," "),
              "composer":path.split("/")[1].replace("_"," "),"group":group,
              "source":browser(repo,path),"license":"CC0-1.0"}
        return parse_mscx(fetch(raw(repo,path)),info)
    except Exception as e:
        print("skip",group,path,str(e)[:100]);return []
def selftest():
    n=[60,28,12,0]
    records=[(i,0,"major",(4,4),[n]*4) for i in range(1,5)]
    r=make_entries(records,{"id":"test"});assert len(r)==1 and len(r[0]["bars"])==4
    assert tied_ok([[[60,28,12,2],[60,28,12,1]]])
    assert not tied_ok([[[60,28,12,2],[62,29,12,1]]])
    assert triplets_ok([[60,28,4,0]]*3) and not triplets_ok([[60,28,4,0]]*2)
def main():
    selftest()
    if "--self-test" in sys.argv:return
    out=Path(sys.argv[1]);out.parent.mkdir(parents=True,exist_ok=True)
    if out.exists():
        try:
            cached=json.loads(out.read_text())
            if cached.get("schema")==2 and len({e["source"] for e in cached["entries"]})>=50:return
        except Exception:pass
    tasks=[]
    for group,repo in SOURCES.items():
        try:tasks.extend(get_catalogue(group,repo))
        except Exception as e:print("catalogue unavailable",group,str(e))
    try:tasks.extend(early_catalogue())
    except Exception as e:print("early catalogue unavailable",str(e))
    entries=[]
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        for rows in pool.map(process,tasks):entries.extend(rows)
    # A full contiguous run is kept, not overlapping duplicate excerpts.
    by=collections.defaultdict(set)
    for e in entries:by[e["group"]].add(e["source"])
    print("REAL SCORE LIBRARY", {k:len(v) for k,v in by.items()}, "bars",sum(len(e["bars"]) for e in entries))
    if not entries:raise RuntimeError("No actual scores; bundled seed remains available")
    tmp=out.with_suffix(".tmp");tmp.write_text(json.dumps({"schema":2,"entries":entries},ensure_ascii=False,separators=(",",":")),encoding="utf-8");tmp.replace(out)
if __name__=="__main__":main()
