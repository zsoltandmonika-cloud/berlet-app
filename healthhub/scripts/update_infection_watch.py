#!/usr/bin/env python3
"""Public NNGYK reports -> HealthHub Infection Watch. Never use unvalidated estimates."""
from __future__ import annotations
import io
import json
import re
import sys
import unicodedata
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

import pdfplumber
import requests
from bs4 import BeautifulSoup

ROOT=Path(__file__).resolve().parents[1]
OUTPUT=ROOT/"data/infection-watch.json"
HISTORY=ROOT/"data/infection-history.json"
LIST="https://jarvpub.nngyk.gov.hu/hu/fertozo-betegsegek-heti-adatai"
FALLBACK_LIST="https://nngyk.gov.hu/hu/fertozo-betegsegek/fertozo-betegsegek-heti-adatai.html"
ALLOWED={"nngyk.gov.hu","jarvpub.nngyk.gov.hu"}
SESSION=requests.Session()
SESSION.headers.update({"User-Agent":"HealthHubNNGYKWatch/1.0 (+https://github.com/zsoltandmonika-cloud/berlet-app)"})

def get(url):
    if not url.startswith("https://") or urlparse(url).hostname not in ALLOWED:
        raise ValueError("Non-NNGYK URL rejected: "+url)
    result=SESSION.get(url,timeout=40,allow_redirects=True)
    result.raise_for_status()
    if urlparse(result.url).hostname not in ALLOWED or len(result.content)>15_000_000:
        raise ValueError("NNGYK redirect or response size rejected")
    return result

def canonical(text):
    return re.sub(r"\s+"," ",unicodedata.normalize("NFKC",str(text or "")).replace("\u00ad","")).strip()

def week_id(text):
    m=re.search(r"(20\d{2})[\s._-]+(\d{1,2})[\s._-]+h[eé]t\b",text,re.I)
    if not m:return None
    year,week=int(m.group(1)),int(m.group(2))
    return (year,week) if 1<=week<=date(year,12,28).isocalendar().week else None

def latest_pdf():
    found=[]
    for source in (LIST,FALLBACK_LIST):
        try:
            soup=BeautifulSoup(get(source).text,"html.parser")
            for a in soup.select("a[href]"):
                href=urljoin(source,a["href"])
                full=canonical(a.get_text(" ",strip=True))+" "+href
                if ".pdf" not in href.lower() or ("jarvany" not in full.lower() and "j%C3%A1rv" not in full):
                    continue
                key=week_id(full) or week_id(href.replace("_"," "))
                if key and urlparse(href).hostname in ALLOWED:
                    found.append((key,href))
        except (requests.RequestException,ValueError) as e:
            print("NNGYK index unavailable:",source,e,file=sys.stderr)
    if not found:
        raise RuntimeError("No valid weekly NNGYK PDF discovered. Snapshot unchanged.")
    return max(found,key=lambda pair:pair[0])

def number(s):
    s=canonical(s).replace(" ","")
    if s in ("-","–","—"):return 0
    if not s.isdigit():raise ValueError("Non-numeric surveillance value "+repr(s))
    return int(s)

def find_row(tables,target):
    for table in tables:
        for row in table or []:
            if row and canonical(row[0]).casefold()==target.casefold():
                return [canonical(v) for v in row]
    return None

def extract_pdf(blob,key):
    if not blob.startswith(b"%PDF"):raise ValueError("Downloaded report is not a PDF")
    with pdfplumber.open(io.BytesIO(blob)) as pdf:
        if len(pdf.pages)<3:raise ValueError("NNGYK PDF requires three pages")
        if week_id(canonical(pdf.pages[0].extract_text() or ""))!=key:
            raise ValueError("Official report year/week do not match NNGYK index")
        opts={"vertical_strategy":"lines","horizontal_strategy":"lines","intersection_tolerance":5,"snap_tolerance":3}
        # NNGYK swapped national and territorial table pages in week 40/2026.
        # Identify tables by verified row labels, never by fixed PDF page number.
        tables=[page.extract_tables(table_settings=opts) for page in pdf.pages[1:]]
        territorial=[]
        hepatitis=[]
        for candidate in tables:
            b=find_row(candidate,"Budapest")
            n=find_row(candidate,"Összesen (Total)") or find_row(candidate,"Összesen")
            if b and n:territorial.append((b,n))
            h=find_row(candidate,"Hepatitis A")
            if h:hepatitis.append(h)
        if len(territorial)!=1 or len(hepatitis)!=1:
            raise ValueError("NNGYK official table ambiguous or missing: territorial="+str(len(territorial))+
                             ", national="+str(len(hepatitis)))
        b,n=territorial[0]
        hep=hepatitis[0]
        if len(b)<6 or len(n)<6 or len(hep)<4:
            raise ValueError("NNGYK report required Budapest/total/Hepatitis A cells incomplete")
        bc=[number(x) for x in b[1:6]]
        nc=[number(x) for x in n[1:6]]
        total,median=number(hep[1]),number(hep[3])
        if total!=nc[4] or any(x>y for x,y in zip(bc,nc)):
            raise ValueError("Official national/Budapest table cross-check failed")
        return {"budapest":{"campylobacteriosis":bc[0],"salmonellosis":bc[1],"rotavirus":bc[2],"hepatitisA":bc[4]},
                "national":{"hepatitisA":total,"hepatitisMedian":median},"week":list(key)}

def respiratory_source(key):
    year,week=key
    root="https://nngyk.gov.hu/hu/integralt-felugyeleti-rendszer-eredmenyei/"
    integrated="integralt-felugyeleti-rendszer-eredmenyei"
    summer="interszezonalis-leguti-figyeloszolgalat-adatai"
    slugs=(integrated,summer) if week>=40 or week<=20 else (summer,integrated)
    for slug in slugs:
        url=root+slug+f"-{year}-{week}-het.html"
        try:res=get(url)
        except requests.RequestException:continue
        soup=BeautifulSoup(res.text,"html.parser")
        title=soup.find("h1")
        if not title or week_id(canonical(title.get_text(" ",strip=True)))!=key:continue
        text=canonical(soup.get_text(" ",strip=True))
        if "SARS-CoV-2" not in text or "RSV" not in text or "influenza" not in text.lower():continue
        return url,text
    raise RuntimeError("Matching NNGYK respiratory report unavailable; last snapshot preserved.")

def topic(text,start,end):
    m=re.search(start,text,re.I)
    if not m:return ""
    part=text[m.end():m.end()+1250]
    stop=re.search(end,part,re.I)
    return part[:stop.start()] if stop else part

def levels(text):
    covid=topic(text,"(?:NNGYK|ONI) szennyvíz koronavírus korai előrejelző rendszer eredményei",r"[1234]\. ábra")
    influenza=topic(text,"(?:NNGYK|ONI) szennyvíz influenza A korai előrejelző rendszer eredményei",r"[456]\. ábra")
    rsv=topic(text,"(?:NNGYK|ONI) szennyvíz RSV korai előrejelző rendszer eredményei",r"[6789]\. ábra")
    if not any((covid,influenza,rsv)):
        raise ValueError("No extractable NNGYK wastewater sections")
    rising=bool(re.search(r"(?<!nem )emelked(?:ik|és|ő|ett)",covid,re.I))
    low_influenza=bool(re.search(r"(egyik|sehol).{0,110}kimutatási határ felett",influenza,re.I))
    low_rsv=bool(re.search(r"alacsony szinten|egyik.{0,110}sem volt kimutatási határ felett",rsv,re.I))
    return {
      "covid":{"level":"watch" if rising else "unknown","label":"Emelkedő szennyvízjelzés" if rising else "Nincs egyértelmű trendjelzés",
        "summary":"Az NNGYK szennyvíz-megfigyelése a víruskoncentráció növekedésére utal." if rising else "A gépi feldolgozás nem azonosított megbízhatóan növekvő szennyvízjelzést."},
      "influenza":{"level":"low" if low_influenza else "unknown","label":"Alacsony szennyvízjelzés" if low_influenza else "Nem besorolható",
        "summary":"A vizsgált mintákban nem találtak kimutatási határ feletti influenza A-koncentrációt." if low_influenza else "Influenza A: nincs automatikusan besorolható hivatalos jelzés."},
      "rsv":{"level":"low" if low_rsv else "unknown","label":"Alacsony szennyvízjelzés" if low_rsv else "Nem besorolható",
        "summary":"A szennyvízjelentés alacsony RSV-aktivitásra utal." if low_rsv else "RSV: nincs automatikusan besorolható hivatalos jelzés."}
    }

def hepatitis_level(count,median):
    # HealthHub informational heuristic, NOT an official NNGYK alert threshold.
    if median<=0:return "unknown","Nincs összevethető medián"
    ratio=count/median
    if ratio>=5 and count>=20:return "high","Legalább ötszörös országos heti medián"
    if ratio>=3 and count>=10:return "elevated","Legalább háromszoros országos heti medián"
    if ratio>=1.5 and count>=10:return "watch","Országosan a heti medián felett"
    return "low","Országos heti medián közelében"

def payload(key,pdf_url,raw,resp_url,signals):
    year,week=key
    start=date.fromisocalendar(year,week,1)
    end=start+timedelta(days=6)
    b=raw["budapest"]
    n=raw["national"]
    hep_level,hep_label=hepatitis_level(n["hepatitisA"],n["hepatitisMedian"])
    items=[]
    for code,title in (("influenza","Influenza A"),("covid","COVID-19 / SARS-CoV-2"),("rsv","RSV")):
        signal=signals[code]
        items.append({"key":code,"name":title,"level":signal["level"],"label":signal["label"],
          "scope":"Országos megfigyelés · Budapest ahol közölt",
          "summary":signal["summary"],
          "detail":"A szennyvízjelzés nem fertőzésszám. Városi mintaterületi részletek a hivatkozott NNGYK jelentésben."})
    items.extend([
      {"key":"gastro","name":"Gyomor-bélrendszeri fertőzések","level":"unknown","label":"Budapesti bejelentések, trend nélkül","scope":"Budapest",
       "summary":f"Campylobacteriosis: {b['campylobacteriosis']}; salmonellosis: {b['salmonellosis']}; rotavírus-gastroenteritis: {b['rotavirus']} heti jelentés.",
       "detail":"A három külön kórkép előzetes bejelentései. Nem adhatók össze egyetlen általános fertőzési indexként."},
      {"key":"hepatitis","name":"Hepatitis A","level":hep_level,"label":hep_label,
       "scope":"Országos összesítés · Budapest külön",
       "summary":f"Országosan {n['hepatitisA']} heti eset; ötéves heti medián {n['hepatitisMedian']}. Budapest: {b['hepatitisA']} bejelentés.",
       "detail":"Országos heti összehasonlítás az NNGYK jelentésében közölt ötéves mediánnal. Előzetes, részben tisztított adatok."}
    ])
    alert_count=sum(x["level"] in ("watch","elevated","high") for x in items)
    return {"schema":"healthhub.infection-watch/1","edition":f"{year}-W{week:02d}-auto",
        "sourceWeek":f"{year}. {week:02d}. hét","periodStart":start.isoformat(),"periodEnd":end.isoformat(),
        "reviewedOn":datetime.now(timezone.utc).date().isoformat(),
        "geography":"Budapest · országos kitekintés",
        "overall":{"level":"watch" if alert_count else "unknown",
            "label":"FIGYELMET ÉRDEMEL" if alert_count else "NINCS KIEMELT JELZÉS",
            "description":f"{alert_count} kiemelt jelzés. Ez nem egyéni fertőzéskockázat és nem hatósági riasztás."},
        "items":items,"sources":{"respiratory":resp_url,"weekly":LIST,"weeklyPdf":pdf_url},
        "methodology":"A HealthHub saját színei NEM NNGYK riasztási fokozatok. Hepatitis A esetek / ötéves heti medián: sárga ≥1,5×, narancs ≥3×, piros ≥5× (utóbbinál legalább 20 eset). A surveillance mutatókat nem adjuk össze. Hiányzó adat nem bizonyít alacsony kockázatot.",
        "raw":raw,"respiratoryWeek":f"{year}. {week:02d}. hét"}


RESP_INDEX="https://nngyk.gov.hu/hu/integralt-felugyeleti-rendszer-eredmenyei.html"
WASTE_INDEX="https://nngyk.gov.hu/hu/szennyviz.html"
WASTE_ROOT="https://nngyk.gov.hu/hu/heti-szennyvizvizsgalati-eredmenyek/"
def report_key(text):
    m=re.search(r"(20\d{2})[\s._-]+(\d{1,2})[\s._-]+h[eé]t(?:i)?\b",canonical(text),re.I)
    if not m:return None
    y,w=map(int,m.groups())
    return (y,w) if 1<=w<=date(y,12,28).isocalendar().week else None

def week_end(key):
    return date.fromisocalendar(*key,7)

def latest_article(index,kind):
    soup=BeautifulSoup(get(index).text,"html.parser")
    candidates=[]
    for a in soup.select("a[href]"):
        url=urljoin(index,a["href"])
        path=urlparse(url).path
        if urlparse(url).hostname not in ALLOWED or not path.endswith(".html"):continue
        if kind=="wastewater" and "/heti-szennyvizvizsgalati-eredmenyek/" not in path:continue
        if kind=="respiratory" and "/integralt-felugyeleti-rendszer-eredmenyei/" not in path:continue
        key=report_key(a.get_text(" ",strip=True)) or report_key(path)
        if key and week_end(key)<=date.today():candidates.append((key,url))
    if not candidates:raise ValueError("No current official "+kind+" article")
    key,url=max(candidates)
    article=BeautifulSoup(get(url).text,"html.parser")
    titles=[canonical(h.get_text(" ",strip=True)) for h in article.select("h1,h2")]
    if not any(report_key(h)==key for h in titles):raise ValueError("Article date mismatch")
    return key,url,article

def item(code,name,level,label,summary,detail,scope="Országos megfigyelés"):
    return {"key":code,"name":name,"level":level,"label":label,"summary":summary,"detail":detail,"scope":scope}

def make_feed(key,url,items,raw=None,pdf=None):
    if not items:raise ValueError("No verified observations")
    return {"sourceWeek":f"{key[0]}. {key[1]:02d}. hét","periodEnd":week_end(key).isoformat(),
            "url":url,"pdf":pdf,"items":items,"raw":raw}

def weekly_feed():
    key,pdf=latest_pdf()
    if week_end(key)>date.today():raise ValueError("Future weekly report")
    raw=extract_pdf(get(pdf).content,key)
    blank={k:{"level":"unknown","label":"Nincs adat","summary":"Nincs adat"} for k in ("covid","influenza","rsv")}
    data=payload(key,pdf,raw,RESP_INDEX,blank)
    return make_feed(key,LIST,[x for x in data["items"] if x["key"] in ("gastro","hepatitis")],raw,pdf)

def respiratory_feed():
    key,url,soup=latest_article(RESP_INDEX,"respiratory")
    # Validate labels and exact latest week column rather than fixed table/page.
    rows=[]
    for table in soup.select("table"):
        grid=[[canonical(cell.get_text(" ",strip=True)) for cell in tr.find_all(["td","th"])] for tr in table.select("tr")]
        for pos,head in enumerate(grid):
            if not head or "azonosított vírusok" not in head[0].casefold():continue
            columns=[j for j,v in enumerate(head) if re.fullmatch(r"0?"+str(key[1])+r"\.\s*hét",v,re.I)]
            if len(columns)!=1:continue
            col=columns[0]
            vals={r[0].casefold():number(r[col]) for r in grid[pos+1:] if len(r)>col and r[0].casefold() in
                  {"sars-cov-2","rsv","influenzavírus","összes értékelhető minta"}}
            if len(vals)==4 and vals["összes értékelhető minta"]>0 and all(vals[k]<=vals["összes értékelhető minta"] for k in ("sars-cov-2","rsv","influenzavírus")):
                rows.append(vals)
    if len(rows)!=1:raise ValueError("Respiratory sample table absent/ambiguous")
    v=rows[0]; n=v["összes értékelhető minta"]
    items=[item("respiratory","Légúti figyelőszolgálat","unknown","Laboratóriumi minták",
      f"{n} értékelhető minta: SARS-CoV-2 {v['sars-cov-2']}, influenza {v['influenzavírus']}, RSV {v['rsv']}.",
      "A beküldött minták vizsgálati eredményei, nem országos fertőzésszám vagy egyéni kockázat.")]
    return make_feed(key,url,items,v)

def wastewater_items(text):
    # The standalone official article has short virus headings. Match only
    # positive, explicit national trend statements; never infer low from absence.
    specs=[("covid","COVID-19 / SARS-CoV-2",r"SARS-CoV-2"),("influenza","Influenza A",r"Influenza A"),
           ("influenzaB","Influenza B",r"Influenza B"),("rsv","RSV",r"(?:Az )?RSV")]
    out=[]
    for code,name,virus in specs:
        pattern=virus+r"(?:\s+szennyvízben mért)?\s+(?:örökítőanyag(?:ának)?\s+)?koncentrációja\s+országos\s+(?:szinten|átlagban)\s+(?:enyhén\s+)?(emelkedik|stagnál|csökken)"
        m=re.search(pattern,text,re.I)
        if not m:
            # SARS sentence uses 'szennyvizek SARS-CoV-2 koncentrációja'.
            continue
        trend=m.group(1).lower()
        level="watch" if trend=="emelkedik" else "unknown"
        label={"emelkedik":"Emelkedő szennyvízjelzés","stagnál":"Stagnáló szennyvízjelzés","csökken":"Csökkenő szennyvízjelzés"}[trend]
        # Budapest-specific observations only if explicitly in this virus's
        # report paragraph, with no geographic inference.
        rest=text[m.end():m.end()+550]
        rest=re.split(r"\d+\.\s*ábra|A szennyvíz eredmények alapján",rest,maxsplit=1,flags=re.I)[0]
        bp=""
        if code=="covid" and re.search(r"Emelkedés Budapest Északi és Központi",rest,re.I):
            bp=" Budapest északi és központi mintaterületén is növekedést jeleztek."
        if code=="influenza" and re.search(r"Budapest Észak-Pesti Szennyvíztisztító.{0,140}kimutatási határ felett",rest,re.I):
            bp=" Az észak-pesti mintában kimutatási határ feletti eredményt közöltek."
        out.append(item(code,name,level,label,f"Az országos szennyvízkoncentráció {trend}."+bp,
          "Szennyvíz-monitoring, nem fertőzésszám vagy személyes kockázat. A stagnálás/csökkenés nem jelenti azt, hogy nincs fertőzés.",
          "Országos · Budapest ahol közölt"))
    if not out:raise ValueError("No explicit wastewater trend found")
    # Missing virus is not a low signal. Keep explicit unknown rows.
    for code,name,_ in specs:
        if not any(x["key"]==code for x in out):
            out.append(item(code,name,"unknown","Nem besorolható","Az adott heti forrásból nem sikerült megbízható trendet kiolvasni.","Nem helyettesítjük becsléssel."))
    return out

def wastewater_feed():
    key,url,soup=latest_article(WASTE_INDEX,"wastewater")
    text=canonical(soup.get_text(" ",strip=True))
    return make_feed(key,url,wastewater_items(text))

def legacy_feeds(old):
    if isinstance(old.get("feeds"),dict):return old["feeds"]
    if not old.get("periodEnd"):return {}
    common={"sourceWeek":old["sourceWeek"],"periodEnd":old["periodEnd"],"raw":None,"pdf":None}
    src=old.get("sources",{})
    out={}
    for key,codes,url in [("weekly",("gastro","hepatitis"),src.get("weekly",LIST)),("wastewater",("influenza","covid","rsv"),src.get("respiratory",WASTE_INDEX))]:
        items=[x for x in old.get("items",[]) if x.get("key") in codes]
        if items:out[key]={**common,"url":url,"items":items}
    if "weekly" in out:out["weekly"].update(raw=old.get("raw"),pdf=src.get("weeklyPdf"))
    return out

def combine(feeds,errors,today):
    newest=max(f["periodEnd"] for f in feeds.values())
    key=date.fromisoformat(newest).isocalendar()[:2]
    items=[]; status={}
    for name in ("weekly","respiratory","wastewater"):
        f=feeds.get(name)
        if not f:
            status[name]={"available":False,"state":"unavailable"}
            continue
        age=(today-date.fromisoformat(f["periodEnd"])).days
        stale=age<0 or age>21
        status[name]={"available":True,"state":"stale" if stale else "retained" if name in errors else "verified",
                      "sourceWeek":f["sourceWeek"],"periodEnd":f["periodEnd"],"url":f["url"]}
        for x in f["items"]:
            items.append({**x,"feed":name,"sourceWeek":f["sourceWeek"],"periodEnd":f["periodEnd"],"stale":stale})
    active=[x for x in items if not x["stale"] and x["level"] in ("watch","elevated","high")]
    partial=any(v["state"]!="verified" for v in status.values())
    return {"schema":"healthhub.infection-watch/1","edition":f"{key[0]}-W{key[1]:02d}-independent",
            "sourceWeek":f"{key[0]}. {key[1]:02d}. hét","periodStart":(date.fromisoformat(newest)-timedelta(days=6)).isoformat(),"periodEnd":newest,
            "geography":"Budapest · országos kitekintés","overall":{"level":"watch" if active else "unknown",
            "label":"FIGYELMET ÉRDEMEL" if active else "NINCS KIEMELT FRISS JELZÉS",
            "description":f"{len(active)} aktuális jelzés. "+("Részleges forráslefedettség. " if partial else "")+"Nem egyéni fertőzési kockázat."},
            "items":items,"feeds":feeds,"sourceStatus":status,
            "sources":{"weekly":LIST,"weeklyPdf":feeds.get("weekly",{}).get("pdf"),"respiratory":feeds.get("respiratory",{}).get("url",RESP_INDEX),"wastewater":feeds.get("wastewater",{}).get("url",WASTE_INDEX)},
            "raw":feeds.get("weekly",{}).get("raw"),"respiratoryWeek":feeds.get("respiratory",{}).get("sourceWeek"),
            "methodology":"A források külön frissülnek. A jelzések nem hatósági riasztási fokozatok. A Hepatitis A heti eseteit az ötéves mediánhoz hasonlítjuk. A hiányzó adat nem alacsony kockázat."}

def main():
    old=json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {}
    feeds=legacy_feeds(old); errors=set(); successes=0
    for name,loader in (("weekly",weekly_feed),("respiratory",respiratory_feed),("wastewater",wastewater_feed)):
        try:
            f=loader()
            if name in feeds and f["periodEnd"]<feeds[name]["periodEnd"]:raise ValueError("Older official report")
            feeds[name]=f;successes+=1
            print(name,"verified",f["sourceWeek"])
        except Exception as e:
            errors.add(name);print(name,"unavailable, retaining own last validated data:",e,file=sys.stderr)
    if not successes:raise RuntimeError("All NNGYK sources failed; retaining snapshot")
    data=combine(feeds,errors,date.today())
    if data=={k:v for k,v in old.items() if k!="reviewedOn"}:
        print("No changes");return 0
    data["reviewedOn"]=datetime.now(timezone.utc).date().isoformat()
    hist=json.loads(HISTORY.read_text(encoding="utf-8")) if HISTORY.exists() else {"schema":"healthhub.infection-history/1","weeks":[]}
    weekly=feeds.get("weekly")
    if weekly and weekly.get("raw"):
        weeks=[x for x in hist.get("weeks",[]) if x.get("sourceWeek")!=weekly["sourceWeek"]]
        weeks.append({"sourceWeek":weekly["sourceWeek"],"periodEnd":weekly["periodEnd"],"raw":weekly["raw"],
          "signals":{x["key"]:x["level"] for x in data["items"] if x["sourceWeek"]==weekly["sourceWeek"]}})
        hist["weeks"]=sorted(weeks,key=lambda x:x["periodEnd"])[-12:]
    OUTPUT.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    HISTORY.write_text(json.dumps(hist,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("Published independent NNGYK feeds",data["sourceWeek"]);return 0

if __name__=="__main__":
    try:sys.exit(main())
    except Exception as e:
        print("NNGYK UPDATE BLOCKED (last validated data retained):",e,file=sys.stderr)
        sys.exit(1)
