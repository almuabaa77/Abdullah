from argparse import ArgumentParser
from pathlib import Path
from collections import Counter
from hashlib import sha256
import json
import xml.etree.ElementTree as ET

parser = ArgumentParser(description='Build the Madani QPC V1 numeric layout from captured verse coordinates and Tanzil metadata.')
parser.add_argument('source', type=Path)
parser.add_argument('output', type=Path)
args = parser.parse_args()
source = args.source
output = args.output
xml = (source / 'quran-data.xml').read_bytes()
metadata = ET.fromstring(xml)
assert metadata.attrib['version'] == '1.0' and metadata.attrib['license'] == 'cc-by'
chapters = [json.loads((source / f'chapter-{i}.json').read_text()) for i in range(1, 115)]
offsets = [0]
for chapter, row in zip(chapters, metadata.findall('./suras/sura'), strict=True):
    assert len(chapter) == int(row.attrib['ayas'])
    offsets.append(offsets[-1] + len(chapter))
assert offsets[-1] == 6236
def index(row):
    return offsets[int(row.attrib['sura']) - 1] + int(row.attrib['aya']) - 1
juz = [index(row) for row in metadata.findall('./juzs/juz')]
hizb_quarters = metadata.findall('./hizbs/quarter')
assert len(hizb_quarters) == 240
hizb = [index(row) for row in hizb_quarters[::4]]
assert len(juz) == 30 and len(hizb) == 60
counts = Counter()
verses = []
for chapter in chapters:
    for ayah in chapter:
        slices = []
        for page, line, token_type in ayah:
            assert 1 <= page <= 604 and 1 <= line <= 15 and token_type in ('word', 'end')
            position = (page - 1) * 15 + line - 1
            counts[position] += 1
            if not slices or slices[-1][0] != position:
                slices.append([position, 0, 0])
            slices[-1][1] += 1
            slices[-1][2] += token_type == 'word'
        verses.append(sum(slices, []))
assert len(verses) == 6236 and len({line // 15 for line in counts}) == 604
for page in metadata.findall('./pages/page'):
    p = int(page.attrib['index'])
    assert verses[index(page)][0] // 15 + 1 == p
data = {'edition':'madani-hafs-qpc-v1-1405h', 'pages':604, 'ayahs':6236, 'lines':dict(sorted(counts.items())), 'verses':verses,
        'juzStarts':juz, 'hizbStarts':hizb, 'tanzilMetadataSha256':sha256(xml).hexdigest()}
data['coordinatesSha256'] = sha256(json.dumps(verses,separators=(',',':')).encode()).hexdigest()
output.write_text(json.dumps(data,separators=(',',':'))+'\n')
print(output.stat().st_size,data['coordinatesSha256'])
