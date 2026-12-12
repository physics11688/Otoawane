"""Fetch original Iowa MIS recordings and convert to lossless PCM WAV at build time."""
import json
import pathlib
import subprocess
import tempfile
import urllib.request
import urllib.parse
from html.parser import HTMLParser

BASE = "https://theremin.music.uiowa.edu/"
SOURCES = json.loads("{\"bb-trumpet\":[\"MISBbtrumpet.html\",\"Trumpet.novib.mf.C4B4.aiff\"],\"flute\":[\"MISflute.html\",\"Flute.nonvib.mf.B3B4.aiff\"],\"bb-clarinet\":[\"MISBbclarinet.html\",\"BbClar.mf.C4B4.aiff\"],\"alto-sax\":[\"MISaltosaxophone.html\",\"AltoSax.NoVib.mf.C4B4.aiff\"],\"f-horn\":[\"MISFrenchhorn.html\",\"Horn.mf.C4B4.aiff\"],\"trombone\":[\"MIStenortrombone.html\",\"TenorTrombone.mf.C3B3.aiff\"],\"tuba\":[\"MIStuba.html\",\"Tuba.mf.C2B2.aiff\"]}")

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            href = dict(attrs).get("href")
            if href:
                self.links.append(href)

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Otoawane educational instrument samples/1.0"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return r.read()

def resolve(page, filename):
    parser = Links()
    parser.feed(fetch(BASE + page).decode("utf-8", errors="replace"))
    matches = [urllib.parse.urljoin(BASE + page, href.replace(" ", "%20")) for href in parser.links
               if urllib.parse.unquote(urllib.parse.urlsplit(href).path).rsplit("/", 1)[-1] == filename]
    if not matches:
        raise RuntimeError(f"Official source link not found: {filename}")
    url = matches[0]
    if urllib.parse.urlsplit(url).hostname != "theremin.music.uiowa.edu":
        raise RuntimeError(f"Unexpected audio host: {url}")
    return url

def main():
    import sys
    output = pathlib.Path(sys.argv[1])
    output.mkdir(parents=True, exist_ok=True)
    manifest = {}
    with tempfile.TemporaryDirectory() as tmp:
        for key, (page, filename) in SOURCES.items():
            url = resolve(page, filename)
            source = pathlib.Path(tmp) / filename
            source.write_bytes(fetch(url))
            if source.read_bytes()[:4] != b"FORM":
                raise RuntimeError(f"Invalid AIFF: {url}")
            target = output / (key + ".wav")
            subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(source),
                            "-c:a", "pcm_s16le", str(target)], check=True)
            import wave
            with wave.open(str(target), "rb") as wav:
                if wav.getnframes() < wav.getframerate() or wav.getsampwidth() != 2:
                    raise RuntimeError(f"Invalid converted audio: {key}")
                manifest[key] = {"source": url, "sampleRate": wav.getframerate(),
                                 "channels": wav.getnchannels(), "frames": wav.getnframes()}
            print(f"Prepared {key}: {target.stat().st_size} bytes", flush=True)
    (output / "sources.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

if __name__ == "__main__":
    main()
