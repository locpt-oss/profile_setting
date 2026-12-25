// ==UserScript==
// @name         Mamphim & Bapphim Anti-Ads
// @namespace    local
// @version      1.0
// @description  Chặn popunder, popup, catfish và banner quảng cáo của mamphim.space / bapphim.com
// @match        https://mamphim.space/*
// @match        https://*.mamphim.space/*
// @match        https://bapphim.com/*
// @match        https://*.bapphim.com/*
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/locpt-oss/profile_setting/main/mamphim-bapphim-anti-ads.user.js
// @downloadURL  https://raw.githubusercontent.com/locpt-oss/profile_setting/main/mamphim-bapphim-anti-ads.user.js
// @grant        none
// ==/UserScript==
//
// Xác chứng từ mã nguồn mamphim (chunk 15k23_1y8am7m.js + API config/list):
// - Popunder: listener capture kiểm tra cooldown qua key
//   "_usr_pref_set_ZGVmYXVs" (base64("default")[:8]); hết cooldown thì
//   window.open(href của link) rồi location.replace(adUrl) sau 50ms.
//   Nếu window.open trả về null -> KHÔNG replace tab, chỉ reset cờ.
// - Popup/catfish/banner: render từ result.ads trong
//   https://api.mamphim.site/api/v1/config/list (thay đổi được qua admin).
// - bapphim.com: phân tích 25/12/2026 không thấy hạ tầng quảng cáo nào
//   (bundle không có window.open / domain ngoài) — script chỉ là lưới an toàn.
//
// 5 lớp:
// 1. Hook fetch + XMLHttpRequest: bóc sạch node "ads" khỏi response config/list.
// 2. Chặn window.open (site không dùng cho tính năng hợp lệ nào).
// 3. Chặn click vào link thuộc domain quảng cáo đã xác chứng.
// 4. Đầu độc key cooldown popunder "_usr_pref_set_ZGVmYXVs".
// 5. Quét định kỳ gỡ phần tử quảng cáo còn sót trong DOM.
(function () {
  'use strict';

  const TAG = '[Anti-Ads]';
  const FAR_FUTURE = String(Date.now() + 10 * 365 * 24 * 3600 * 1000);

  // Domain quảng cáo đã xác chứng từ API config/list (25/12/2026)
  const AD_HOSTS = [
    'th3plus.pages.dev',
    'linkroyal.workers.dev',
    'ok999.me',
    '178.128.49.112',
    '154.82.109.158',
    'bit.ly',
  ];
  const AD_RE = new RegExp(
    '(https?:)?//(' + AD_HOSTS.map(h => h.replace(/\./g, '\\.')).join('|') + ')',
    'i'
  );
  const isAdUrl = (u) => AD_RE.test(String(u || ''));

  // ---------- Lớp 1: bóc ads khỏi config/list ----------
  function scrubAds(json) {
    try {
      if (json && json.result && json.result.ads) {
        json.result.ads = {}; // giữ node để component không lỗi, nhưng rỗng
        console.log(TAG, 'Đã bóc quảng cáo khỏi config/list');
      }
    } catch (e) { /* ignore */ }
    return json;
  }
  function isConfigUrl(u) {
    return /\/(config\/list|ads)(\?|$)/i.test(String(u));
  }

  const origFetch = window.fetch;
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const resp = await origFetch.apply(this, arguments);
    if (isConfigUrl(url)) {
      try {
        const text = await resp.clone().text();
        const parsed = scrubAds(JSON.parse(text));
        if (parsed) {
          return new Response(JSON.stringify(parsed), {
            status: resp.status, statusText: resp.statusText, headers: resp.headers,
          });
        }
      } catch (e) { /* fallback: trả response gốc */ }
    }
    return resp;
  };

  // Hook XMLHttpRequest (phòng khi site dùng axios)
  const origOpenXhr = XMLHttpRequest.prototype.open;
  const origSendXhr = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__antiAdsUrl = String(url || '');
    return origOpenXhr.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (isConfigUrl(this.__antiAdsUrl)) {
      this.addEventListener('readystatechange', function () {
        if (this.readyState === 4) {
          try {
            const parsed = scrubAds(JSON.parse(this.responseText));
            Object.defineProperty(this, 'responseText', { value: JSON.stringify(parsed) });
          } catch (e) { /* ignore */ }
        }
      });
    }
    return origSendXhr.apply(this, arguments);
  };

  // ---------- Lớp 2: chặn window.open ----------
  window.open = function (url) {
    console.log(TAG, 'Chặn window.open ->', String(url || '').slice(0, 120));
    return null;
  };

  // ---------- Lớp 3: chặn click vào link quảng cáo ----------
  document.addEventListener('click', function (e) {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (a && isAdUrl(a.href)) {
      console.log(TAG, 'Chặn click link quảng cáo ->', a.href.slice(0, 120));
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  // ---------- Lớp 4: đầu độc key cooldown popunder ----------
  function poison() {
    try { localStorage.setItem('_usr_pref_set_ZGVmYXVs', FAR_FUTURE); } catch (e) { /* ignore */ }
  }
  poison();
  setInterval(poison, 10000);

  // ---------- Lớp 5: gỡ phần tử quảng cáo còn sót ----------
  function sweep() {
    try {
      document.querySelectorAll('a[href]').forEach(a => {
        if (isAdUrl(a.href)) {
          // Gỡ cả khung chứa nếu nó chỉ có ảnh quảng cáo
          const host = a.parentElement && a.parentElement.tagName !== 'BODY' ? a.parentElement : a;
          host.remove();
        }
      });
    } catch (e) { /* ignore */ }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { sweep(); setInterval(sweep, 2000); });
  } else {
    sweep();
    setInterval(sweep, 2000);
  }
})();