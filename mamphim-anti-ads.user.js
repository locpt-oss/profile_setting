// ==UserScript==
// @name         Mamphim Anti-Ads
// @namespace    local
// @version      1.0
// @description  Chặn popunder (cướp tab) của mamphim.space — poison key cooldown + chặn window.open
// @match        https://mamphim.space/*
// @match        https://*.mamphim.space/*
// @updateURL    https://raw.githubusercontent.com/locpt-oss/profile_setting/main/mamphim-anti-ads.user.js
// @downloadURL  https://raw.githubusercontent.com/locpt-oss/profile_setting/main/mamphim-anti-ads.user.js
// @run-at       document-start
// @grant        none
// ==/UserScript==
//
// Xác chứng từ mã nguồn trang (chunk 15k23_1y8am7m.js, 21/12/2026):
// - Popunder: listener capture kiểm tra key "_usr_pref_set_<btoa(type).slice(0,8)>"
//   (type mặc định "default" -> key "_usr_pref_set_ZGVmYXVs"), cooldown ~60 phút.
//   Hết cooldown thì: window.open(link đã click, "_blank"); nếu THÀNH CÔNG mới
//   location.replace(adUrl) sau 50ms -> CƯỚP TAB. window.open bị chặn thì
//   popunder tự reset, không làm gì.
// - Banner/popup: khung .sspp-area / .sspp-modal (ẩn bằng AdGuard filter).
//
// Chiến lược: poison mọi key _usr_pref_set_* ra tương lai 10 năm
// (handler kiểm tra (Date.now()-stored)/6e4 >= cooldown -> luôn false)
// + chặn window.open làm lớp phòng thân thứ hai.
(function () {
  'use strict';

  const FAR_FUTURE = String(Date.now() + 10 * 365 * 24 * 3600 * 1000);
  const PREFIX = '_usr_pref_set_';

  // Các type quảng cáo thường dùng -> tính sẵn key (btoa(type).slice(0,8))
  const COMMON_TYPES = ['default', 'high', 'low', 'video', 'watch', 'main', 'top', 'popup', 'banner'];

  function commonKeys() {
    const keys = [];
    try {
      for (const t of COMMON_TYPES) keys.push(PREFIX + btoa(t).slice(0, 8));
    } catch (e) { keys.push(PREFIX + 'ZGVmYXVs'); } // fallback: type "default"
    return keys;
  }

  function poison() {
    try {
      // 1. Pre-seed các key type phổ biến
      for (const k of commonKeys()) localStorage.setItem(k, FAR_FUTURE);
      // 2. Quét mọi key _usr_pref_set_* đã tồn tại (type lạ) và đẩy ra tương lai
      const toFix = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PREFIX)) toFix.push(k);
      }
      for (const k of toFix) localStorage.setItem(k, FAR_FUTURE);
    } catch (e) { /* ignore */ }
  }

  poison();
  // Re-poison trước mọi click (capture, chạy trước handler của trang)
  document.addEventListener('click', poison, true);
  // Phòng thân định kỳ nếu trang reset key
  setInterval(poison, 5000);

  // Lớp phòng thân: chặn window.open — popunder của trang chỉ bắn tiếp
  // nếu window.open trả về truthy; chặn là nó tự cancel.
  // Link bình thường của trang là thẻ <a> nên không bị ảnh hưởng.
  window.open = function (url) {
    console.log('[Mamphim Anti-Ads] Chặn window.open ->', String(url || '').slice(0, 120) || '(empty)');
    return null;
  };
})();