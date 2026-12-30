/* Nhật ký dùng web (bố yêu cầu 27/12/2026): đếm phút, lượt mở, nút bấm từng trang và ghi kết quả làm bài.
 * crypto.js nạp tệp này ở mọi trang; máy tự động (navigator.webdriver) không ghi, trừ khi đặt kd.nk.test=1.
 * Khoá: nk:d:<ai>:<ngày>:<máy> = "tên=số|…" (bộ đếm), nk:s:… = "HH:MM~loại~…|…" (từng lần làm bài).
 * kd-sync.js đồng bộ 14 ngày gần nhất; nhat_ky_dung.py chép ra CSV mỗi 17:50.
 * Ghi bằng L[k]=v để không gọi setItem của kd-sync: khỏi đẩy máy chủ thêm lượt nào, đi nhờ lượt đồng bộ kế tiếp. */
(function () {
  'use strict';
  if (window.kdNhatKyXa) return;
  const L = localStorage, GIU = 14, NHIP = 5, TRAN = {d: 1500, s: 2500};
  const ngay = t => new Date(t + 252e5).toISOString().slice(0, 10), gio = () => new Date(Date.now() + 252e5).toISOString().slice(11, 16);
  const sach = v => String(v ?? '').replace(/[|=~]/g, ' ').slice(0, 60);
  let may; try { may = L['kd.gt.may'] || (L['kd.gt.may'] = Math.random().toString(36).slice(2, 8)); } catch { return; }
  const duong = location.pathname.replace(/^\/kids-daily(?=\/)/, '').split('/').filter(x => x && x !== 'index.html');
  const TRANG = !duong.length ? 'cua' : duong[0] === 'speaking' && duong[1] === 'r' ? 'ket-qua-noi' : duong[0] === 'speaking' && duong[1] === 'admin' ? 'vi' : duong[0].replace('.html', '');
  // Máy của bố mẹ mở trang con thì tính cho bố mẹ, để số liệu của Tùng không lẫn lượt bố mẹ xem thử.
  function ai() {
    if (TRANG === 'bach') return 'bach';
    if (TRANG === 'giai-tri') { let c; try { c = S.con; } catch {} if ((c || new URLSearchParams(location.search).get('con')) === 'bach') return 'bach'; }
    return TRANG === 'bo-me' || TRANG === 'vi' || L['kd.trang'] === 'bo-me' ? 'bome' : 'tung';
  }
  let dem = {}, sk = [], cham = Date.now();
  function xa() {
    try {
      const duoi = ':' + ai() + ':' + ngay(Date.now()) + ':' + may;
      if (Object.keys(dem).length) {
        const k = 'nk:d' + duoi, o = Object.fromEntries((L[k] || '').split('|').filter(Boolean).map(x => { const i = x.lastIndexOf('='); return [x.slice(0, i), +x.slice(i + 1) || 0]; }));
        const gop = () => Object.entries(o).map(x => x.join('=')).join('|');
        for (const [t, n] of Object.entries(dem)) { const moi = !(t in o); o[t] = (o[t] || 0) + n; if (moi && gop().length > TRAN.d) delete o[t]; }
        L[k] = gop(); dem = {};
      }
      if (sk.length) {
        const k = 'nk:s' + duoi; let s = L[k] || '';
        for (const x of sk) if (s.length + x.length < TRAN.s) s += (s ? '|' : '') + x;
        L[k] = s; sk = [];
      }
    } catch {}
  }
  window.kdDem = (ten, n = 1) => { ten = sach(ten); dem[ten] = (dem[ten] || 0) + n; };
  window.kdLog = (loai, ...x) => { sk.push([gio(), loai, ...x].map(sach).join('~')); xa(); };
  for (const [t, x] of window.kdCho || []) window[t](...x);
  // Khoá quá hạn: kd-sync đã thôi đồng bộ, dọn nốt trên máy.
  try { const cu = ngay(Date.now() - GIU * 864e5); for (const k of Object.keys(L)) { const m = /^nk:[ds]:\w+:(\d{4}-\d\d-\d\d):/.exec(k); if (m && m[1] < cu) L.removeItem(k); } } catch {}

  kdDem('m.' + TRANG);
  const chay = () => [...document.querySelectorAll('audio,video')].some(e => !e.paused && !e.ended && !(e.muted && e.loop));
  // Chỉ tính phút khi màn đang mở và có chạm trong 2 phút, hoặc đang phát tiếng.
  setInterval(() => { if (document.hidden) return; const p = chay(); if (p) kdDem('p.' + TRANG, NHIP); if (p || Date.now() - cham < 12e4) kdDem('t.' + TRANG, NHIP); }, NHIP * 1000);
  setInterval(xa, 30000);
  const BO = new Set(['chon', 'go', 'tnso', 'cau', 'toi', 'diem', 'quan', 'o_']);      // bấm trả lời, sang câu: không nói lên gì
  const CO_GIA_TRI = new Set(['o', 'man', 'mon', 'bai', 'xong', 'lt', 'be', 'loc']);    // nút chuyển mục: ghi cả mục nào
  const NHAN = ['bo', 'tab', 'speakingTab', 'mission', 'sach', 'ca', 'phan', 'mode', 'lang'];
  document.addEventListener('pointerdown', () => { cham = Date.now(); }, true);
  document.addEventListener('keydown', () => { cham = Date.now(); }, true);
  document.addEventListener('click', e => {
    cham = Date.now(); const b = e.target.closest?.('a[href],button,summary'); if (!b || b.disabled) return;
    let t = '';
    if (b.matches('a')) { const u = new URL(b.href, location.href); if (!/^http/.test(u.protocol)) return; t = u.host !== location.host ? '↗' + u.host.replace(/^www\./, '') : '→' + (u.pathname.replace(/^\/kids-daily(?=\/)/, '').split('/').filter(Boolean)[0] || 'cua'); }
    else if (b.dataset.a) { const a = b.dataset.a, v = b.dataset.v || ''; if (BO.has(a)) return; t = a + (CO_GIA_TRI.has(a) && v && !/^kd:/.test(v) ? ':' + v.slice(0, 24) : ''); }
    else { const n = NHAN.find(x => b.dataset[x] !== undefined); t = n ? n + ':' + b.dataset[n].slice(0, 24) : b.id; }
    if (t) { kdDem('c.' + TRANG + '.' + t); if (b.matches('a')) xa(); }
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) xa(); });
  addEventListener('pagehide', xa);
  window.kdNhatKyXa = xa;
})();
