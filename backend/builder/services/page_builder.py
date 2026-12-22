"""Designer (GrapesJS) overrides: a site's own version of a page's <main>."""
import re

import nh3

MAX_BYTES = 500_000
MAIN_RE = re.compile(r"(<main\b[^>]*>)(.*)(</main>)", re.S | re.I)
EXTRA_TAGS = {"main", "section", "form", "input", "textarea", "button", "label", "select", "option",
              "iframe", "video", "source", "svg", "path", "picture"}
ATTRS = {"class", "id", "style", "title", "role", "src", "href", "alt", "width", "height", "loading",
         "target", "type", "name", "value", "placeholder", "required", "rows", "for", "action", "method",
         "allowfullscreen", "controls", "viewbox", "viewBox", "fill", "d"}
IFRAME_OK = ("https://www.google.com/maps", "https://www.youtube.com/embed/")


def _attr(tag, name, value):
    if tag == "iframe" and name == "src" and not value.startswith(IFRAME_OK):
        return None
    if name == "action" and not (value.startswith("/") and not value.startswith("//")):
        return None
    return value


def clean_html(html):
    tags = set(nh3.ALLOWED_TAGS) | EXTRA_TAGS
    return nh3.clean(html, tags=tags, attributes={"*": ATTRS}, attribute_filter=_attr,
                     generic_attribute_prefixes={"data-", "aria-"}, link_rel=None,
                     url_schemes={"http", "https", "mailto", "tel"})


def clean_css(css):
    return re.sub(r"<|@import|expression\s*\(|javascript:", "", css, flags=re.I)


def main_of(html):
    found = MAIN_RE.search(html)
    return found.group(2) if found else None


def apply(html, override):
    out = MAIN_RE.sub(lambda m: m.group(1) + override.html + m.group(3), html, count=1)
    return out.replace("</head>", f"<style>{override.css}</style></head>", 1)
