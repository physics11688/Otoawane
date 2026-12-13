import json, pathlib, urllib.request, urllib.parse, concurrent.futures
root=pathlib.Path('_pitch_test/continuous');root.mkdir(parents=True,exist_ok=True)
rows=json.loads(pathlib.Path('scripts/itm-flute-manifest.json').read_text())
base='https://raw.githubusercontent.com/izzymaclachlan/datasets/3b9add1a5926450af0a8909832d3f6e93277647d/'
def fetch(row):
    for k,ext in [('audio','.wav'),('annotation','.txt')]:
        dest=root/(str(row['id'])+ext)
        if not dest.exists():
            req=urllib.request.Request(base+urllib.parse.quote(row[k]),headers={'User-Agent':'Otoawane-research-benchmark'})
            with urllib.request.urlopen(req,timeout=90) as r: data=r.read()
            if len(data)<100: raise ValueError(str(dest))
            dest.write_bytes(data)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool: list(pool.map(fetch,rows))
print('Downloaded',len(rows),'annotated continuous flute recordings')
