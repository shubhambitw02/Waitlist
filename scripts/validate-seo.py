#!/usr/bin/env python3
"""Check sitemap routes, search metadata, and JSON-LD in the static HTML."""

import json
import sys
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree


ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://barrtar.com"
SITEMAP_NS = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}


class PageHead(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}
        self.canonicals = []
        self.title = ""
        self.script = None
        self.in_title = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta" and "name" in attrs:
            self.meta[attrs["name"]] = attrs.get("content", "")
        elif tag == "link" and attrs.get("rel") == "canonical":
            self.canonicals.append(attrs.get("href"))
        elif tag == "title":
            self.in_title = True
        elif tag == "script" and attrs.get("type") == "application/ld+json":
            self.script = []

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self.script is not None:
            self.script.append(data)

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        elif tag == "script" and self.script is not None:
            json.loads("".join(self.script))
            self.script = None


def main():
    sitemap = ElementTree.parse(ROOT / "sitemap.xml")
    entries = sitemap.findall("s:url", SITEMAP_NS)
    if not entries:
        raise ValueError("Sitemap has no routes.")

    seen_urls, seen_titles, seen_descriptions = set(), set(), set()
    for entry in entries:
        url = entry.findtext("s:loc", default="", namespaces=SITEMAP_NS)
        route = urlsplit(url).path
        if not url.startswith(f"{ORIGIN}/") or not route.endswith("/") or url != ORIGIN + route:
            raise ValueError(f"Invalid sitemap URL: {url}")
        if url in seen_urls:
            raise ValueError(f"Duplicate sitemap URL: {url}")
        seen_urls.add(url)
        date.fromisoformat(entry.findtext("s:lastmod", default="", namespaces=SITEMAP_NS))

        page = PageHead()
        page.feed((ROOT / route.lstrip("/") / "index.html").read_text(encoding="utf-8"))
        if page.canonicals != [url]:
            raise ValueError(f"{route} canonical must match its sitemap URL.")

        for name, value, seen in [
            ("title", page.title.strip(), seen_titles),
            ("description", page.meta.get("description", "").strip(), seen_descriptions),
        ]:
            if not value or value in seen:
                raise ValueError(f"{route} needs a unique {name}.")
            seen.add(value)

        for name in ["robots", "googlebot"]:
            if name == "googlebot" and name not in page.meta:
                continue
            directives = {value.strip() for value in page.meta.get(name, "").lower().split(",")}
            required = {"index", "follow", "max-image-preview:none"}
            if not required <= directives or directives & {"noindex", "nofollow", "none"}:
                raise ValueError(f"{route} has an unexpected {name} policy.")

    print(f"SEO checks passed for {len(entries)} sitemap routes.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, ElementTree.ParseError) as error:
        sys.exit(str(error))
