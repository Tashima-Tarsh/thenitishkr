from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import httpx
import trafilatura
import yake
from bs4 import BeautifulSoup
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer
import re
import xml.etree.ElementTree as ET
from urllib.parse import urlparse
from url_policy import validate_extract_url

app = FastAPI(title="THENITISHKR Growth, SEO & Viral Intelligence Engine", version="1.1.0")
vader = SentimentIntensityAnalyzer()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://thenitishkr.in", "https://www.thenitishkr.in"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class TextPayload(BaseModel):
    text: str
    lang: str = "en"
    max_keywords: int = 12


class UrlPayload(BaseModel):
    url: str


class ViralScorePayload(BaseModel):
    title: str = ""
    excerpt: str = ""
    quick_answer: str = ""
    has_image: bool = False


@app.get("/")
@app.get("/api/health")
def health():
    return {
        "ok": True,
        "service": "thenitishkr-seo-engine",
        "engines": ["yake", "vaderSentiment", "trafilatura", "beautifulsoup4", "google-trends-rss", "google-news-rss"],
    }


@app.post("/api/keywords")
def extract_keywords(payload: TextPayload):
    text = (payload.text or "").strip()
    if not text:
        return {"ok": True, "keywords": [], "hashtags": []}

    lang_code = "hi" if payload.lang.startswith("hi") else "en"
    kw_extractor = yake.KeywordExtractor(
        lan=lang_code,
        n=3,
        dedupLim=0.7,
        top=max(5, min(payload.max_keywords, 25)),
    )
    raw = kw_extractor.extract_keywords(text)
    keywords = [{"phrase": phrase, "score": round(float(score), 4)} for phrase, score in raw]

    hashtags = []
    seen = set()
    for item in keywords:
        tag = "#" + re.sub(r"[^\w]", "", item["phrase"].title())
        if len(tag) >= 4 and tag.lower() not in seen:
            seen.add(tag.lower())
            hashtags.append(tag)
        if len(hashtags) >= 8:
            break

    words = re.findall(r"\b\w+\b", text)
    sentences = [s.strip() for s in re.split(r"[.!?।]+", text) if s.strip()]
    avg_sentence_len = round(len(words) / max(1, len(sentences)), 1)

    return {
        "ok": True,
        "wordCount": len(words),
        "sentenceCount": len(sentences),
        "avgSentenceLength": avg_sentence_len,
        "keywords": keywords,
        "hashtags": hashtags,
    }


@app.post("/api/viral-score")
def viral_score(payload: ViralScorePayload):
    combined = f"{payload.title}. {payload.excerpt} {payload.quick_answer}".strip()
    scores = vader.polarity_scores(combined)
    compound = scores["compound"]
    intensity = abs(compound)

    signals = []
    x_score = 40

    if 40 <= len(payload.title.strip()) <= 110:
        x_score += 15
        signals.append("Hook length fits X feed preview (40-110 chars)")
    else:
        signals.append("Adjust hook to 40-110 chars for optimal X feed truncation")

    if intensity >= 0.25:
        x_score += 15
        signals.append(f"Strong VADER sentiment signal (compound={compound})")
    else:
        signals.append("Neutral tone — add a sharper stakes/contrast hook for higher engagement")

    if re.search(r"\b\d+(?:[.,]\d+)?%?\b", combined):
        x_score += 10
        signals.append("Contains concrete numbers/data (boosts shares & bookmarks)")

    if payload.has_image:
        x_score += 10
        signals.append("Visual/media attached (boosts X & Instagram dwell time)")
    else:
        signals.append("Add a cover image/graphic for higher X & Instagram reach")

    if "?" in payload.title or "?" in payload.excerpt:
        x_score += 10
        signals.append("Includes question/reply trigger (X algorithm weights replies heavily)")

    x_score = min(100, x_score)
    sentiment_label = "positive" if compound >= 0.05 else ("negative" if compound <= -0.05 else "neutral")

    return {
        "ok": True,
        "viralScore": x_score,
        "sentiment": {"label": sentiment_label, **scores},
        "signals": signals,
        "xTip": "Keep the main post link-free and place the article URL in the reply tweet to avoid X external-link reach throttling.",
    }


@app.post("/api/extract")
async def extract_url(payload: UrlPayload):
    try:
        url = validate_extract_url((payload.url or "").strip())
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    parsed = urlparse(url)

    # Never follow redirects: even first-party pages may link to untrusted destinations.
    async with httpx.AsyncClient(timeout=10.0, follow_redirects=False, trust_env=False) as client:
        async with client.stream("GET", url, headers={"User-Agent": "Mozilla/5.0 (compatible; THENITISHKR-SEO/1.0)"}) as res:
            if res.status_code != 200:
                raise HTTPException(status_code=502, detail=f"Upstream HTTP {res.status_code}")
            content = bytearray()
            async for chunk in res.aiter_bytes():
                if len(content) + len(chunk) > 2 * 1024 * 1024:
                    raise HTTPException(status_code=413, detail="Page exceeds audit size limit")
                content.extend(chunk)
            html = content.decode(res.encoding or "utf-8", errors="replace")

    extracted_text = trafilatura.extract(html, include_comments=False, include_tables=True) or ""
    soup = BeautifulSoup(html, "html.parser")

    title = soup.title.string.strip() if soup.title and soup.title.string else ""
    meta_desc_tag = soup.find("meta", attrs={"name": re.compile("^description$", re.I)})
    meta_desc = (meta_desc_tag.get("content") or "").strip() if meta_desc_tag else ""
    canonical_tag = soup.find("link", attrs={"rel": lambda r: r and "canonical" in r})
    canonical = (canonical_tag.get("href") or "").strip() if canonical_tag else ""

    h1s = [h.get_text(" ", strip=True) for h in soup.find_all("h1")][:5]
    h2s = [h.get_text(" ", strip=True) for h in soup.find_all("h2")][:12]
    has_json_ld = bool(soup.find("script", attrs={"type": "application/ld+json"}))

    outbound = []
    seen_hosts = set()
    for a in soup.find_all("a", href=True):
        href = a["href"]
        if href.startswith(("http://", "https://")):
            host = urlparse(href).netloc
            if host and host != parsed.netloc and host not in seen_hosts:
                seen_hosts.add(host)
                outbound.append(host)

    kw_extractor = yake.KeywordExtractor(lan="en", n=2, dedupLim=0.7, top=8)
    keywords = [p for p, _ in kw_extractor.extract_keywords(extracted_text or title)]

    return {
        "ok": True,
        "url": str(res.url),
        "title": title,
        "metaDesc": meta_desc,
        "canonical": canonical,
        "hasJsonLd": has_json_ld,
        "wordCount": len(extracted_text.split()),
        "h1s": h1s,
        "h2s": h2s,
        "outboundDomains": outbound[:15],
        "topKeywords": keywords,
        "excerpt": extracted_text[:600],
    }


@app.get("/api/trends")
async def get_trends(geo: str = "IN", q: str = ""):
    feeds = [
        ("Google Trends", f"https://trends.google.com/trending/rss?geo={geo}"),
        ("Google News", f"https://news.google.com/rss?hl=en-{geo}&gl={geo}&ceid={geo}:en"),
    ]
    if q.strip():
        feeds.append(("Google News Search", f"https://news.google.com/rss/search?q={httpx.QueryParams({'q': q})['q']}&hl=en-{geo}&gl={geo}&ceid={geo}:en"))

    items = []
    async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
        for source, feed_url in feeds:
            try:
                res = await client.get(feed_url, headers={"User-Agent": "THENITISHKR-Trends/1.0"})
                if res.status_code != 200:
                    continue
                root = ET.fromstring(res.text)
                for item in root.findall(".//item")[:8]:
                    title = (item.findtext("title") or "").strip()
                    link = (item.findtext("link") or "").strip()
                    if title:
                        items.append({"source": source, "title": title, "link": link})
            except Exception:
                continue

    combined = " ".join(i["title"] for i in items)
    kw_extractor = yake.KeywordExtractor(lan="en", n=2, dedupLim=0.7, top=10)
    keywords = [p for p, _ in kw_extractor.extract_keywords(combined)] if combined else []
    hashtags = ["#" + re.sub(r"[^\w]", "", k.title()) for k in keywords[:8] if len(re.sub(r"[^\w]", "", k)) >= 3]

    return {"ok": True, "items": items[:18], "keywords": keywords, "hashtags": hashtags}
