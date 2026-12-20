(function () {
  "use strict";

  window.KD = window.KD || {};

  const MAGIC = "KDLY";
  const PW_KEY = "kd.key.v7";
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

  async function savePassword(secret, remember = false, buffer) {
    const salt = buffer ? new Uint8Array(buffer,9,16) : activeSalt;
    const iterations = buffer ? new DataView(buffer).getUint32(5,false) : activeIterations;
    const key = await resolveKey(secret,salt,iterations);
    const raw = arrayBufferToBase64(await crypto.subtle.exportKey('raw',key));
    clearPassword();
    activeSalt=salt; activeIterations=iterations;
    try { (remember ? localStorage : sessionStorage).setItem(PW_KEY,JSON.stringify({raw,salt:arrayBufferToBase64(salt),iterations})); } catch(e) {}
  }
  async function loadPassword() {
    for (const name of ['localStorage','sessionStorage']) {
      try {
        window[name].removeItem('kd.pw');
        const value=JSON.parse(window[name].getItem(PW_KEY));
        if(value) {
          activeSalt=base64ToBytes(value.salt); activeIterations=value.iterations;
          return await crypto.subtle.importKey('raw',base64ToBytes(value.raw),{name:'AES-GCM'},true,['encrypt','decrypt']);
        }
      } catch(e) {}
    }
    return null;
  }
  function isRemembered() {
    try { return localStorage.getItem(PW_KEY) !== null; } catch (err) { return false; }
  }
  function clearPassword() {
    for (const name of ['localStorage', 'sessionStorage']) {
      try { window[name].removeItem(PW_KEY); window[name].removeItem('kd.pw'); } catch (err) {}
    }
    keyCache.clear();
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
    BadPasswordError,
    BadFormatError,
  };
})();
