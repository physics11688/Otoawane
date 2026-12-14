"""Download individually labelled University of Iowa clarinet notes for validation."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json, re, urllib.parse
from prepare_models import fetch, Links
PAGE = "https://theremin.music.uiowa.edu/MIS-Pitches-2012/MISBbClarinet2012.html"
OUT = Path("_pitch_test/iowa")
OUT.mkdir(parents=True, exist_ok=True)
p = Links()
p.feed(fetch(PAGE).decode("utf-8", errors="replace"))
notes = {"C":0,"Db":1,"D":2,"Eb":3,"E":4,"F":5,"Gb":6,"G":7,"Ab":8,"A":9,"Bb":10,"B":11}
exclusions = json.loads(Path(__file__).with_name("clarinet_test_exclusions.json").read_text(encoding="utf8"))
excluded = {(row["note"], row["midi"]) for row in exclusions}
entries = {}
for href in p.links:
    url = urllib.parse.urljoin(PAGE, href.replace(" ", "%20"))
    name = urllib.parse.unquote(urllib.parse.urlsplit(url).path).rsplit("/",1)[-1]
    m = re.fullmatch(r"BbClarinet\.ff\.([A-G]b?)([3-6])\.stereo\.aiff?", name, re.I)
    if not m or urllib.parse.urlsplit(url).hostname != "theremin.music.uiowa.edu": continue
    note, octave = m.group(1), int(m.group(2))
    if note not in notes: continue
    midi = (octave+1)*12+notes[note]
    if (note+str(octave), midi) in excluded:
        print("Excluded unreliable reference:", name, flush=True)
        continue
    entries[midi] = dict(note=note+str(octave), midi=midi, file=name, url=url)
def download(row):
    data=fetch(row["url"])
    if data[:4]!=b"FORM": raise RuntimeError("Not an AIFF: "+row["url"])
    (OUT/row["file"]).write_bytes(data)
    print("Downloaded",row["note"],len(data),flush=True)
    return row
if len(entries)<40: raise RuntimeError("Too few labelled notes: "+str(len(entries)))
with ThreadPoolExecutor(max_workers=6) as pool:
    rows=list(pool.map(download, sorted(entries.values(),key=lambda x:x["midi"])))
(OUT/"manifest.json").write_text(json.dumps(rows),encoding="utf8")
