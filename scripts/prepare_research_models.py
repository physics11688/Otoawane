"""Select real single notes from the two official, licensed research datasets.

TinySOL: natural recordings only (no digital retuning/resampling).
Good-sounds: annotated good-sound single notes, noncommercial use only.
No synthesized or pitch-shifted substitutes. Preserve source audio sample rate.
"""
import argparse, collections, csv, io, json, pathlib, re, subprocess, tarfile, tempfile, urllib.request
from pathlib import PurePosixPath

TINY = "https://zenodo.org/records/3685367"
GOOD = "https://zenodo.org/records/4588740"
TINY_CREDIT = "C.-E. Cella, D. Ghisi, V. Lostanlen, F. Levy, J. Fineberg, Y. Maresz, TinySOL v6 (2020); original recordings IRCAM. CC BY 4.0."
GOOD_CREDIT = "O. Romani Picas, H. Parra Rodriguez, D. Dabiri, X. Serra et al., Good-sounds, MTG / Universitat Pompeu Fabra. CC BY-NC 4.0. AES 138 (2015), A real-time system for measuring sound goodness in instrumental sounds."
# MIDI concert-pitch targets; nearest available natural recording, without transposition.
TARGETS = {
 "Bass Tuba":("tuba","チューバ",[34,41,48]),
 "French Horn":("f-horn","Fホルン",[48,55,60]),
 "Trombone":("trombone","トロンボーン",[46,53,58]),
 "Trumpet in C":("c-trumpet","C管トランペット",[60,67,72]),
 "Contrabass":("double-bass","コントラバス",[36,43,48]),
 "Violin":("violin","ヴァイオリン",[55,67,76]),
 "Viola":("viola","ヴィオラ",[48,60,69]),
 "Violoncello":("cello","チェロ",[36,48,55]),
 "Bassoon":("bassoon","ファゴット",[43,53,60]),
 "Clarinet in B-flat":("bb-clarinet","B♭クラリネット",[52,58,67]),
 "Flute":("flute","フルート",[60,67,72]),
 "Oboe":("oboe","オーボエ",[58,65,72]),
 "Alto Saxophone":("alto-sax","アルトサックス",[51,58,65]),
}
G_TARGETS = {
 "flute": TARGETS["Flute"],"cello": TARGETS["Violoncello"],
 "clarinet":("bb-clarinet","クラリネット（管種未記載）",[52,58,67]),
 "trumpet":("bb-trumpet","トランペット（管種未記載）",[58,65,70]),
 "violin":TARGETS["Violin"],"sax_alto":TARGETS["Alto Saxophone"],
 "sax_tenor":("tenor-sax","テナーサックス",[46,53,60]),
 "sax_baritone":("baritone-sax","バリトンサックス",[39,46,53]),
 "oboe":TARGETS["Oboe"],"piccolo":("piccolo","ピッコロ",[74,81,88]),
 "bass":TARGETS["Contrabass"],
}

def request(url):
    return urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"Otoawane education/1.0"}),timeout=90)
def fetch(url):
    with request(url) as r: return r.read()
def fileurl(record,name): return f"{record}/files/{name}?download=1"
def note(m): return ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"][m%12]+str(m//12-1)
def select(rows, targets):
    chosen=[]; used=set()
    for target in targets:
        candidates=[r for r in rows if r["midi"] not in used]
        if not candidates: break
        r=min(candidates,key=lambda r:(abs(r["midi"]-target),r["dyn"]!="mf",str(r["path"])))
        chosen.append(r);used.add(r["midi"])
    return chosen
def entry(source, inst, label, row, name):
    return dict(id=f"{source}-{inst}-{row['midi']}",instrument=inst,label=label,note=note(row["midi"]),
        midi=row["midi"],dynamics=row["dyn"],file=name,original=row["path"],
        source=source,sourceUrl=TINY if source=="tinysol" else GOOD,
        license="CC BY 4.0" if source=="tinysol" else "CC BY-NC 4.0",
        credit=TINY_CREDIT if source=="tinysol" else GOOD_CREDIT)
def manifest(out, entries):
    if not entries: raise RuntimeError("No selected audio extracted")
    (out/"manifest.json").write_text(json.dumps(entries,ensure_ascii=False,indent=2),encoding="utf-8")
def tiny(out):
    csv_text=fetch(fileurl(TINY,"TinySOL_metadata.csv")).decode("utf-8-sig")
    groups=collections.defaultdict(list)
    for r in csv.reader(io.StringIO(csv_text)):
        if len(r)<14 or r[4] not in TARGETS or r[5]!="ord": continue
        path=r[0]
        # Natural tag N only, plus explicit metadata false; reject all T/R corrections.
        if r[13].strip().lower()!="false" or not path.endswith("-N.wav"): continue
        try: midi=int(r[8])
        except ValueError: continue
        groups[r[4]].append(dict(path=path,midi=midi,dyn=r[9]))
    wanted={}
    for family,(inst,label,targets) in TARGETS.items():
        for row in select(groups[family],targets):
            name=f"{inst}-{row['midi']}.wav"
            wanted[row["path"].lstrip("./")]=entry("tinysol",inst,label,row,name)
    if not wanted: raise RuntimeError("No natural TinySOL samples in metadata")
    entries=[]
    with request(fileurl(TINY,"TinySOL.tar.gz")) as stream, tarfile.open(fileobj=stream,mode="r|gz") as archive:
        for member in archive:
            if not member.isfile(): continue
            path=member.name.lstrip("./")
            key=path if path in wanted else next((k for k in wanted if path.endswith("/"+k)),None)
            if key is None: continue
            e=wanted.pop(key)
            data=archive.extractfile(member).read()
            if not data.startswith(b"RIFF") or data[8:12]!=b"WAVE": raise RuntimeError("Invalid WAV "+path)
            (out/e["file"]).write_bytes(data);entries.append(e)
            if not wanted: break
    if wanted: raise RuntimeError("Missing selected TinySOL audio: "+str(list(wanted)[:5]))
    manifest(out,entries)
def records(data, table):
    if isinstance(data,list):
        return [x.get("fields",x) for x in data if isinstance(x,dict)]
    if isinstance(data,dict):
        for key in (table,"data","results"):
            if key in data: return records(data[key],table)
        if data and all(isinstance(v,dict) for v in data.values()):
            return [dict(v,id=v.get("id",k)) for k,v in data.items()]
    raise RuntimeError("Unexpected metadata format: "+table)
def good(out):
    from remotezip import RemoteZip
    sounds=records(json.loads(fetch(fileurl(GOOD,"sounds.json"))),"sounds")
    takes=records(json.loads(fetch(fileurl(GOOD,"takes.json"))),"takes")
    byid=collections.defaultdict(list)
    for t in takes:
        if t.get("filename"): byid[str(t.get("sound_id"))].append(t)
    groups=collections.defaultdict(list)
    for r in sounds:
        inst=r.get("instrument")
        tags=r.get("klass")
        tags=tags if isinstance(tags,list) else re.split(r"[,;| ]+",str(tags or ""))
        if inst not in G_TARGETS or "good-sound" not in tags or any("bad" in t or "scale" in t for t in tags): continue
        try: midi=int(r["semitone"])
        except (ValueError,TypeError,KeyError): continue
        for t in sorted(byid[str(r.get("id"))],key=lambda v:str(v.get("filename"))):
            path=str(t["filename"]).replace("\\","/")
            if not path.lower().endswith(".flac"): continue
            groups[inst].append(dict(path=path,midi=midi,dyn=str(r.get("dynamics") or "未記載"),pack=str(r.get("pack_filename") or "")))
            break
    wanted=[]
    for source,(inst,label,targets) in G_TARGETS.items():
        for row in select(groups[source],targets): wanted.append((inst,label,row))
    if not wanted: raise RuntimeError("No good-sound annotations matched")
    entries=[]
    # HTTP range access to the central directory and selected FLAC files only.
    # Never download the full 13.9 GB archive.
    with RemoteZip(fileurl(GOOD,"good-sounds.zip"),timeout=90) as archive, tempfile.TemporaryDirectory() as temp:
        names=archive.namelist()
        bybase=collections.defaultdict(list)
        for p in names: bybase[PurePosixPath(p).name].append(p)
        for inst,label,row in wanted:
            path=row["path"].lstrip("./")
            candidates=bybase[PurePosixPath(path).name]
            exact=[p for p in candidates if p==path or p.endswith("/"+path)]
            if len(exact)==1: candidates=exact
            elif row["pack"]:
                packed=[p for p in candidates if row["pack"] in p.split("/")]
                if packed: candidates=packed
            if len(candidates)!=1:
                print("Ambiguous or missing FLAC:",path,flush=True);continue
            member=candidates[0]
            source=pathlib.Path(temp)/"sample.flac"
            data=archive.read(member)
            if not data.startswith(b"fLaC"): raise RuntimeError("Invalid FLAC "+member)
            source.write_bytes(data)
            name=f"{inst}-{row['midi']}.wav";row["path"]=member
            # 24-bit PCM retains broad dynamic range, no gain or pitch processing.
            subprocess.run(["ffmpeg","-nostdin","-v","error","-y","-i",str(source),"-c:a","pcm_s24le",str(out/name)],check=True)
            entries.append(entry("goodsounds",inst,label,row,name))
    manifest(out,entries)
def main():
    p=argparse.ArgumentParser();p.add_argument("source",choices=["tinysol","goodsounds"]);p.add_argument("output");a=p.parse_args()
    out=pathlib.Path(a.output);out.mkdir(parents=True,exist_ok=True)
    if (out/"manifest.json").exists(): print("Using cached selected recordings",flush=True);return
    (tiny if a.source=="tinysol" else good)(out)
if __name__=="__main__": main()
