"""Validate RSS XML or sanitize its article HTML; standard library only."""
import html
import json
import re
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from urllib.parse import urlsplit

ALLOWED = set("p div span h1 h2 h3 h4 h5 h6 b strong i em u s del ins sub sup blockquote pre code ul ol li dl dt dd hr br a figure figcaption picture img source table caption thead tbody tfoot tr th td details summary video audio".split())
VOID = {"br", "hr", "img", "source"}
DROP = {"script", "style", "iframe", "form", "button", "svg", "math", "object", "embed", "template", "noscript", "input", "select", "textarea"}
SKIP_CLASS = re.compile(r"(?:subscription-widget|image-link-expand|subscribe-widget|subscription-prompt|paywall|captioned-button-wrap)",re.I)

def url(value, media=False):
    try:
        if re.search(r"[\x00-\x20\x7f]", value): return None
        u = urlsplit(value)
        if u.scheme.lower() == "https" and u.netloc and not u.username and not u.password:return value
        if not media and u.scheme.lower() == "http" and u.netloc and not u.username and not u.password:return value
        if not media and (value.startswith("#") or (value.startswith("/") and not value.startswith("//"))):return value
    except ValueError: pass
    return None

class Clean(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.output=[];self.stack=[];self.suppressed=0
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        # Don't carry subscription / zoom UI, forms, active objects, or tracking pixels.
        skip=tag in DROP or bool(SKIP_CLASS.search(a.get("class") or ""))
        if tag=="img" and (a.get("width")=="1" or a.get("height")=="1"):skip=True
        if tag=="a" and re.search(r"^https://[^/]*substack\.com/(?:subscribe|sign-in)(?:[/?#]|$)",a.get("href") or "",re.I):skip=True
        hidden=self.suppressed>0 or skip
        name="h2" if tag=="h1" else tag
        emit=not hidden and tag in ALLOWED
        if tag not in VOID and tag not in {"area","base","col","embed","input","link","meta","param","track","wbr"}:
            self.stack.append((tag,name,emit,skip if not self.suppressed else False))
            if skip and not self.suppressed:self.suppressed+=1
        if not emit:return
        safe=[]
        for key,value in attrs:
            if value is None:continue
            if key in {"href","src","poster"}:
                if (tag=="a" and key=="href") or (tag in {"img","video","audio","source"} and key in {"src","poster"}):
                    value=url(value, key!="href")
                else:continue
                if value is None:continue
            elif key in {"alt","title","aria-label"}:pass
            elif key in {"width","height","colspan","rowspan","start"} and re.fullmatch(r"[0-9]{1,5}",value):pass
            elif key=="style" and re.fullmatch(r"\s*text-align\s*:\s*(?:left|right|center|justify)\s*;?\s*",value,re.I):pass
            elif key=="class" and value in {"captioned-image-container","image-caption","pullquote","image2-inset","sizing-normal"}:pass
            elif key in {"loading","fetchpriority","decoding"} and tag=="img" and value in {"lazy","eager","high","low","auto","async","sync"}:pass
            else:continue
            safe.append(f' {key}="{html.escape(value,quote=True)}"')
        if tag in {"video","audio"}:safe.append(" controls")
        if tag=="a":safe.append(' rel="noopener noreferrer"')
        self.output.append("<"+name+"".join(safe)+">")
    def handle_startendtag(self,tag,attrs):
        self.handle_starttag(tag,attrs)
        if tag not in VOID:self.handle_endtag(tag)
    def handle_endtag(self,tag):
        for i in range(len(self.stack)-1,-1,-1):
            if self.stack[i][0]==tag:
                while len(self.stack)>i:
                    _,name,emit,skip=self.stack.pop()
                    if emit:self.output.append("</"+name+">")
                    if skip:self.suppressed-=1
                return
    def handle_data(self,data):
        if not self.suppressed:self.output.append(html.escape(data,quote=False))
    def handle_entityref(self,name):
        if not self.suppressed:self.output.append("&"+name+";")
    def handle_charref(self,name):
        if not self.suppressed:self.output.append("&#"+name+";")
    def clean(self,body):
        self.feed(body);self.close()
        while self.stack:
            _,name,emit,_=self.stack.pop()
            if emit:self.output.append("</"+name+">")
        return "".join(self.output)

if sys.argv[1]=="xml":
    root=ET.fromstring(sys.stdin.read())
    if root.tag!="rss" or len(root.findall("channel"))!=1:raise ValueError("Invalid RSS channel")
    records=root.findall("./channel/item")
    # Validate article fields from the actual XML tree, not merely matching tag text.
    def field(node,name):
        values=node.findall(name)
        if len(values)!=1 or len(values[0]):raise ValueError("Missing, duplicate or nested RSS field: "+name)
        return (values[0].text or "").strip()
    result=[]
    for item in records:
        result.append([field(item,"title"),field(item,"link"),field(item,"pubDate"),field(item,"{http://purl.org/rss/1.0/modules/content/}encoded")])
    print(json.dumps(result))
elif sys.argv[1]=="html":
    print(Clean().clean(sys.stdin.read()),end="")
