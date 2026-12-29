"""Extract visible prose without loading any resources or executing scripts."""
from html.parser import HTMLParser
import sys


class Prose(HTMLParser):
    void = set("area base br col embed hr img input link meta param source track wbr".split())
    skip = set(("head title script style noscript template iframe canvas audio video object "
                "svg math nav header footer aside button select textarea form menu").split())
    block = set(("address article blockquote br dd div dl dt figcaption figure h1 h2 h3 "
                 "h4 h5 h6 hr li main ol p pre section table td th tr ul").split())

    def __init__(self):
        super().__init__()
        self.stack = [("", False, False, False)]
        self.parts = [[], [], []]

    def handle_starttag(self, tag, attrs):
        props = dict(attrs)
        _, hidden, main, para = self.stack[-1]
        style = "".join((props.get("style") or "").split()).lower()
        hidden = (hidden or tag in self.skip or "hidden" in props or
                  props.get("aria-hidden") == "true" or "display:none" in style or
                  "visibility:hidden" in style or "opacity:0" in style)
        if tag in self.block:
            self.handle_data(" ")
        if tag not in self.void:
            if len(self.stack) > 256:
                raise ValueError("Excessive nesting")
            self.stack.append((tag, hidden, main or tag in ("main", "article") or
                               props.get("role") == "main", para or tag == "p"))

    def handle_endtag(self, tag):
        for i in range(len(self.stack)-1, 0, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break
        if tag in self.block:
            self.handle_data(" ")

    def handle_data(self, data):
        _, hidden, main, para = self.stack[-1]
        if not hidden:
            self.parts[0].append(data)
            if main:
                self.parts[1].append(data)
                if para:
                    self.parts[2].append(data)


parser = Prose()
parser.feed(sys.stdin.buffer.read().decode("utf-8", "replace"))
parser.close()
for parts in reversed(parser.parts):
    text = " ".join("".join(parts).split())
    if len(text) > 320:
        break
sys.stdout.buffer.write(text.encode("utf-8"))
