(function () {
  "use strict";

  window.KD = window.KD || {};

  const MAGIC = "KDLY";
  const PW_KEY = "kd.key.v7";
  // Địa chỉ Apps Script cấp khoá; build.tep_crypto điền khi site đã chuyển sang khoá dài. Để nguyên thì mật khẩu gõ tay chính là khoá như cũ.
  const MAY_CHU = "https://script.google.com/macros/s/AKfycbw7KjHzpH0xYE_cqC6U3juicbyrL6CcI59sF-JVWIWDtAlMKj7MZSAd3OlBuJY5cz0irA/exec";
  const DAI = 24, HOI_LAI = 5000, CHO_TOI_DA = 15 * 60e3, NHIP_NHAT_KY = 30 * 60e3;
  let activeSalt, activeIterations;

  class BadPasswordError extends Error {
    constructor(message = "Sai mật khẩu") {
      super(message);
      this.name = "BadPasswordError";
    }
  }

  class BadFormatError extends Error {
    constructor(message = "Định dạng không hợp lệ") {
      super(message);
      this.name = "BadFormatError";
    }
  }

  const keyCache = new Map();
  const inFlight = new Map();

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  async function deriveKey(password, salt, iterations) {
    const cacheKey = arrayBufferToBase64(salt) + ":" + iterations + ":" + password;
    const cached = keyCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const encoder = new TextEncoder();
    const passwordKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );

    const key = await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: salt,
        iterations: iterations,
      },
      passwordKey,
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt", "decrypt"]
    );

    keyCache.set(cacheKey, key);
    return key;
  }

  function base64ToBytes(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  /* Decryption accepts a password or an already-derived AES key.
   * The lock screen chooses localStorage (remember) or sessionStorage (default). */
  function isCryptoKey(value) {
    return !!value &&
      typeof value === "object" &&
      typeof value.type === "string" &&
      typeof value.algorithm === "object";
  }

  async function resolveKey(secret, salt, iterations) {
    if (isCryptoKey(secret)) {
      return secret;
    }
    return deriveKey(secret, salt, iterations);
  }

  /** The key for this site, given the salt and iteration count the manifest publishes. */
  async function keyFor(password, saltBase64, iterations) {
    return deriveKey(password, base64ToBytes(saltBase64), iterations);
  }

  async function decryptBuffer(buffer, password) {
    if (!(buffer instanceof ArrayBuffer)) {
      throw new BadFormatError("Dữ liệu đầu vào không hợp lệ.");
    }

    const view = new DataView(buffer);
    const magicBytes = new Uint8Array(buffer, 0, 4);
    const magic = new TextDecoder().decode(magicBytes);

    if (magic !== MAGIC) {
      throw new BadFormatError("Tệp tin không đúng định dạng kids-daily.");
    }

    const version = view.getUint8(4);
    if (version !== 1) {
      throw new BadFormatError("Phiên bản mã hóa không được hỗ trợ.");
    }

    const iterations = view.getUint32(5, false);
    const salt = new Uint8Array(buffer, 9, 16);
    const iv = new Uint8Array(buffer, 25, 12);
    const ciphertext = new Uint8Array(buffer, 37);

    const key = await resolveKey(password, salt, iterations);

    let plaintext;
    try {
      plaintext = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv },
        key,
        ciphertext
      );
    } catch (err) {
      throw new BadPasswordError("Sai mật khẩu");
    }

    if (typeof DecompressionStream === "undefined") {
      throw new BadFormatError(
        "Trình duyệt của bạn quá cũ. Vui lòng sử dụng Chrome, Edge, Firefox hoặc Safari phiên bản mới hơn."
      );
    }

    const ds = new DecompressionStream("deflate");
    const stream = new Response(new Blob([plaintext])).body.pipeThrough(ds);
    const inflated = await new Response(stream).arrayBuffer();
    const text = new TextDecoder().decode(inflated);

    activeSalt = salt; activeIterations = iterations;
    return JSON.parse(text);
  }

  async function fetchJson(url, password) {
    const isIndexEnc = url.includes("/idx/") && url.endsWith(".enc");
    const fetchOptions = isIndexEnc ? { cache: "no-store" } : {};
    const existing = inFlight.get(url);

    if (existing) {
      return existing;
    }

    const promise = (async () => {
      try {
        const response = await fetch(url, fetchOptions);
        if (!response.ok) {
          throw new BadFormatError("Không thể tải dữ liệu: " + response.status);
        }
        const buffer = await response.arrayBuffer();
        return await decryptBuffer(buffer, password);
      } finally {
        inFlight.delete(url);
      }
    })();

    inFlight.set(url, promise);
    return promise;
  }

  // Mỗi khoá một chỗ nhớ: không tên = khoá chung của site, 'bo-me' = khoá riêng của trang bố mẹ.
  const cho = (ten) => (ten ? "kd.key." + ten : PW_KEY);

  async function savePassword(secret, remember = false, buffer, ten) {
    const salt = buffer ? new Uint8Array(buffer,9,16) : activeSalt;
    const iterations = buffer ? new DataView(buffer).getUint32(5,false) : activeIterations;
    const key = await resolveKey(secret,salt,iterations);
    const raw = arrayBufferToBase64(await crypto.subtle.exportKey('raw',key));
    clearPassword(ten || "");
    if (!ten) rawChung = raw;
    activeSalt=salt; activeIterations=iterations;
    try { (remember ? localStorage : sessionStorage).setItem(cho(ten),JSON.stringify({raw,salt:arrayBufferToBase64(salt),iterations})); } catch(e) {}
  }
  async function loadPassword(ten) {
    for (const name of ['localStorage','sessionStorage']) {
      try {
        window[name].removeItem('kd.pw');
        const value=JSON.parse(window[name].getItem(cho(ten)));
        if(value) {
          activeSalt=base64ToBytes(value.salt); activeIterations=value.iterations;
          return await crypto.subtle.importKey('raw',base64ToBytes(value.raw),{name:'AES-GCM'},true,['encrypt','decrypt']);
        }
      } catch(e) {}
    }
    return null;
  }
  function isRemembered(ten) {
    try { return localStorage.getItem(cho(ten)) !== null; } catch (err) { return false; }
  }
  /** Không tham số: quên mọi khoá trên máy. Có tên ('' = khoá chung): chỉ quên khoá đó. */
  function clearPassword(ten) {
    if (!ten) rawChung = "";
    for (const name of ['localStorage', 'sessionStorage']) {
      for (const k of ten === undefined ? [PW_KEY, cho('bo-me'), 'kd.pw'] : [cho(ten), 'kd.pw']) {
        try { window[name].removeItem(k); } catch (err) {}
      }
    }
    keyCache.clear();
  }

  /* ---- Duyệt thiết bị (27/12/2026): máy chủ chỉ trả khoá cho máy bố đã duyệt trên Telegram ---- */
  const mayChu = () => (/^https:/.test(MAY_CHU) ? MAY_CHU : "");
  const fetchGoc = window.fetch;

  /* Mã truy cập (28/12/2026): máy chủ chỉ nhận yêu cầu kèm SHA-256("kd-api:" + khoá chung đã dẫn xuất). Gắn ở đây cho mọi trang,
   * trong thân yêu cầu chứ không trên địa chỉ. Khoá lấy trong bộ nhớ trước, vì máy chặn lưu trữ vẫn phải chạy được trong phiên đó. */
  let rawChung = "";
  async function maTruyCap() {
    let raw = rawChung;
    for (const name of ["localStorage", "sessionStorage"]) {
      if (raw) break;
      try { raw = JSON.parse(window[name].getItem(PW_KEY)).raw; } catch (e) {}
    }
    if (!raw) return "";
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("kd-api:" + raw));
    return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
  }
  if (mayChu()) window.fetch = async function (url, o) {
    if (String(url) === mayChu() && o && typeof o.body === "string" && o.body[0] === "{") {
      const ma = await maTruyCap();
      if (ma) o = { ...o, body: '{"ma":"' + ma + '",' + o.body.slice(1) }; // chèn chuỗi: khúc ghi âm tới 12 MB, không phân tích lại
    }
    return fetchGoc.call(window, url, o);
  };
  const nghi = (ms) => new Promise((r) => setTimeout(r, ms));
  let idTam, khoaChungNhan, luotMo = 0, ipCho;

  /** Id của máy có giá trị như mật khẩu (máy đã duyệt + mật khẩu = khoá): chỉ gửi cho máy chủ, không hiện ra đâu. */
  function idMay() {
    const moi = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    try {
      const cu = localStorage.getItem("kd.may");
      if (/^[0-9a-f]{32}$/.test(cu || "")) return cu;
      idTam = idTam || moi();
      localStorage.setItem("kd.may", idTam);
    } catch (e) { idTam = idTam || moi(); }
    return idTam;
  }

  function trangNay() {
    const d = location.pathname.replace(/^\/kids-daily(?=\/)/, "").split("/").filter((x) => x && x !== "index.html");
    return d[0] === "speaking" && d[1] === "admin" ? "vi" : (d[0] || "cua").replace(".html", "");
  }

  async function goiHan(url, options, ms) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetchGoc.call(window, url, { ...options, signal: ctl.signal }); // khoa, may_mo không cần mã
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.text();
    } finally { clearTimeout(t); }
  }

  const goiMayChu = async (body) => JSON.parse(await goiHan(mayChu(), { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body) }, 30000));
  /** Chỉ để bố xem, không dùng để quyết định; hỏng thì để trống. */
  const ipNay = () => (ipCho = ipCho || goiHan("https://api.ipify.org", {}, 3000).then((s) => s.trim().slice(0, 45)).catch(() => ""));

  /* ---- Hộp chờ duyệt (28/12/2026, bố: thông báo cần nổi hơn, ghi rõ IP và thiết bị) ---- */
  function thongTinMay(ua) {
    const cham = navigator.maxTouchPoints || 0, v = (re) => ((ua.match(re) || [])[1] || "").replace(/_/g, ".");
    const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && cham > 0);
    const may = ipad ? "iPad" : /iPhone/.test(ua) ? "iPhone" : /Android/.test(ua) ? (/Mobile/.test(ua) ? "Điện thoại Android" : "Máy tính bảng Android")
      : /Windows/.test(ua) ? "Máy tính Windows (PC)" : /Macintosh/.test(ua) ? "Máy Mac" : /Linux/.test(ua) ? "Máy Linux" : "Máy lạ";
    const he = /Windows NT 10/.test(ua) ? "Windows 10/11" : /Android/.test(ua) ? "Android " + v(/Android ([\d.]+)/)
      : /iPhone|iPad/.test(ua) ? "iOS " + v(/OS ([\d_]+)/) : ipad ? "iPadOS" : /Mac OS X/.test(ua) ? "macOS" : "";
    const web = [["Zalo", /Zalo/], ["Facebook", /FBAN|FBAV/], ["Cốc Cốc", /coc_coc_browser\/(\d+)/], ["Edge", /Edg(?:A|iOS)?\/(\d+)/], ["Chrome", /(?:Chrome|CriOS)\/(\d+)/],
      ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/], ["Safari", /Version\/(\d+)/]].find(([, re]) => re.test(ua));
    return { may, he: [he, web ? (web[0] + " " + (v(web[1]) || "")).trim() : ""].filter(Boolean).join(" · ") };
  }

  function anKhung() {
    const e = document.getElementById("kd-cho");
    if (e) e.remove();
  }

  async function hienKhung(goi) {
    const ma = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("kd-may:" + goi.may)); // cùng cách tính với Code.gs
    if (document.getElementById("kd-cho")) return;
    const tao = (the, css, chu) => { const e = document.createElement(the); e.style.cssText = css; if (chu) e.textContent = chu; return e; };
    const nen = tao("div", "position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.82);display:flex;overflow:auto;padding:16px;box-sizing:border-box");
    const hop = tao("div", "margin:auto;width:100%;max-width:440px;box-sizing:border-box;background:#fff;color:#111827;border:5px solid #f59e0b;border-radius:18px;padding:22px 20px;text-align:center;font:16px/1.45 system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.45)");
    nen.id = "kd-cho";
    nen.setAttribute("role", "alertdialog");
    nen.setAttribute("aria-label", "Đang chờ bố duyệt máy này");
    const gio = tao("div", "font-size:54px;line-height:1.1", "⏳");
    if (gio.animate) gio.animate([{ transform: "scale(1)" }, { transform: "scale(1.2)" }, { transform: "scale(1)" }], { duration: 1600, iterations: Infinity });
    const bang = tao("dl", "display:grid;grid-template-columns:auto 1fr;gap:6px 12px;margin:16px 0 0;padding:14px;background:#fef3c7;border-radius:12px;text-align:left;font-size:15px");
    const t = thongTinMay(goi.ua), sau = new Uint8Array(ma, 0, 3);
    for (const [ten, chu] of [["Máy", t.may], ["Hệ thống", t.he], ["Màn hình", screen.width + " × " + screen.height], ["Địa chỉ IP", goi.ip || "không rõ"],
      ["Mã máy", Array.from(sau, (x) => x.toString(16).padStart(2, "0")).join("")], ["Xin lúc", new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })]]) {
      bang.append(tao("dt", "color:#78350f", ten), tao("dd", "margin:0;font-weight:600;overflow-wrap:anywhere", chu));
    }
    hop.append(gio, tao("div", "font-size:23px;font-weight:800;margin:8px 0 6px", "Đang chờ bố duyệt máy này"),
      tao("div", "font-size:17px", "Để yên trang này, duyệt xong trang tự mở."), bang);
    nen.append(hop);
    document.body.append(nen);
  }

  function baoLoi(chu) {
    const e = new Error(chu);
    e.thongBao = chu;
    return e;
  }

  /** Nhật ký mở trang bằng khoá đã nhớ: không chặn trang, tối đa 1 lần mỗi trang mỗi 30 phút; máy tự động không ghi. */
  function ghiMo(trang) {
    const k = "kd.mo." + trang;
    try {
      if (navigator.webdriver && localStorage.getItem("kd.nk.test") !== "1") return;
      if (Date.now() - (Number(localStorage.getItem(k)) || 0) < NHIP_NHAT_KY) return;
      localStorage.setItem(k, String(Date.now()));
    } catch (e) { return; }
    ipNay().then((ip) => goiMayChu({ a: "may_mo", may: idMay(), trang, ua: navigator.userAgent, ip })).then((x) => {
      if (x && x.tu_choi) { clearPassword(); location.reload(); }
    }).catch(() => { try { localStorage.removeItem(k); } catch (e) {} });
  }

  /** Đổi thứ người dùng gõ (hoặc khoá máy đã nhớ) thành khoá giải mã trang. Lỗi có .thongBao là câu hiện được cho người dùng. */
  async function moKhoa(chuoi, { trang = trangNay(), bao } = {}) {
    if (!mayChu()) return chuoi;
    if (typeof chuoi !== "string") { ghiMo(trang); return chuoi; }
    chuoi = chuoi.trim();
    if (chuoi.length >= DAI) return chuoi;
    bao = bao || ((t) => { const e = document.getElementById("error"); if (e) e.textContent = t; });
    const luot = ++luotMo, het = Date.now() + CHO_TOI_DA;
    bao("Đang mở…");
    const goi = { a: "khoa", may: idMay(), mk: chuoi, trang, ua: navigator.userAgent, ip: await ipNay(),
      man_hinh: screen.width + "x" + screen.height + " x" + devicePixelRatio + " cham " + (navigator.maxTouchPoints || 0)
        + " " + (navigator.language || "") + " " + (Intl.DateTimeFormat().resolvedOptions().timeZone || "") };
    let dangCho = false, hong = 0;
    anKhung();
    try { for (;;) {
      const x = await goiMayChu(goi).catch(() => null);
      if (luot !== luotMo) return new Promise(() => {}); // đã bấm Mở lần nữa: lượt này thôi
      if (x && x.ok && typeof x.khoa === "string") {
        bao("");
        khoaChungNhan = x.khoa;
        if (trang !== "bo-me") return x.khoa;
        if (typeof x.khoa_bome === "string") return x.khoa_bome;
        throw baoLoi("Máy chủ chưa trả khoá của trang bố mẹ.");
      }
      if (x && x.tu_choi) throw baoLoi("Bố đã từ chối máy này nên không mở được.");
      if (x && x.err) throw baoLoi(x.err);
      if (x && x.cho_duyet) { dangCho = true; bao("Đang chờ bố duyệt máy này trên Telegram. Để yên trang này, duyệt xong trang tự mở."); await hienKhung(goi); }
      else if (!dangCho && ++hong >= 4) throw baoLoi("Không gọi được máy chủ. Kiểm tra mạng rồi bấm Mở lại.");
      if (Date.now() > het) throw baoLoi("Bố chưa duyệt máy này. Khi bố duyệt xong, bấm Mở lại.");
      await nghi(dangCho ? HOI_LAI : 1500);
    } } finally { if (luot === luotMo) anKhung(); }
  }

  async function encryptFeedback(payload, password, options = {}) {
    if (!password) throw new BadPasswordError();
    const salt = isCryptoKey(password) ? activeSalt : (options.salt || crypto.getRandomValues(new Uint8Array(16)));
    const iv = options.iv || crypto.getRandomValues(new Uint8Array(12));
    const key = await resolveKey(password, salt, 600000);
    const blob = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key,
      new TextEncoder().encode(JSON.stringify(payload)));
    return {v:1, day:payload.day, blob:arrayBufferToBase64(blob),
      salt:arrayBufferToBase64(salt), iv:arrayBufferToBase64(iv)};
  }

  window.KD.crypto = {
    async decryptFeedback(payload, password) {
      const key = await resolveKey(password, base64ToBytes(payload.salt), 600000);
      const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:base64ToBytes(payload.iv)},key,base64ToBytes(payload.blob));
      return JSON.parse(new TextDecoder().decode(plain));
    },
    encryptFeedback,
    MAGIC,
    decryptBuffer,
    fetchJson,
    keyFor,
    isCryptoKey,
    isRemembered,
    savePassword,
    loadPassword,
    clearPassword,
    moKhoa,
    khoaChung: () => khoaChungNhan,
    BadPasswordError,
    BadFormatError,
  };
})();

/* PDF ANS nằm trên repo công khai nên chỉ đăng bản mã hoá <tên>.pdf.bin (KDPF, khoá chung của trang).
 * Link cũ vẫn trỏ tới .pdf: bấm vào thì tải bản .bin, giải mã rồi mở. */
(function () {
  'use strict';
  if (typeof document === 'undefined' || !document.addEventListener) return; // sheet_sync.py và test nạp tệp này trong Node
  const LA_ANS = /\/ans\/[^?#]+\.pdf$/;
  function bao(chu, url, ten) {
    document.getElementById('kd-pdf')?.remove();
    const d = document.createElement('div');
    d.id = 'kd-pdf'; d.setAttribute('role', 'status');
    d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:99;max-width:560px;margin:auto;padding:14px 16px;border-radius:16px;background:#17324a;color:#fff;font:600 17px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px #0005';
    d.append(chu);
    if (url) {
      const a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.textContent = 'Mở ' + ten;
      a.style.cssText = 'display:block;margin-top:10px;padding:12px;border-radius:12px;background:#fff;color:#17324a;text-align:center;text-decoration:none';
      a.addEventListener('click', () => setTimeout(() => d.remove(), 300));
      d.append(a);
    }
    document.body.append(d);
    return d;
  }
  async function giaiMa(url) {
    const key = window.__kdSecret && typeof window.__kdSecret !== 'string' ? window.__kdSecret : await window.KD.crypto.loadPassword();
    if (!key) throw Error('Chưa mở khoá trang. Tải lại trang rồi nhập mật khẩu.');
    const r = await fetch(url + '.bin').catch(() => { throw Error('Không tải được tệp. Kiểm tra mạng rồi bấm lại.'); });
    if (!r.ok) throw Error('Không tải được tệp (lỗi ' + r.status + ').');
    const buf = await r.arrayBuffer();
    if (buf.byteLength < 53 || new TextDecoder().decode(new Uint8Array(buf, 0, 4)) !== 'KDPF') throw Error('Tệp không đúng định dạng.');
    return crypto.subtle.decrypt({name: 'AES-GCM', iv: new Uint8Array(buf, 25, 12)}, key, buf.slice(37))
      .catch(() => { throw Error('Không giải mã được tệp. Tải lại trang rồi nhập mật khẩu.'); });
  }
  document.addEventListener('click', async e => {
    const a = e.target.closest?.('a[href]');
    if (!a || !LA_ANS.test(new URL(a.href, location.href).pathname)) return;
    e.preventDefault();
    const url = a.href.replace(/[?#].*$/, ''), ten = decodeURIComponent(url.split('/').pop());
    const win = window.open('', '_blank'); // mở ngay trong lượt chạm, mở sau khi tải xong thì Safari chặn
    const d = bao('Đang mở ' + ten + '…');
    try {
      const u = URL.createObjectURL(new Blob([await giaiMa(url)], {type: 'application/pdf'}));
      setTimeout(() => URL.revokeObjectURL(u), 6e5);
      if (win && !win.closed) { win.location.href = u; d.remove(); } else bao('Đã tải xong.', u, ten);
    } catch (x) { if (win && !win.closed) win.close(); const b = bao(x.message); setTimeout(() => b.remove(), 6000); }
  });
})();

/* Không cho phóng to trang (bố yêu cầu 27/12/2026). Safari trên iPad bỏ qua user-scalable=no
 * nên phải chặn cả cử chỉ hai ngón và chạm đúp. Trang in A4 vẫn phóng được để xem trước khi in. */
(function () {
  'use strict';
  if (typeof document === 'undefined' || !document.addEventListener) return; // sheet_sync.py và test nạp tệp này trong Node
  if (/\/in-a4\.html$/.test(location.pathname)) return;
  const m = document.querySelector('meta[name=viewport]');
  if (m && !/user-scalable/.test(m.content)) m.content += ',maximum-scale=1,user-scalable=no';
  const s = document.createElement('style');
  s.textContent = 'html,body{touch-action:pan-x pan-y}button,a,input,select,textarea,label,summary,iframe,video{touch-action:pan-x pan-y}';
  document.head.append(s);
  const chan = e => { if (e.cancelable) e.preventDefault(); };
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, chan, {passive: false});
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) chan(e); }, {passive: false});
  document.addEventListener('dblclick', chan, {passive: false});
  document.addEventListener('wheel', e => { if (e.ctrlKey) chan(e); }, {passive: false});
})();

/* Nhật ký dùng web (27/12/2026): nạp nhat-ky.js ở mọi trang, trừ bản in và máy tự động (test, kiểm trang thật). */
(function () {
  'use strict';
  if (typeof document === 'undefined' || !document.currentScript || !document.currentScript.src || /\/in-a4\.html$/.test(location.pathname)) return;
  try { if (navigator.webdriver && localStorage.getItem('kd.nk.test') !== '1') return; } catch { return; }
  const cho = window.kdCho = []; // lời gọi tới trước khi nhat-ky.js tải xong
  for (const t of ['kdLog', 'kdDem']) window[t] = (...x) => { cho.push([t, x]); };
  const s = document.createElement('script');
  s.src = new URL('nhat-ky.js', document.currentScript.src).href;
  document.head.append(s);
})();
