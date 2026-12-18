# -*- coding: utf-8 -*-
"""Kiểm tra redirect xoilac86 / xoilacz và tự thêm rule cho tên miền mới vào adguard_profile.txt"""
import re, subprocess, sys, datetime, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

os.chdir(os.path.dirname(os.path.abspath(__file__)))
PROFILE = 'adguard_profile.txt'
START86 = '! === START xoilac86 ==='
END86   = '! === END xoilac86 ==='
STARTZ  = '! === START xoilacz.ca | xoilacz.co ==='
ENDZ    = '! === END xoilacz.ca | xoilacz.co ==='

# Bộ rule riêng cho từng trang (KHÔNG gộp lẫn nhau)
RULES_86 = [  # bộ rule của xoilac86 (15 selector)
 'div.top-bar', 'div.menu-top-nc', 'section.highlights_box', 'section.xltv-news_box',
 'section.section__desc.as-hide-popup-chat', 'a.odds-comp-logo', 'a[href*="15.235.211.177"]',
 'div.menu-top-nha-cai', 'a.btn-8xbet', 'div.team-live', 'div.teambox__odds-container',
 'div.marquee-container', 'div.mobile-odds-container', 'div.row.as-hide-popup-chat', 'footer',
]
RULES_Z = [  # bộ rule của xoilacz (18 selector)
 'div.row-front-page', 'section.highlights_box', 'section.xltv-news_box', 'section.box_content_home',
 'a.btn-company', 'a.xlz-btn-8xbet.xlz-ads-item', 'div.topnav-btn', 'div.title_box',
 'a.odds-comp-logo', 'a[href*="15.235.211.177"]', 'div.menu-top-nha-cai', 'a.btn-8xbet',
 'div.team-live', 'div.teambox__odds', 'div.match-detail__offer', 'div.as-hide-popup-chat',
 'div.mobile-odds-container', 'footer',
]

def final_url(domain):
    """Trả về tên miền cuối cùng sau redirect, hoặc None nếu chết."""
    for scheme in ('https', 'http'):
        try:
            r = subprocess.run(
                ['curl', '-s', '-o', os.devnull, '-m', '20', '-L', '--max-redirs', '8',
                 '-w', '%{url_effective}', f'{scheme}://{domain}/'],
                capture_output=True, text=True, timeout=40)
            if r.returncode == 0:
                m = re.match(r'https?://([^/]+)', r.stdout.strip())
                return m.group(1).lower() if m else None
        except Exception:
            pass
    return None

def main():
    with open(PROFILE, encoding='utf-8') as f:
        text = f.read()
    lines = text.split('\n')

    report = []
    changed = False
    today = datetime.date.today().isoformat()

    for start_marker, end_marker, site in ((START86, END86, 'xoilac86'), (STARTZ, ENDZ, 'xoilacz')):
        si = next(i for i, l in enumerate(lines) if l.strip() == start_marker)
        ei = next(i for i, l in enumerate(lines) if l.strip() == end_marker)
        block = lines[si+1:ei]
        domains = sorted({m.group(1) for l in block
                          for m in [re.match(r'^([a-z0-9.-]+\.[a-z]{2,})##', l)] if m})
        live, dead = [], []
        for d in domains:
            fu = final_url(d)
            if fu: live.append((d, fu))
            else:  dead.append(d)
        report.append(f'[{site}] seeds: {len(domains)} | sống: {len(live)} | chết: {len(dead)}')
        for d, fu in live:
            report.append(f'  {d} -> {fu}')
        if dead:
            report.append(f'  [chú ý] tên miền đã chết trong block: {", ".join(dead)}')

        # Tên miền đích mới chưa có trong block?
        known = set(domains)
        new_targets = sorted({fu for _, fu in live} - known)
        if not live:
            report.append(f'  [CẢNH BÁO] tất cả tên miền {site} đều chết — không tìm được đích mới!')
            continue
        for t in new_targets:
            report.append(f'  [MỚI] thêm rule cho {t}')
            rules = RULES_86 if site == 'xoilac86' else RULES_Z
            insert = ['! --- %s (thêm tự động %s) ---' % (t, today), '']
            insert += [t + '##' + r for r in rules]
            insert.append('')
            # chèn trước END marker (giữ nguyên dòng rỗng ngăn cách)
            lines = lines[:ei] + insert + lines[ei:]
            ei += len(insert)
            changed = True

    if changed:
        with open(PROFILE, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines))
        report.append('>> ĐÃ CẬP NHẬT adguard_profile.txt')
    else:
        report.append('>> Không có tên miền mới. File giữ nguyên.')
    print('\n'.join(report))

if __name__ == '__main__':
    main()
