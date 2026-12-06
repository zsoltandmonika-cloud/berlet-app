#!/usr/bin/env python3
"""Read only public product sitemap metadata; match exact medicine identities."""
import json,re,unicodedata,urllib.request,urllib.parse,urllib.robotparser,xml.etree.ElementTree as ET
from pathlib import Path
BASE='https://benu.hu'
UA='SHO-Public-Reference-Index/1.0'
def key(s):
    s=unicodedata.normalize('NFKD',s.casefold())
    s=''.join(c for c in s if not unicodedata.combining(c))
    s=re.sub(r'\s*\d+\s*(?:db|x|darab)\s*$','',s)
    return re.sub(r'[^a-z0-9]+','',s)
def get(url,limit=20_000_000):
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':UA}),timeout=20) as r:
        if urllib.parse.urlsplit(r.geturl()).hostname not in ('benu.hu','www.benu.hu'): raise ValueError('unexpected host')
        data=r.read(limit+1)
    if len(data)>limit: raise ValueError('size limit')
    return data
def xml(url): return ET.fromstring(get(url))
def main():
    rp=urllib.robotparser.RobotFileParser()
    rp.parse(get(BASE+'/robots.txt',500_000).decode().splitlines())
    catalog=json.loads(Path('healthhub/smart-medication-catalog-v1.json').read_text())
    names={}
    for rec in catalog['records']: names.setdefault(key(rec['name']),[]).append(rec)
    ns={'s':'http://www.sitemaps.org/schemas/sitemap/0.9','i':'http://www.google.com/schemas/sitemap-image/1.1'}
    root=xml(BASE+'/sitemap.xml')
    children=[x.text for x in root.findall('s:sitemap/s:loc',ns) if x.text and 'sitemap_products' in x.text]
    if not children: raise RuntimeError('No product sitemap found')
    result={}
    for u in children[:12]:
        if urllib.parse.urlsplit(u).hostname not in ('benu.hu','www.benu.hu'): continue
        tree=xml(u)
        for node in tree.findall('s:url',ns):
            page=node.findtext('s:loc',namespaces=ns) or ''
            photo=node.findtext('i:image/i:loc',namespaces=ns) or ''
            title=node.findtext('i:image/i:title',namespaces=ns) or ''
            if not title or not photo or not rp.can_fetch(UA,page): continue
            if urllib.parse.urlsplit(page).hostname not in ('benu.hu','www.benu.hu'): continue
            image=urllib.parse.urlsplit(photo)
            if image.scheme!='https' or image.hostname not in ('cdn.shopify.com','benu.hu','www.benu.hu'): continue
            matches=names.get(key(title),[])
            if len(matches)!=1: continue
            rec=matches[0]
            if key(urllib.parse.unquote(urllib.parse.urlsplit(page).path.split('/')[-1]).replace('-',' '))!=key(rec['name']): continue
            result.setdefault(rec['name'],{'url':photo,'page':page,'title':title,'source':'BENU','market':'HU'})
    print('Exact matches:',len(result))
    print('Algopyrin candidates:',json.dumps({k:v for k,v in result.items() if 'algopyrin' in k.lower()},ensure_ascii=False))
    if not result: raise RuntimeError('No exact photo matches')
    Path('healthhub/smart-medication-photo-index-v1.json').write_text(json.dumps({'source':'BENU public sitemap','photos':result},ensure_ascii=False,separators=(',',':')))
if __name__=='__main__': main()
