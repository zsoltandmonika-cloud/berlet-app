#!/usr/bin/env python3
"""Build a public, deduplicated medication search index. No personal data."""
import csv, io, json, pathlib, urllib.request, datetime
URL='https://www.ogyei.gov.hu/generalt_listak/tk_lista.csv'
with urllib.request.urlopen(urllib.request.Request(URL,headers={'User-Agent':'SHO public catalog'}),timeout=30) as r:
    raw=r.read(25_000_001)
assert 1000<len(raw)<=25_000_000
for enc in ('utf-8-sig','cp1250','iso-8859-2'):
    try: data=raw.decode(enc);break
    except UnicodeDecodeError: continue
reader=csv.DictReader(io.StringIO(data),delimiter=';')
rows={}
for line in reader:
    line={str(k or '').strip():str(v or '').strip() for k,v in line.items()}
    name=line.get('Név','');ingredient=line.get('INN','');reg=line.get('TK-szám','')
    if not name or not reg: continue
    key=(name.casefold(),ingredient.casefold())
    item=rows.setdefault(key,{'name':name,'ingredient':ingredient,'registrations':[]})
    if reg not in item['registrations']:item['registrations'].append(reg)
assert len(rows)>100 and any('algopyrin' in v['name'].lower() for v in rows.values())
out={'source':'NNGYK','sourceUrl':URL,'generatedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'records':sorted(rows.values(),key=lambda x:x['name'].casefold())}
path=pathlib.Path('healthhub/smart-medication-catalog-v1.json')
path.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Catalog products',len(rows),'bytes',path.stat().st_size)
