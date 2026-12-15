#!/usr/bin/env python3
"""Merge the verified infection feed into today's public snapshot, without AI or weather calls."""
import json
from generate_daily_health import OUTPUT, NOW, infection, alerts

def sync():
    if not OUTPUT.exists():
        return False
    data=json.loads(OUTPUT.read_text(encoding="utf-8"))
    today=NOW.date().isoformat()
    if data.get("schema")!="healthhub.daily-health-public/1" or data.get("date")!=today:
        print("No current daily snapshot; normal daily generator will use latest infection data.")
        return False
    fresh=infection(today)
    prior=data.get("infection",{})
    if not fresh.get("available") or fresh.get("periodEnd","")<prior.get("periodEnd",""):
        return False
    if fresh==prior:
        print("Daily infection data already current.")
        return False
    data["infection"]=fresh
    old_alerts=[x for x in data.get("alerts",[]) if x.get("key")!="infection"]
    data["alerts"]=old_alerts+[x for x in alerts({}, {}, fresh) if x.get("key")=="infection"]
    # Preserve the weather/air snapshot generation time and all unrelated fields.
    OUTPUT.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("Daily Health infection merged:",fresh["sourceWeek"])
    return True

if __name__=="__main__":
    sync()
