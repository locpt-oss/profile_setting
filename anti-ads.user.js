// ==UserScript==
// @name         Anti-Ads Pack
// @namespace    local
// @version      1.2
// @description  Chặn popunder + ẩn banner/popup quảng cáo trên các trang phim (chophim, mamphim, ...). Gộp chung từ chophim-anti-popunder + mamphim-anti-ads.
// @match        https://chophim.skin/*
// @match        https://*.chophim.skin/*
// @match        https://mamphim.space/*
// @match        https://*.mamphim.space/*
// @match        https://onflix.lat/*
// @match        https://*.onflix.lat/*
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
//   },
// và thêm 2 dòng @match https://ten-domain.com/* + https://*.ten-domain.com/* ở trên.
//
// === NGUỒN GỐC (đã xác chứng từ mã nguồn trang) ===
// - chophim.skin (chunk 80a03b1a*.js): popunder throttle key "chophim:popunder-last-shown"
//   (30 phút); banner/popup đọc "chophim:banner-blocked-until", "chophim:popup-ad-dismissed-until"
//   theo kiểu Date.now() < value. Popunder gọi window.open(URL trang) rồi location.assign(tinyurl).
// - mamphim.space (chunk 15k23_1y8am7m.js): popunder cooldown key
//   "_usr_pref_set_<btoa(type).slice(0,8)>" (~60 phút); HẾT cooldown mới
//   window.open(link) rồi location.replace(adUrl) — window.open bị chặn là popunder tự cancel.
//   Banner/popup: khung .sspp-area / .sspp-modal (ẩn bằng AdGuard filter, xem adguard_profile.txt).
// - onflix.lat (chunk 5b17f82f8abdaf26.js):
//   + Popup khi tải trang: key "feature_popup_closed_time", hiện lại sau 2 giờ (72e5 ms).
//   + "FastLink" popunder: listener capture mọi click trên /, /phim, /chu-de;
//     key cooldown theo trang "fast_link_click_time_{home|phim|chu-de}" (12 phút);
//     HẾT cooldown thì window.open(link clicked) + location.href = bit.ly/... CƯỚP TAB
//     (KHÔNG kiểm tra kết quả window.open -> poison key là bắt buộc).
//
// === CHIẾN LƯỢC (4 lớp, áp dụng cho mọi site trong SITES) ===
// 1. Poison key throttle/ẩn banner ra tương lai 10 năm.
// 2. Re-poison trước MỌI click (capture, document-start) — bít cửa sổ tranh chấp.
// 3. Chặn window.open — cả 2 site chỉ dùng nó cho popunder, link thật là thẻ <a>.
// 4. setInterval re-poison phòng thân nếu trang reset key.
(function () {
  'use strict';

  const FAR_FUTURE = String(Date.now() + 10 * 365 * 24 * 3600 * 1000);

  const SITES = {
    'chophim.skin': {
      keys: [
        'chophim:popunder-last-shown',
        'chophim:banner-blocked-until',
        'chophim:popup-ad-dismissed-until',
      ],
      prefixes: [],
      seedTypes: [],
    },
    'mamphim.space': {
      keys: [],
      prefixes: ['_usr_pref_set_'],
      seedTypes: ['default', 'high', 'low', 'video', 'watch', 'main', 'top', 'popup', 'banner'],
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
    },
  };

  // Find config cho hostname hiện tại (bỏ www., cho phép subdomain)
  const host = location.hostname.replace(/^www\./, '');
  const cfg = Object.keys(SITES).find(
    d => host === d || host.endsWith('.' + d)
  );

  function poison() {
    if (!cfg) return;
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
    } catch (e) { /* ignore */ }
  }

  if (!cfg) return; // site chưa cấu hình -> không làm gì

  // Lớp 1 + seed
  poison();
  // Lớp 2: re-poison trước mọi click
  document.addEventListener('click', poison, true);
  // Lớp 4: phòng thân định kỳ
  setInterval(poison, 5000);

  // Lớp 3: chặn window.open
  window.open = function (url) {
    console.log('[Anti-Ads Pack] Chặn window.open ->', String(url || '').slice(0, 120) || '(empty)');
    return null;
  };
})();