#!/usr/bin/env python3
"""Watchdog domain chophim.

Theo redirect của https://u.gy/chophim để biết domain hiện tại của trang.
Nếu domain mới chưa có trong danh sách @match của userscript thì tự thêm
vào và bump @version. Không đổi gì thì exit 0, file giữ nguyên.

Dùng thủ công (test):
    python watch_chophim_domain.py [--host DOMAIN_GIẢ_LẬP]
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

FALLBACK_URL = "https://u.gy/chophim"
SCRIPT_PATH = Path("chophim-anti-popunder.user.js")
UA = "Mozilla/5.0 (compatible; chophim-domain-watchdog)"
REDIRECT_CODES = (301, 302, 303, 307, 308)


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
                print(f"HTTP {e.code} tại {url}")
                return url
        except Exception as e:  # timeout, DNS...
            print(f"Lỗi tại {url}: {e}")
            return url
    return url


def is_alive(url: str) -> bool:
    """Domain có phản ánh sáng là không? (4xx/5xx vẫn coi là sống, miễn là resolve được)."""
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA}, method="HEAD")
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status < 500
    except urllib.error.HTTPError:
        return True  # có phản hồi = domain sống
    except Exception as e:
        print(f"Domain không truy cập được: {e}")
        return False


def bump_version(text: str) -> str:
    def repl(m):
        return f"{m.group(1)}{m.group(2)}.{int(m.group(3)) + 1}"

    return re.sub(r"(// @version\s+)(\d+)\.(\d+)", repl, text, count=1)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", help="Bỏ qua u.gy, dùng domain giả lập này (để test)")
    args = parser.parse_args()

    if args.host:
        host = args.host
        print(f"[test] Dùng domain giả lập: {host}")
    else:
        final = follow(FALLBACK_URL)
        host = urllib.parse.urlparse(final).hostname
        print(f"Domain hiện tại qua u.gy: {host} (từ {final})")

    if not host:
        print("Không xác định được domain -> bỏ qua.")
        return 0

    if not args.host and not is_alive(f"https://{host}/"):
        print("Domain mới không phản hồi -> không thêm @match, chờ lần chạy sau.")
        return 0

    if not SCRIPT_PATH.exists():
        print(f"Không tìm thấy {SCRIPT_PATH} -> bỏ qua.")
        return 1

    text = SCRIPT_PATH.read_text(encoding="utf-8")
    existing = set(re.findall(r"//\s*@match\s+https://([^/\s]+)", text))
    print(f"@match hiện có: {sorted(existing)}")

    if host in existing or f"*.{host}" in existing:
        print(f"{host} đã được cover -> không đổi gì.")
        _set_output("changed", "false")
        return 0

    lines = text.splitlines(keepends=True)
    # CHỈ tìm @match bên trong khối metadata (==UserScript== ... ==/UserScript==),
    # vì @match nằm ngoài khối sẽ bị Tampermonkey bỏ qua.
    meta_start = next((i for i, l in enumerate(lines) if "==UserScript==" in l), None)
    meta_end = next((i for i, l in enumerate(lines) if "==/UserScript==" in l), None)
    if meta_start is None or meta_end is None:
        print("Không tìm thấy khối metadata -> bỏ qua.")
        return 1
    match_lines = [
        i for i, l in enumerate(lines)
        if "@match" in l and meta_start < i < meta_end
    ]
    if not match_lines:
        print("File không có dòng @match nào trong metadata -> bỏ qua.")
        return 1

    insert_at = match_lines[-1] + 1
    lines[insert_at:insert_at] = [
        f"// @match        https://{host}/*\n",
        f"// @match        https://*.{host}/*\n",
    ]
    new_text = bump_version("".join(lines))
    SCRIPT_PATH.write_text(new_text, encoding="utf-8")
    print(f"ĐÃ THÊM @match cho {host} (+wildcard) và bump @version.")
    _set_output("changed", "true")
    _set_output("domain", host)
    return 0


def _set_output(key: str, value: str) -> None:
    """Ghi output cho GitHub Actions (bỏ qua khi chạy local)."""
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(f"{key}={value}\n")


if __name__ == "__main__":
    sys.exit(main())