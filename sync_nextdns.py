import json
import os
import time
import urllib.error
import urllib.request

API_KEY = os.environ["NEXTDNS_API_KEY"]
PROFILE_ID = os.environ["NEXTDNS_PROFILE_ID"]
BASE_URL = f"https://api.nextdns.io/profiles/{PROFILE_ID}/denylist"
LIST_FILE = "nextdns_denylist.txt"

HEADERS = {
    "X-Api-Key": API_KEY,
    "Content-Type": "application/json",
    "User-Agent": "NextDNS-Sync-Script",
}


def load_local_domains(path: str) -> set[str]:
    domains = set()
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or line.startswith("!"):
                continue
            if line.startswith("||") and "^" in line:
                line = line[2:].split("^")[0]
            if any(c in line for c in ("##", "#@#", "/", " ", "*")):
                continue
            domains.add(line.lower())
    return domains


def api_request(url: str, method: str = "GET", data: dict | None = None):
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(url, data=body, headers=HEADERS, method=method)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req) as resp:
                raw = resp.read().decode("utf-8")
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 2:
                print(f"Gặp rate limit (429), tạm nghỉ 5 giây...")
                time.sleep(5)
                continue
            err_body = e.read().decode("utf-8", errors="replace")
            print(f"Lỗi {e.code} tại {method} {url}: {err_body}")
            raise


def get_remote_domains() -> set[str]:
    res = api_request(BASE_URL, "GET")
    return {item["id"].lower() for item in res.get("data", [])}


def main():
    local_domains = load_local_domains(LIST_FILE)
    remote_domains = get_remote_domains()

    to_add = sorted(local_domains - remote_domains)
    print(f"Local: {len(local_domains)} | Remote: {len(remote_domains)}")
    print(f"Cần thêm: {len(to_add)} (Không xóa domain cũ)")

    for domain in to_add:
        api_request(BASE_URL, "POST", {"id": domain, "active": True})
        print(f"[+] Đã thêm: {domain}")
        time.sleep(0.5)  # Nghỉ nửa giây để tránh lỗi 429


if __name__ == "__main__":
    main()
