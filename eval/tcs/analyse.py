import io, os, sys, json, zipfile, re, collections
sys.path.insert(0, "/app")
from backend import model, store, campaigns
from backend.normalize import normalize
from backend.schemas import AnalysisRequest
from backend.verdict import analyze, escalation_ids
cap = {}
def record(payload, ids, language="en"):
    cap["p"], cap["ids"] = payload, sorted(ids)
    return "not_run", None
model.assess, model.configured = record, lambda: True
outer = zipfile.ZipFile("/samples/Phish-Samples.zip")
inner = zipfile.ZipFile(io.BytesIO(outer.read("Phish-Samples/Sent-to-TCS.zip")))
inner.setpassword(os.environ["TCS_ZIP_PASSWORD"].encode())  # from the README.txt inside the archive
rows = []
with store.connect() as db:
    for number, name in enumerate(sorted(n for n in inner.namelist() if n.lower().endswith(".eml")), 1):
        raw = inner.read(name)
        text = raw.decode("utf-8", "replace")
        n = normalize("email", text)
        r, _ = analyze(AnalysisRequest(channel="email", text=text, allow_external_model=True), db)
        rows.append({"id": f"t{number:02}", "bytes": len(raw), "rules": r.verdict, "signals": n.signals,
                     "warnings": n.warnings, "language_supported": n.language_supported, "tokens": len(n.tokens),
                     "hosts": [u.host for u in n.urls][:8], "payload": cap["p"], "ids": cap["ids"],
                     "rule_ids": sorted(escalation_ids(n, n.signals, r.evidence))})
    ids = []
    for row, name in zip(rows, sorted(n for n in inner.namelist() if n.lower().endswith(".eml"))):
        n = normalize("email", inner.read(name).decode("utf-8", "replace"))
        ids.append(campaigns.add_report(db, n.indicators, n.tokens, n.signals))
        db.commit()
    found = dict(db.execute("SELECT id, campaign_id FROM reports").fetchall())
    reasons = dict(db.execute("SELECT id, reasons FROM campaigns").fetchall())
for row, (rid, status, _) in zip(rows, ids):
    row["report_status"], row["campaign"] = status, found.get(rid)
json.dump({"rows": rows, "campaign_reasons": reasons}, open("/out/tcs.json", "w"), ensure_ascii=False)
c = lambda key: dict(collections.Counter(r[key] for r in rows))
print("rules", c("rules")); print("language supported", c("language_supported"))
print("signals", collections.Counter(s for r in rows for s in r["signals"]).most_common())
print("warnings", collections.Counter(s for r in rows for s in r["warnings"]).most_common())
print("empty-ish (<5 tokens)", sum(r["tokens"] < 5 for r in rows))
print("reports", c("report_status"), "campaigns", sorted(collections.Counter(r["campaign"] for r in rows if r["campaign"]).values(), reverse=True))
for k, v in reasons.items(): print(" reasons", json.loads(v)[:4])
joined = " ".join(r["payload"]["redacted_text"] for r in rows)
print("leftover email addresses:", len(re.findall(r"[\w.+-]+@[\w-]+\.\w+", joined)), "| 7+ digit runs:", len(re.findall(r"\d{7,}", joined)))
print("missed examples:")
for r in [r for r in rows if r["rules"] != "suspicious"][:4]:
    print(r["id"], r["rules"], r["signals"], "|", re.sub(r"\s+", " ", r["payload"]["redacted_text"])[:260])
