import json, re, sys, os, urllib.request, concurrent.futures as cf
sys.stdout.reconfigure(encoding="utf-8")

REF = sys.argv[1]      # folder with list1.json / list2.json
OUT = sys.argv[2]      # project root

lists = [("list1.json", "Saudi Arabia"), ("list2.json", "Saudi Class B")]
people = {}
order = []

def strip_html(s):
    if not s:
        return ""
    return re.sub(r"<[^>]+>", "", s).strip()

def r4(x):
    return round(x, 4) if isinstance(x, (int, float)) else None

for fname, label in lists:
    d = json.load(open(os.path.join(REF, fname), encoding="utf-8"))
    for i in d["influencers"]:
        u = i["username"]
        if u in people:
            if label not in people[u]["lists"]:
                people[u]["lists"].append(label)
            continue
        try:
            rep = json.loads(i["report"]) if i.get("report") else {}
        except Exception:
            rep = {}
        up = rep.get("user_profile", {}) or {}
        aud = ((rep.get("audience_followers") or {}).get("data")) or {}
        geo = up.get("geo") or {}
        genders = {g["code"]: g["weight"] for g in (aud.get("audience_genders") or [])}
        ages = [{"k": a["code"], "v": r4(a["weight"])} for a in (aud.get("audience_ages") or [])]
        langs = [{"k": l.get("name"), "v": r4(l["weight"])} for l in (aud.get("audience_languages") or [])[:4]]
        hist = [{"m": h["month"], "f": h["followers"]} for h in (up.get("stat_history") or []) if h.get("followers")]
        emv = (up.get("emv") or {}).get("total")
        # Audience countries: followers first, then likers/commenters as a fallback.
        countries = []
        for key in ("audience_followers", "audience_likers", "audience_commenters"):
            g = (((rep.get(key) or {}).get("data")) or {}).get("audience_geo") or {}
            if g.get("countries"):
                countries = [{"k": c.get("name"), "c": c.get("code"), "v": r4(c.get("weight"))} for c in g["countries"][:6]]
                break
        sa_share = next((c["v"] for c in countries if c["c"] == "SA"), 0 if countries else None)
        lang = up.get("language") or {}
        rec = {
            "username": u,
            "name": (i.get("fullname") or up.get("fullname") or "").strip(),
            "url": i.get("url") or f"https://www.instagram.com/{u}",
            "platform": i.get("network", "instagram"),
            "verified": bool(i.get("is_verified") or up.get("is_verified")),
            "followers": i.get("followers") or up.get("followers") or 0,
            "er": r4(up.get("engagement_rate") if up.get("engagement_rate") is not None else i.get("engagement_rate")),
            "avgLikes": up.get("avg_likes") or i.get("avg_likes"),
            "avgComments": up.get("avg_comments"),
            "avgReels": up.get("avg_reels_plays"),
            "posts": up.get("posts_count"),
            "gender": (up.get("gender") or "").lower() or None,
            "ageGroup": up.get("age_group"),
            "language": lang.get("name"),
            "country": (geo.get("country") or {}).get("name"),
            "countryCode": (geo.get("country") or {}).get("code"),
            "city": (geo.get("city") or {}).get("name"),
            "interests": [x["name"] for x in (up.get("interests") or [])][:6],
            "bio": (up.get("description") or "").strip(),
            "summary": strip_html(up.get("ai_summary")),
            "isBusiness": bool(up.get("is_business")),
            "score": (i.get("imaiScore") or {}).get("score_status"),
            "history": hist[-12:],
            "reach": {
                "post": up.get("instagram_post_reach"),
                "reels": up.get("instagram_reels_reach"),
                "story": up.get("instagram_story_reach"),
            },
            "emv": round(emv) if emv else None,
            "audience": {
                "female": r4(genders.get("FEMALE")),
                "male": r4(genders.get("MALE")),
                "ages": ages,
                "languages": langs,
                "credibility": r4(aud.get("audience_credibility")),
                "countries": countries,
            },
            "saShare": sa_share,
            "lists": [label],
            "_pic": i.get("picture") or up.get("picture"),
        }
        people[u] = rec
        order.append(u)

recs = [people[u] for u in order]
recs.sort(key=lambda r: -r["followers"])

# download avatars
av_dir = os.path.join(OUT, "assets", "avatars")
os.makedirs(av_dir, exist_ok=True)

def fetch(r):
    safe = re.sub(r"[^A-Za-z0-9._-]", "_", r["username"])
    path = os.path.join(av_dir, safe + ".jpg")
    if os.path.exists(path) and os.path.getsize(path) > 500:
        return r["username"], f"assets/avatars/{safe}.jpg"
    if not r["_pic"]:
        return r["username"], None
    try:
        req = urllib.request.Request(r["_pic"], headers={"User-Agent": "Mozilla/5.0"})
        data = urllib.request.urlopen(req, timeout=20).read()
        if len(data) < 500:
            return r["username"], None
        open(path, "wb").write(data)
        return r["username"], f"assets/avatars/{safe}.jpg"
    except Exception:
        return r["username"], None

with cf.ThreadPoolExecutor(12) as ex:
    pics = dict(ex.map(fetch, recs))

for idx, r in enumerate(recs):
    r["id"] = idx + 1
    r["avatar"] = pics.get(r["username"])
    del r["_pic"]

os.makedirs(os.path.join(OUT, "js"), exist_ok=True)
with open(os.path.join(OUT, "js", "data.js"), "w", encoding="utf-8") as f:
    f.write("// Sample influencer data extracted from the two shared Four Squares lists.\n")
    f.write("// Replace with a real API/database in production.\n")
    f.write("window.INFLUENCERS = ")
    json.dump(recs, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")

from collections import Counter
print("total", len(recs), "avatars", sum(1 for r in recs if r["avatar"]))
print("countries", Counter(r["country"] for r in recs).most_common(10))
print("gender", Counter(r["gender"] for r in recs))
print("verified", sum(r["verified"] for r in recs))
print("interests", Counter(x for r in recs for x in r["interests"]).most_common(25))
print("first-interest", Counter((r["interests"] or ["-"])[0] for r in recs).most_common(15))
print("lists", Counter(tuple(r["lists"]) for r in recs))
print("er range", min(r["er"] or 0 for r in recs), max(r["er"] or 0 for r in recs))
print("followers range", recs[-1]["followers"], recs[0]["followers"])
print("size", os.path.getsize(os.path.join(OUT, "js", "data.js")))
print("cities", Counter(r["city"] for r in recs).most_common(8))
print("no summary", sum(1 for r in recs if not r["summary"]))
sa = sorted((r["saShare"] or 0) for r in recs)
print("saudi share: none", sum(1 for r in recs if r["saShare"] is None), ">=10%", sum(1 for x in sa if x >= .1), ">=25%", sum(1 for x in sa if x >= .25), ">=50%", sum(1 for x in sa if x >= .5), "max", sa[-1])
