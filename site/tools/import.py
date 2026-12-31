"""Copies the realtor's published articles and photo from the live site.
Usage: python -I site/tools/import.py https://palatinerealestatewatch.com"""
import html, json, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from html.parser import HTMLParser
BASE = sys.argv[1]
get = lambda p: urllib.request.urlopen(urllib.request.Request(BASE + p, headers={"User-Agent": "Mozilla/5.0"}), timeout=30).read()

class Body(HTMLParser):
    """Reads headings, paragraphs and list items inside <div class="content"> as plain text."""
    def __init__(self): super().__init__(); self.depth = 0; self.tag = None; self.text = ""; self.blocks = []
    def handle_starttag(self, tag, attrs):
        if tag == "div": self.depth = self.depth + 1 if self.depth else int(dict(attrs).get("class") == "content")
        elif self.depth and tag in ("h2", "h3", "p", "li"): self.flush(); self.tag = tag
        elif self.depth and tag == "br": self.text += " "
        elif self.depth and tag in ("td", "th"): self.flush(); self.tag = "p"
    def handle_endtag(self, tag):
        if tag == self.tag: self.flush()
        if tag == "div" and self.depth: self.depth -= 1
    def handle_data(self, d):
        if self.tag: self.text += d
    def flush(self):
        t = re.sub(r"[\U0001F300-\U0001FAFF\u2600-\u27BF\ufe0f]", "", re.sub(r"\s+", " ", self.text)); t = re.sub(r"[\s|]+$", "", t).strip()
        if self.tag and t: self.blocks.append([self.tag, t])
        self.tag, self.text = None, ""

index = get("/market-intelligence.html").decode()
cards = re.findall(r'<a href="/articles/([^"]+)"[^>]*>\s*<div class="tag">([^<]+)</div>\s*<h3[^>]*>([\s\S]*?)</h3>', index)
def one(card):
    slug, date, title = card; b = Body(); b.feed(get("/articles/" + slug).decode()); b.flush()
    lead = next((t for k, t in b.blocks if k == "p"), "")
    return {"slug": re.sub(r"[^a-z0-9-]", "", slug).strip("-"), "date": datetime.strptime(date.strip(), "%B %d, %Y").strftime("%Y-%m-%d"), "title": html.unescape(re.sub(r"<[^>]+>|\s+", " ", title)).strip(), "lead": lead[:180].rsplit(" ", 1)[0], "blocks": b.blocks}
with ThreadPoolExecutor(4) as pool: articles = list(pool.map(one, cards))
json.dump(articles, open("site/articles.json", "w"), ensure_ascii=False, indent=0)
for a in articles: print(a["date"], len(a["blocks"]), a["title"][:150])
