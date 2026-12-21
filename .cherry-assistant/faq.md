# FAQ

### Q: Làm sao chặn popunder/quảng cáo trên trang web phim (kiểu chophim/mamphim) dùng key localStorage throttle?
**A:** Các site này quản lý popunder bằng key localStorage (chophim: `chophim:popunder-last-shown`, mamphim: `_usr_pref_set_<btoa(type).slice(0,8)>`), kiểm tra `Date.now() - stored < cooldown` trước khi bắn. Cách chặn: userscript chạy ở `document-start` ghi key đó ra **tương lai 10 năm** → điều kiện cooldown luôn sai → handler return sớm.

Các bước tổng quát:
1. DevTools → Sources, grep chunk JS chứa `popunder`/`window.open`/`localStorage`.
2. Xác định tên key + công thức throttle + điều kiện loại trừ (selector exempt).
3. Userscript: `localStorage.setItem(key, String(Date.now() + 10*365*24*3600*1000))` cho mọi key liên quan (mamphim: quét prefix `_usr_pref_set_`).
4. Re-poison theo từng click (capture listener ở document-start) bít cửa sổ tranh chấp.
5. Chặn `window.open` làm lớp phòng thân (mamphim: popunder chỉ cướp tab nếu `window.open` trả truthy → chặn là nó tự cancel).
6. Banner/popup: filter cosmetic (`.sspp-area`, `.adscatfish-*`, `.sspp-modal`) + chặn domain đích quảng cáo.

- **关键词**: popunder, localStorage, userscript, quảng cáo, mamphim, chophim, adguard
- **Liên quan**: `chophim-anti-popunder.user.js`, `mamphim-anti-ads.user.js`, `adguard_profile.txt`, workflow `watch-chophim-domain.yml`
- **Phiên bản**: v1.0 | **Ngày ghi**: 2026-12-21
---