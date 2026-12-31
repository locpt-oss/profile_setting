// ==UserScript==
// @name         Anti-Ads Pack
// @namespace    local
// @version      1.12
// @description  Chặn popunder + popup + catfish + banner quảng cáo trên các trang phim (chophim, mamphim, onflix, cobephim, bapphim, xoilacz, xoilac86). Gộp chung từ chophim-anti-popunder + mamphim-bapphim-anti-ads.
// @match        https://chophim.skin/*
// @match        https://*.chophim.skin/*
// @match        https://mamphim.space/*
// @match        https://*.mamphim.space/*
// @match        https://onflix.lat/*
// @match        https://*.onflix.lat/*
// @match        https://cobephim.homes/*
// @match        https://*.cobephim.homes/*
// @match        https://cobephim.help/*
// @match        https://*.cobephim.help/*
// @match        https://xem20.net/*
// @match        https://*.xem20.net/*
// @match        https://bapphim.com/*
// @match        https://*.bapphim.com/*
// @match        https://cobephim.skin/*
// @match        https://*.cobephim.skin/*
// @match        https://xoilacz.co/*
// @match        https://*.xoilacz.co/*
// @match        https://xoilac-bongdatructiep.com/*
// @match        https://*.xoilac-bongdatructiep.com/*
// @match        https://xoilac86.cc/*
// @match        https://*.xoilac86.cc/*
// @match        https://xoilactv-xembongda.lol/*
// @match        https://*.xoilactv-xembongda.lol/*
// @match        https://practicalservicedesign.com/*
// @match        https://*.practicalservicedesign.com/*
// @updateURL    https://raw.githubusercontent.com/locpt-oss/profile_setting/main/anti-ads.user.js
// @downloadURL  https://raw.githubusercontent.com/locpt-oss/profile_setting/main/anti-ads.user.js
// @run-at       document-start
// @grant        none
// ==/UserScript==
//
// === CÁCH THÊM SITE MỚI ===
// Thêm 1 entry vào SITES bên dưới:
//   'ten-domain.com': {
//     keys: ['key-nguyen-ten-1', 'key-nguyen-ten-2'],  // key ghi nguyên tên
//     prefixes: ['prefix_'],           // mọi key localStorage bắt đầu bằng prefix cũng bị poison
//     seedTypes: ['default', 'high'],  // (tùy chọn) key dạng prefix + btoa(type).slice(0,8) — kiểu mamphim
//     cookies: [['tenCookie']],        // (tùy chọn) cookie throttle kiểu cobephim: set "tenCookie=true" max-age 10 năm
//     adHosts: ['quang-cao.com'],      // (tùy chọn) domain quảng cáo: chặn click + gỡ khỏi DOM
//     adImgHosts: ['anh-qc.com'],       // (tùy chọn) CDN ảnh quảng cáo: gỡ ảnh + khung chứa
//     hideSelectors: ['.banner-qc'],    // (tùy chọn) selector ẩn + gỡ (banner cá cược, slot ads...)
//     stripApis: [/\/config\/list/],   // (tùy chọn) regex URL API: hook fetch/XHR, bóc node result.ads
//   },
// và thêm 2 dòng @match https://ten-domain.com/* + https://*.ten-domain.com/* ở trên.
// Domain mới được watchdog GitHub Actions tự thêm (watch_site_domains.py).
//
// === NGUỒN GỐC (đã xác chứng từ mã nguồn trang) ===
// - chophim.skin (chunk 80a03b1a*.js): popunder throttle key "chophim:popunder-last-shown"
//   (30 phút); banner/popup đọc "chophim:banner-blocked-until", "chophim:popup-ad-dismissed-until"
//   theo kiểu Date.now() < value. Popunder gọi window.open(URL trang) rồi location.assign(tinyurl).
// - mamphim.space (chunk 15k23_1y8am7m.js): popunder cooldown key
//   "_usr_pref_set_<btoa(type).slice(0,8)>" (~60 phút); HẾT cooldown mới
//   window.open(link) rồi location.replace(adUrl) — window.open bị chặn là popunder tự cancel.
//   Popup/catfish/banner/popunder URLs serve từ API https://api.mamphim.site/api/v1/config/list
//   (node result.ads) — hook fetch/XHR bóc node này là mọi slot quảng cáo rỗng hẳn (đã test live).
//   Domain ads đã xác chứng 25/12/2026: th3plus.pages.dev, shortlink.linkroyal.workers.dev,
//   ok999.me, 178.128.49.112, 154.82.109.158, bit.ly. Banner còn ẩn thêm bằng AdGuard
//   filter .sspp-area / .sspp-modal (adguard_profile.txt).
// - onflix.lat (chunk 5b17f82f8abdaf26.js):
//   + Popup khi tải trang: key "feature_popup_closed_time", hiện lại sau 2 giờ (72e5 ms).
//   + "FastLink" popunder: listener capture mọi click trên /, /phim, /chu-de;
//     key cooldown theo trang "fast_link_click_time_{home|phim|chu-de}" (12 phút);
//     HẾT cooldown thì window.open(link clicked) + location.href = bit.ly/... CƯỚP TAB
//     (KHÔNG kiểm tra kết quả window.open -> poison key là bắt buộc).
// - cobephim.homes (chunk layout-9521506*.js + 5381-*.js):
//   + Popunder: click đầu tiên ở trang chủ -> window.open(linkQuangCao, "_blank")
//     (KHÔNG cướp tab hiện tại); throttle bằng COOKIE "popunderShown=true" (24h),
//     exempt premium + click trong .sspp-modal/.is-catfish/.is-catfish-top.
//     -> poison cookie max-age 10 năm + chặn window.open là chết hẳn.
//   + Banner: khung .sspp-area (is-3x2), .is-catfish* — ẩn bằng AdGuard filter.
// - onflix.lat (DOM 25/12/2026): 82 link/ảnh quảng cáo SSR thẳng vào HTML (không qua API riêng).
//   Banner GIF 360px từ cdn.upanhlaylink.com trỏ tới tinyurl.com, cm8839.vip, c168n.biz,
//   th3plus.pages.dev, 154.82.109.157, shortlink.linkroyal.workers.dev. Popup + FastLink
//   popunder đã có poison key phía trên; adHosts chặn phần còn lại. www.rophim.stream là
//   link bạn "Rổ Phim" ở footer — KHÔNG chặn.
// - bapphim.com (bundle index-*.js, phân tích 25/12/2026): KHÔNG có hạ tầng quảng cáo
//   (0 window.open, 0 URL ngoài, chữ "quảng cáo" duy nhất là marketing "0% Quảng cáo").
//   Entry của nó chỉ là lưới an toàn: nếu sau này site thêm popunder/popup thì vẫn bị chặn.
// v1.6 (25/12/2026): FIX BUG critical — cfg lấy từ Object.keys().find() là
//   STRING key chứ không phải object config → poison/adHosts/stripApis âm thầm
//   không chạy trên mọi site (chỉ window.open còn sống). Giờ tra SITES[key].
//
// === CHIẾN LƯỢC ===
// Lớp 1: Poison key throttle/ẩn banner ra tương lai 10 năm (+cookie, +seed key mamphim).
// Lớp 2: Re-poison trước MỌI click (capture, document-start) — bít cửa sổ tranh chấp.
// Lớp 3: Chặn window.open — các site chỉ dùng nó cho popunder, link thật là thẻ <a>.
//         (mamphim: window.open trả null => popunder KHÔNG cướp tab, tự cancel.)
// Lớp 4: Hook fetch/XHR bóc node result.ads khỏi API cấu hình ads (mamphim) —
//         popup/catfish/banner không bao giờ được render.
// Lớp 5: Chặn click + gỡ DOM phần tử dẫn tới domain quảng cáo đã xác chứng (adHosts).
// Lớp 6: setInterval re-poison + sweep phòng thân nếu trang reset key / chèn lại ads.
(function () {
  'use strict';

  const TAG = '[Anti-Ads Pack]';
  const FAR_FUTURE = String(Date.now() + 10 * 365 * 24 * 3600 * 1000);

  // Banner cá cược họ Xoilac — dùng chung cho nhiều domain cùng engine
  // (xoilacz.co / xoilac86.cc đều 301 sang domain riêng nhưng cùng ad-loader).
  const XLZ_FAMILY = {
    keys: [],
    prefixes: [],
    seedTypes: [],
    hideSelectors: [
      '[data-ad-slot]',       // mọi khung ad-loader (xoilacz.js) chèn vào
      '.xlz-ads-item',        // banner cá cược chèn giữa trang
      '.xlz-btn-8xbet',       // nút "CƯỢC 8XBET"
      '#wap_bottombanner',    // banner đáy
      '.ads-top-mobile',      // banner đỉnh (mobile)
    ],
    adHosts: ['ads.api-score.com', 'sportliveapiz.com', '15.235.211'],
    adImgHosts: ['lfastcdn.com'],
  };

  const SITES = {
    'chophim.skin': {
      keys: [
        'chophim:popunder-last-shown',
        'chophim:banner-blocked-until',
        'chophim:popup-ad-dismissed-until',
      ],
      prefixes: [],
      seedTypes: [],
      // Domain ads xác chứng từ chunk 80a03b1a*.js
      adHosts: [
        'tinyurl.com',
        'bartererfaxtingling.com',
        'adready.vip',
        '789b668.me',
        'c168n.biz',
        'hpasoj.cc',
        'thlink.pages.dev',
        'linkroyal.workers.dev',
        'bit.ly',
      ],
    },
    'mamphim.space': {
      keys: [],
      prefixes: ['_usr_pref_set_'],
      seedTypes: ['default', 'high', 'low', 'video', 'watch', 'main', 'top', 'popup', 'banner'],
      // Domain ads xác chứng từ API config/list (25/12/2026)
      adHosts: [
        'th3plus.pages.dev',
        'linkroyal.workers.dev',
        'ok999.me',
        '178.128.49.112',
        '154.82.109.158',
        'bit.ly',
      ],
      // API serve cấu hình ads -> bóc node result.ads
      stripApis: [/\/(config\/list|ads)(\?|$)/i],
    },
    'onflix.lat': {
      keys: [
        'feature_popup_closed_time',
        'fast_link_click_time_home',
        'fast_link_click_time_phim',
        'fast_link_click_time_chu-de',
      ],
      prefixes: ['fast_link_click_time_'],
      seedTypes: [],
      // Domain ads xác chứng từ DOM 25/12/2026 (82 link trong HTML SSR)
      adHosts: [
        'tinyurl.com',
        'cm8839.vip',
        'c168n.biz',
        'th3plus.pages.dev',
        '154.82.109.157',
        'linkroyal.workers.dev',
        'bit.ly',
      ],
      // CDN ảnh quảng cáo (GIF banner/catfish)
      adImgHosts: ['upanhlaylink.com'],
    },
    'cobephim.homes': {
      keys: [],
      prefixes: [],
      seedTypes: [],
      cookies: [['popunderShown']],
    },
    // cobephim.help = domain mới của CoBePhim (cobephim.homes redirect sang, 27/12/2026)
    'cobephim.help': {
      keys: [],
      prefixes: [],
      seedTypes: [],
      cookies: [['popunderShown']],
    },
    'bapphim.com': {
      // Site hiện không có ads — entry này chỉ là lưới an toàn (chặn window.open)
      keys: [],
      prefixes: [],
      seedTypes: [],
    },
    'xem20.net': {
      keys: [],
      prefixes: [],
      seedTypes: [],
      // Script popunder domain từ ngẫu nhiên (bắt 27/12/2026) — lớp 3 chặn hành vi popup
      adHosts: ['renamereptiliantrance.com', 'onmgaqjtedci.in'],
      // Anti-adblock gate 'vui lòng tắt adguard/ublock': 3 phép dò (bait adsbox/pub_300x250,
      // probe script /duong dan ad local, probe domain ad network). Che dialog + force close.
      gateSelector: '#cd-access-gate',
    },
    // XoilacZ: xoilacz.co 301 -> xoilac-bongdatructiep.com (31/12/2026).
    // Ad loader sda-data.sportliveapiz.com/xoilacz.js render gif cá cược từ
    // cdn.lfastcdn.com vào khung [data-ad-slot]; nút "CƯỢC 8XBET" trỏ IP 15.235.211.x.
    // LƯU Ý: imgts.sportpulseapiz.com = logo giải đấu, #mophong (#simulation-wrap)
    // = mô phỏng 2D — là NỘI DUNG, không chặn.
    'xoilacz.co': XLZ_FAMILY,
    'xoilac-bongdatructiep.com': XLZ_FAMILY,
    // Xoilac86: xoilac86.cc 301 -> xoilactv-xembongda.lol (31/12/2026).
    // Cùng engine, selector hơi khác: .ads-item, .btn-8x-1/.btn-8xbet,
    // .menu-cuoc-8xbet, banner_ads-bdn-*.
    'xoilac86.cc': { ...XLZ_FAMILY, hideSelectors: [
      '[data-ad-slot]',
      '.ads-item',
      '.btn-8x-1',
      '.btn-8xbet',
      '.menu-cuoc-8xbet',
      '.banner-left-right',
      '.banner_ads-bdn-button',
      '.banner_ads-bdn-cofr',
      '.banner_ads-bdn-cofr61',
      '#wap_bottombanner',
      '.ads-header-mobile',
    ] },
    'xoilactv-xembongda.lol': { ...XLZ_FAMILY, hideSelectors: [
      '[data-ad-slot]',
      '.ads-item',
      '.btn-8x-1',
      '.btn-8xbet',
      '.menu-cuoc-8xbet',
      '.banner-left-right',
      '.banner_ads-bdn-button',
      '.banner_ads-bdn-cofr',
      '.banner_ads-bdn-cofr61',
      '#wap_bottombanner',
      '.ads-header-mobile',
    ] },
  };

  // Find config cho hostname hiện tại (bỏ www., cho phép subdomain)
  // LƯU Ý: phải tra SITES[siteKey] — Object.keys().find() chỉ trả về KEY (string),
  // từng làm cfg.adHosts/cfg.keys undefined âm thầm (bug v1.4–v1.5).
  const host = location.hostname.replace(/^www\./, '');
  const siteKey = Object.keys(SITES).find(
    d => host === d || host.endsWith('.' + d)
  );
  const cfg = siteKey ? SITES[siteKey] : null;

  if (!cfg) return; // site chưa cấu hình -> không làm gì

  // ---------- Gate anti-adblock (nếu cấu hình): ẩn + force close ----------
  if (cfg.gateSelector) {
    const killGate = () => {
      document.querySelectorAll(cfg.gateSelector).forEach(el => {
        if (el.open) { try { el.close(); } catch (e) { /* ignore */ } }
        el.remove();
      });
    };
    try {
      const css = document.createElement('style');
      css.textContent = cfg.gateSelector + '{display:none!important}';
      (document.head || document.documentElement).appendChild(css);
    } catch (e) { /* ignore */ }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', killGate);
    } else { killGate(); }
    new MutationObserver(killGate).observe(document.documentElement,
      { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
  }

  // ---------- Ẩn phần tử quảng cáo (hideSelectors): CSS + sweep gỡ định kỳ ----------
  if (cfg.hideSelectors && cfg.hideSelectors.length) {
    try {
      const css = document.createElement('style');
      css.textContent = cfg.hideSelectors.map(sel => sel + '{display:none!important}').join('\n');
      (document.head || document.documentElement).appendChild(css);
    } catch (e) { /* ignore */ }
    const hideSweep = () => {
      try {
        cfg.hideSelectors.forEach(sel => {
          document.querySelectorAll(sel).forEach(el => el.remove());
        });
      } catch (e) { /* ignore */ }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { hideSweep(); setInterval(hideSweep, 2000); });
    } else {
      hideSweep(); setInterval(hideSweep, 2000);
    }
  }

  // ---------- Poison key/cookie ----------
  function poison() {
    try {
      for (const k of cfg.keys || []) localStorage.setItem(k, FAR_FUTURE);
      // Seed key dạng prefix + btoa(type).slice(0,8) (kiểu mamphim)
      for (const t of cfg.seedTypes || []) {
        try { localStorage.setItem((cfg.prefixes[0] || '_x_') + btoa(t).slice(0, 8), FAR_FUTURE); } catch (e) {}
      }
      // Poison mọi key đã tồn tại khớp prefix (bắt được type lạ)
      for (const p of cfg.prefixes || []) {
        const toFix = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(p)) toFix.push(k);
        }
        for (const k of toFix) localStorage.setItem(k, FAR_FUTURE);
      }
      // Poison cookie throttle (kiểu cobephim)
      for (const [name] of cfg.cookies || []) {
        document.cookie = `${name}=true; path=/; max-age=${365 * 24 * 3600 * 10}`;
      }
    } catch (e) { /* ignore */ }
  }

  // Lớp 1 + 2 + 6(poison)
  poison();
  document.addEventListener('click', poison, true);
  setInterval(poison, 5000);

  // ---------- Lớp 3: chặn window.open ----------
  window.open = function (url) {
    console.log(TAG, 'Chặn window.open ->', String(url || '').slice(0, 120) || '(empty)');
    return null;
  };

  // ---------- Lớp 4: bóc ads khỏi API cấu hình (stripApis) ----------
  if (cfg.stripApis && cfg.stripApis.length) {
    const isStripUrl = (u) => cfg.stripApis.some(rx => rx.test(String(u || '')));
    const scrubAds = (json) => {
      try {
        if (json && json.result && json.result.ads) {
          json.result.ads = {}; // giữ node để component không lỗi, nhưng rỗng
          console.log(TAG, 'Đã bóc quảng cáo khỏi API cấu hình');
        }
      } catch (e) { /* ignore */ }
      return json;
    };

    const origFetch = window.fetch;
    window.fetch = async function (input) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const resp = await origFetch.apply(this, arguments);
      if (isStripUrl(url)) {
        try {
          const parsed = scrubAds(JSON.parse(await resp.clone().text()));
          if (parsed) {
            return new Response(JSON.stringify(parsed), {
              status: resp.status, statusText: resp.statusText, headers: resp.headers,
            });
          }
        } catch (e) { /* fallback: trả response gốc */ }
      }
      return resp;
    };

    // Phòng khi site dùng axios/XHR
    const origXhrOpen = XMLHttpRequest.prototype.open;
    const origXhrSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__antiAdsUrl = String(url || '');
      return origXhrOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      if (isStripUrl(this.__antiAdsUrl)) {
        this.addEventListener('readystatechange', function () {
          if (this.readyState === 4) {
            try {
              const parsed = scrubAds(JSON.parse(this.responseText));
              Object.defineProperty(this, 'responseText', { value: JSON.stringify(parsed) });
            } catch (e) { /* ignore */ }
          }
        });
      }
      return origXhrSend.apply(this, arguments);
    };
  }

  // ---------- Lớp 5: chặn click + gỡ DOM link quảng cáo (adHosts) ----------
  if (cfg.adHosts && cfg.adHosts.length) {
    const AD_RE = new RegExp(
      '(https?:)?//(' + cfg.adHosts.map(h => h.replace(/\./g, '\\.')).join('|') + ')',
      'i'
    );
    const isAdUrl = (u) => AD_RE.test(String(u || ''));

    document.addEventListener('click', function (e) {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (a && isAdUrl(a.href)) {
        console.log(TAG, 'Chặn click link quảng cáo ->', a.href.slice(0, 120));
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);

    // Lớp 6(sweep): gỡ phần tử quảng cáo còn sót / bị chèn lại
    const sweep = () => {
      try {
        document.querySelectorAll('a[href]').forEach(a => {
          if (isAdUrl(a.href)) {
            const box = a.parentElement && a.parentElement.tagName !== 'BODY' ? a.parentElement : a;
            box.remove();
          }
        });
      } catch (e) { /* ignore */ }
    };
    // Gỡ ảnh từ CDN quảng cáo (kèm khung chứa)
    const imgHosts = cfg.adImgHosts || [];
    const sweepImgs = () => {
      try {
        document.querySelectorAll('img[src]').forEach(img => {
          if (imgHosts.some(h => img.src.includes(h))) {
            const box = img.closest('a') || (img.parentElement && img.parentElement.tagName !== 'BODY' ? img.parentElement : img);
            box.remove();
          }
        });
      } catch (e) { /* ignore */ }
    };
    const sweepAll = imgHosts.length ? () => { sweep(); sweepImgs(); } : sweep;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { sweepAll(); setInterval(sweepAll, 2000); });
    } else {
      sweepAll();
      setInterval(sweepAll, 2000);
    }
  }
})();