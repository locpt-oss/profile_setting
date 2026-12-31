#!/usr/bin/env python3
"""Watchdog domain đa trang cho anti-ads.user.js.

Với mỗi site trong SITES:
  1. Kiểm tra domain chính còn sống không (HEAD).
  2. Nếu chết -> dò "link phao" để tìm domain hiện hành:
     - method "redirect": follow redirect của link phao tới domain mới.
     - method "scrape":   tải trang phao,提取 domain theo các pattern
                          (site kiểu onflixstatus.com nhúng domain hiện tại
                          trong og:url / href của chính nó).
  3. Domain mới chưa có trong @match của anti-ads.user.js thì tự thêm
     (+wildcard) và bump @version. Không đổi gì thì exit 0.

Dùng thủ công (test):
    python watch_site_domains.py --site onflix --host test-domain.xyz
    python watch_site_domains.py --only chophim,mamphim
"""

import argparse
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

# Console Windows (cp1252) không in được tiếng Việt -> ép UTF-8
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

SCRIPT_PATH = Path("anti-ads.user.js")
UA = "Mozilla/5.0 (compatible; anti-ads-domain-watchdog)"
REDIRECT_CODES = (301, 302, 303, 307, 308)

SITES = [
    {
        "name": "mamphim",
        "primary": "mamphim.space",
        "fallback": "https://mamphim.site",
        "method": "redirect",
    },
    {
        "name": "onflix",
        "primary": "onflix.lat",
        "fallback": "https://onflixstatus.com/",
        "method": "scrape",
        # Thử lần lượt; pattern đầu tiên khớp -> dùng
        "patterns": [
            r'og:url[^>]*content="https?://([^/"\']+)',
            r'property="og:url"[^>]*content="https?://([^/"\']+)',
        ],
        # Domain nào KHÔNG được coi là domain mới của site này
        "exclude": [
            "onflixcdn.com",
            "onflixstatus.com",
            "t.me",
            "google",
            "gstatic",
            "facebook",
        ],
    },
    {
        "name": "cobephim",
        "primary": "cobephim.homes",
        "fallback": "https://cobephim.xyz",
        "method": "redirect",
    },
    {
        "name": "xoilacz",
        "primary": "xoilacz.co",
        # Domain redirect hiện hành (31/12/2026) — nếu nó chết thì dò tiếp từ đây
        "fallback": "https://xoilac-bongdatructiep.com",
        "method": "redirect",
    },
    {
        "name": "xoilac86",
        "primary": "xoilac86.cc",
        # Domain redirect hiện hành (31/12/2026) — nếu nó chết thì dò tiếp từ đây
        "fallback": "https://xoilactv-xembongda.lol",
        "method": "redirect",
    },
]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = urllib.request.build_opener(NoRedirect)


def follow(url: str, max_hops: int = 6) -> str:
    """Follow redirect thủ công, dừng khi tới URL cuối."""
    for _ in range(max_hops):
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with OPENER.open(req, timeout=15):
                return url  # không redirect -> đây là URL cuối
        except urllib.error.HTTPError as e:
            if e.code in REDIRECT_CODES:
                loc = e.headers.get("Location")
                if not loc:
                    return url
                url = urllib.parse.urljoin(url, loc)
            else:
                print(f"  HTTP {e.code} tại {url}")
                return url
        except Exception as e:  # timeout, DNS...
            print(f"  Lỗi tại {url}: {e}")
            return url
    return url


def is_alive(url: str) -> bool:
    """Có phản ánh sáng gì không? (4xx/5xx vẫn sống, miễn resolve được)."""
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA}, method="HEAD")
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status < 500
    except urllib.error.HTTPError:
        return True
    except Exception as e:
        print(f"  Domain không truy cập được: {e}")
        return False


def resolve_via_fallback(site: dict) -> str | None:
    """Dò domain hiện hành qua link phao theo method của site."""
    if site["method"] == "redirect":
        final = follow(site["fallback"])
        return urllib.parse.urlparse(final).hostname

    # method == "scrape"
    req = urllib.request.Request(site["fallback"], headers={"User-Agent": UA})
    try:
        html = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "replace")
    except Exception as e:
        print(f"  Không tải được trang phao {site['fallback']}: {e}")
        return None
    exclude = site.get("exclude", [])
    for pat in site.get("patterns", []):
        for m in re.findall(pat, html, re.I):
            if not any(bad in m.lower() for bad in exclude):
                return m
    print(
        f"  Không tìm thấy domain trong trang phao (patterns: {len(site.get('patterns', []))})"
    )
    return None


def bump_version(text: str) -> str:
    def repl(m):
        return f"{m.group(1)}{m.group(2)}.{int(m.group(3)) + 1}"

    return re.sub(r"(// @version\s+)(\d+)\.(\d+)", repl, text, count=1)


def add_match(host: str) -> bool:
    """Thêm @match cho host vào anti-ads.user.js. Trả về True nếu có thay đổi."""
    text = SCRIPT_PATH.read_text(encoding="utf-8")
    existing = set(re.findall(r"//\s*@match\s+https://([^/\s]+)", text))
    if host in existing or f"*.{host}" in existing:
        print(f"  {host} đã được cover -> không đổi gì.")
        return False

    lines = text.splitlines(keepends=True)
    # CHỈ tìm @match bên trong khối metadata (==UserScript== ... ==/UserScript==),
    # vì @match nằm ngoài khối sẽ bị Tampermonkey bỏ qua.
    meta_start = next((i for i, l in enumerate(lines) if "==UserScript==" in l), None)
    meta_end = next((i for i, l in enumerate(lines) if "==/UserScript==" in l), None)
    if meta_start is None or meta_end is None:
        print("  Không tìm thấy khối metadata -> bỏ qua.")
        return False
    match_lines = [
        i for i, l in enumerate(lines) if "@match" in l and meta_start < i < meta_end
    ]
    if not match_lines:
        print("  File không có dòng @match nào trong metadata -> bỏ qua.")
        return False

    insert_at = match_lines[-1] + 1
    lines[insert_at:insert_at] = [
        f"// @match        https://{host}/*\n",
        f"// @match        https://*.{host}/*\n",
    ]
    SCRIPT_PATH.write_text(bump_version("".join(lines)), encoding="utf-8")
    print(f"  ĐÃ THÊM @match cho {host} (+wildcard) và bump @version.")
    return True


def check_site(site: dict, test_host: str | None) -> bool:
    """Trả về True nếu file userscript bị thay đổi cho site này."""
    name = site["name"]
    if test_host:
        print(f"[{name}] [test] Dùng domain giả lập: {test_host}")
        return add_match(test_host)

    primary = site["primary"]
    print(f"[{name}] Kiểm tra {primary}...")
    if is_alive(f"https://{primary}/"):
        # Primary vẫn sống NHƯNG có thể đang redirect sang domain mới
        # chưa được kê khai (bài học cobephim.homes -> cobephim.help)
        try:
            final = follow(f"https://{primary}/")
            fh = (urllib.parse.urlparse(final).hostname or "").replace("www.", "")
        except Exception:
            fh = None
        if fh and fh != primary.replace("www.", ""):
            # Guard: domain redirect phải tự truy cập được — tránh bắt nhầm
            # domain cloak/chặn bot (chain urllib đi khác trình duyệt thật).
            if not is_alive(f"https://{fh}/"):
                print(f"[{name}] {fh} không truy cập được (có thể là cloak chặn bot) -> bỏ qua, chờ lần chạy sau.")
                return False
            print(f"[{name}] {primary} sống nhưng đang redirect sang {fh} -> kiểm tra @match...")
            return add_match(fh)
        print(f"[{name}] {primary} vẫn sống -> không đổi gì.")
        return False

    print(f"[{name}] {primary} CHẾT -> dò link phao {site['fallback']}...")
    host = resolve_via_fallback(site)
    if not host or host == primary:
        print(
            f"[{name}] Không xác định được domain mới (got: {host}) -> chờ lần chạy sau."
        )
        return False
    if not is_alive(f"https://{host}/"):
        print(f"[{name}] Domain mới {host} cũng không phản hồi -> chờ lần chạy sau.")
        return False
    print(f"[{name}] Domain hiện hành: {host}")
    return add_match(host)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--site", help="Tên site (chophim/mamphim/onflix) khi dùng --host"
    )
    parser.add_argument("--host", help="Dùng domain giả lập này để test (bỏ qua phao)")
    parser.add_argument("--only", help="Chỉ chạy các site này, phân tách bằng dấu phẩy")
    args = parser.parse_args()

    if not SCRIPT_PATH.exists():
        print(f"Không tìm thấy {SCRIPT_PATH} -> bỏ qua.")
        return 1

    sites = SITES
    if args.only:
        wanted = {s.strip() for s in args.only.split(",")}
        sites = [s for s in SITES if s["name"] in wanted]
    if args.site:
        sites = [s for s in sites if s["name"] == args.site]

    changed = []
    for site in sites:
        if check_site(site, args.host if args.site else None):
            changed.append(site["name"])
    _set_output("changed", "true" if changed else "false")
    _set_output("sites", ",".join(changed))
    print(f"Xong. Sites thay đổi: {changed or '(không)'}")
    return 0


def _set_output(key: str, value: str) -> None:
    """Ghi output cho GitHub Actions (bỏ qua khi chạy local)."""
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(f"{key}={value}\n")


if __name__ == "__main__":
    sys.exit(main())
