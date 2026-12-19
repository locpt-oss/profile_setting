// ==UserScript==
// @name         Chophim Anti-Popunder
// @namespace    local
// @version      1.3
// @description  Chặn popunder (tab quảng cáo + điều hướng tinyurl) và ẩn popup/banner quảng cáo của chophim.skin
// @updateURL    https://raw.githubusercontent.com/locpt-oss/profile_setting/main/chophim-anti-popunder.user.js
// @downloadURL  https://raw.githubusercontent.com/locpt-oss/profile_setting/main/chophim-anti-popunder.user.js
// @match        https://chophim.skin/*
// @match        https://*.chophim.skin/*
// @run-at       document-start
// @grant        none
// ==/UserScript==
//
// Lưu ý: nếu trang đổi domain khác (vd chophim.wiki), thêm dòng @match tương tự.
//
// Xác chứng từ mã nguồn trang (chunk 80a03b1a*.js):
// - Popunder: listener capture kiểm tra key "chophim:popunder-last-shown",
//   throttle 30 phút (18e5 ms); kích hoạt thì preventDefault +
//   window.open(URL hiện tại) + location.assign("https://tinyurl.com/2wrb84c7").
// - Banner/popup: đọc "chophim:banner-blocked-until" và
//   "chophim:popup-ad-dismissed-until" theo kiểu Date.now() < value.
//
// Cách hoạt động (4 lớp):
// 1. "Đầu độc" throttle: ghi key chophim:popunder-last-shown ra tương lai 10 năm.
// 2. Re-poison theo từng click (capture, chạy TRƯỚC handler của trang) — bít cửa
//    sổ tranh chấp 5 giây giữa các lần setInterval.
// 3. Ghi đè window.open: chặn mọi lời gọi (trang chỉ dùng window.open cho popunder;
//    link quảng cáo hợp lệ đều là thẻ <a> bình thường).
// 4. Đặt sẵn các key ẩn popup/banner quảng cáo.
(function () {
  'use strict';

  const FAR_FUTURE = String(Date.now() + 10 * 365 * 24 * 3600 * 1000);
  const KEYS = [
    'chophim:popunder-last-shown',
    'chophim:banner-blocked-until',
    'chophim:popup-ad-dismissed-until',
  ];

  function poison() {
    try {
      for (const k of KEYS) localStorage.setItem(k, FAR_FUTURE);
    } catch (e) { /* ignore */ }
  }

  // --- Lớp 1 + 4 ---
  poison();

  // --- Lớp 2: re-poison trước MỌI click (capture, đăng ký ở document-start
  // nên chạy trước handler popunder của trang được đăng ký sau khi hydrate) ---
  document.addEventListener('click', poison, true);
  // Phòng thân: định kỳ re-poison nếu trang reset key về hiện tại
  setInterval(poison, 5000);

  // --- Lớp 3: chặn window.open ---
  // Popunder của trang gọi window.open(URL trang hiện tại) — domain không nằm
  // trong danh sách blacklist, nên chặn TOÀN BỘ window.open trên site này là an toàn
  // (link quảng cáo/banner hợp lệ đều là thẻ <a> bình thường, không bị ảnh hưởng).
  window.open = function (url) {
    const u = String(url || '');
    console.log('[Anti-Popunder] Chặn window.open ->', u.slice(0, 120) || '(empty)');
    return null;
  };
})();