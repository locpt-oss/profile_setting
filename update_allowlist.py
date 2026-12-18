#!/usr/bin/env python3
"""
Theo doi cac URL redirect trong tracker_sources.txt,
lay domain dich (kem domain trung gian) va them vao nextdns_allowlist.txt.

Chi dung thu vien chuan (stdlib) — chay duoc tren GitHub Actions khong can pip install.

Cach chay:
    python update_allowlist.py            # cap nhat file
    python update_allowlist.py --dry-run  # chi in ra domain moi, khong ghi file

Chi them domain moi — khong bao gio xoa domain da co trong file.
"""

import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

SOURCES_FILE = "tracker_sources.txt"
LIST_FILE = "nextdns_allowlist.txt"

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/125.0 Safari/537.36"
)
TIMEOUT = 25
RETRIES = 3  # so lan thu lai moi scheme (site doi khi chan ket noi dot xuât)
RETRY_WAIT = 3
MAX_BODY = 200_000  # chi doc ~200KB dau de tim redirect trong body

# Pattern tim redirect nam trong HTML (meta refresh, JS redirect)
META_REFRESH_RE = re.compile(
    r"""<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]+url\s*=\s*["']?([^"'>\s;]+)""",
    re.IGNORECASE,
)
JS_REDIRECT_RES = [
    re.compile(r"""window\.location(?:\.href)?\s*=\s*["'](https?://[^"']+)["']""", re.IGNORECASE),
    re.compile(r"""window\.location\.replace\(\s*["'](https?://[^"']+)["']""", re.IGNORECASE),
    re.compile(r"""document\.location(?:\.href)?\s*=\s*["'](https?://[^"']+)["']""", re.IGNORECASE),
]


class RedirectCollector(urllib.request.HTTPRedirectHandler):
    """Opener nay ghi lai toan bo chuoi redirect de lay domain trung gian."""

    def __init__(self):
        self.chain: list[str] = []

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        self.chain.append(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def load_sources(path: str) -> list[str]:
    sources = []
    try:
        with open(path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                sources.append(line)
    except FileNotFoundError:
        print(f"Khong tim thay {path}")
    return sources


def load_existing_domains(path: str) -> set[str]:
    domains = set()
    try:
        with open(path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip().lower()
                if line and not line.startswith(("#", "!", "||")):
                    domains.add(line)
    except FileNotFoundError:
        pass
    return domains


def domain_of(url: str) -> str | None:
    try:
        host = urllib.parse.urlparse(url).hostname
    except ValueError:
        return None
    if not host:
        return None
    host = host.lower().strip(".")
    # Bỏ port neu co
    if ":" in host:
        host = host.split(":")[0]
    return host or None


def fetch(url: str):
    """Try https truoc, neu loi TLS thi fallback http (site doi khi chan TLS tu VN)."""
    schemes = ["https"]
    if url.startswith("https://"):
        schemes.append("http")
    last_err = None
    for scheme in schemes:
        candidate = scheme + "://" + url.split("://", 1)[1] if "://" in url else url
        for attempt in range(1, RETRIES + 1):
            collector = RedirectCollector()
            opener = urllib.request.build_opener(collector)
            req = urllib.request.Request(candidate, headers={"User-Agent": USER_AGENT})
            try:
                resp = opener.open(req, timeout=TIMEOUT)
                body = resp.read(MAX_BODY).decode("utf-8", errors="replace")
                return candidate, resp.geturl(), body, collector.chain
            except Exception as e:  # TLS loi, timeout, 4xx/5xx...
                last_err = e
                print(f"    [!] {candidate} lan {attempt}/{RETRIES} loi: {e}")
                if attempt < RETRIES:
                    time.sleep(RETRY_WAIT)
    raise last_err or RuntimeError(f"Khong fetch duoc {url}")


def find_body_redirect(final_url: str, body: str) -> str | None:
    """Neu khong co redirect HTTP, tim redirect trong meta refresh / JS cua body."""
    candidates = []
    m = META_REFRESH_RE.search(body)
    if m:
        candidates.append(m.group(1))
    for pattern in JS_REDIRECT_RES:
        candidates.extend(pattern.findall(body))
    final_domain = domain_of(final_url)
    for c in candidates:
        c = c.strip()
        if c.startswith("//"):
            c = "https:" + c
        d = domain_of(c)
        if d and d != final_domain:
            return d
    return None


def resolve_source(url: str) -> list[str]:
    """Tra ve danh sách domain can them tu 1 URL theo doi."""
    original, final_url, body, chain = fetch(url)
    domains: list[str] = []
    source_domain = domain_of(original)
    if source_domain:
        domains.append(source_domain)  # add ca domain nguon de phong khi redirect doi
    for u in chain + [final_url]:
        d = domain_of(u)
        if d and d not in domains:
            domains.append(d)
    # Neu khong co redirect HTTP, thu tim redirect trong body
    if len(domains) <= 1:
        d = find_body_redirect(final_url, body)
        if d:
            domains.append(d)
    print(f"    {original} -> {' -> '.join(domains)}")
    return domains


def main():
    dry_run = "--dry-run" in sys.argv
    sources = load_sources(SOURCES_FILE)
    if not sources:
        print("Khong co URL nguon nao trong", SOURCES_FILE)
        return 0

    existing = load_existing_domains(LIST_FILE)
    found: list[str] = []
    for url in sources:
        print(f"[>] {url}")
        try:
            for d in resolve_source(url):
                if d not in existing and d not in found:
                    found.append(d)
        except Exception as e:
            print(f"    [x] Bo qua {url}: {e}")

    new_domains = sorted(set(found) - existing)
    if not new_domains:
        print("Khong co domain moi.")
        return 0

    print(f"Domain moi: {', '.join(new_domains)}")
    if dry_run:
        print("(dry-run: khong ghi file)")
        return 0

    with open(LIST_FILE, "a", encoding="utf-8") as f:
        for d in new_domains:
            f.write(d + "\n")
    print(f"[+] Da them {len(new_domains)} domain vao {LIST_FILE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())