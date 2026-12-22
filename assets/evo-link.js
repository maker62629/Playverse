// Playverse Evo link: sends programs to a TI-84 Evo over Web Serial (Chrome/Edge).
// The TI-84 Evo shows up as a USB serial port (VID 0451, PID e018) and talks
// Kermit at 115200 baud. Protocol details ported from TI-84 Evo Tools by
// matthewyang204 (MIT licence): https://github.com/matthewyang204/TI-84-Evo-tools
(function (global) {
  "use strict";

  const MARK = 0x01, EOL = 0x0d, QCTL = 0x23 /* # */, REPT = 0x7e /* ~ */;
  // Exact negotiation parameters TI Connect Evo sends.
  const INIT_PARAMS = new TextEncoder().encode('~0 @-#Y1~."5M');
  const EVO_FILTER = { usbVendorId: 0x0451, usbProductId: 0xe018 };
  const PYTHON_TYPE = 15;

  const toChar = v => (v + 32) & 0xff;
  const fromChar = v => v - 32;
  const ctl = v => v ^ 0x40;
  function checksum1(bytes) {
    let sum = 0;
    for (const b of bytes) sum = (sum + b) & 0xffff;
    return (sum + ((sum & 0xc0) >> 6)) & 0x3f;
  }

  function encodePacket(seq, kind, data) {
    data = data || new Uint8Array(0);
    const k = typeof kind === "string" ? kind.charCodeAt(0) : kind;
    if (data.length > 91) {
      const xlen = data.length + 1;
      const head = [toChar(0), toChar(seq & 0x3f), k, toChar(Math.floor(xlen / 95)), toChar(xlen % 95)];
      head.push(toChar(checksum1(head)));
      const body = [...head, ...data];
      return Uint8Array.from([MARK, ...body, toChar(checksum1(body)), EOL]);
    }
    const body = [toChar(data.length + 3), toChar(seq & 0x3f), k, ...data];
    return Uint8Array.from([MARK, ...body, toChar(checksum1(body)), EOL]);
  }

  function parsePacket(buf) {
    const start = buf.indexOf(MARK);
    if (start < 0 || buf.length < start + 6) return null;
    const len = fromChar(buf[start + 1]);
    if (len !== 0) {
      const end = start + len + 3;
      if (buf.length < end) return null;
      if (buf[end - 1] !== EOL) throw new Error("bad packet (no end marker)");
      if (checksum1(buf.slice(start + 1, end - 2)) !== fromChar(buf[end - 2])) throw new Error("bad packet checksum");
      return { packet: { seq: fromChar(buf[start + 2]), kind: String.fromCharCode(buf[start + 3]), data: buf.slice(start + 4, end - 2) }, used: end };
    }
    if (buf.length < start + 9) return null;
    const xlen = fromChar(buf[start + 4]) * 95 + fromChar(buf[start + 5]);
    const end = start + 7 + xlen + 1;
    if (buf.length < end) return null;
    if (checksum1(buf.slice(start + 1, end - 2)) !== fromChar(buf[end - 2])) throw new Error("bad long packet checksum");
    return { packet: { seq: fromChar(buf[start + 2]), kind: String.fromCharCode(buf[start + 3]), data: buf.slice(start + 7, end - 2) }, used: end };
  }

  function decodeData(enc) {
    const out = [];
    for (let i = 0; i < enc.length; i++) {
      let reps = 1;
      if (enc[i] === REPT) { reps = fromChar(enc[i + 1]); i += 2; }
      let v = enc[i];
      if (v === QCTL) {
        v = enc[++i];
        const low = v & 0x7f;
        if (low === 0x3f || (low >= 0x40 && low <= 0x5f)) v = ctl(v);
      }
      for (let r = 0; r < reps; r++) out.push(v);
    }
    return Uint8Array.from(out);
  }

  function encodeChunks(data, max) {
    const chunks = [];
    let chunk = [];
    for (const v of data) {
      const low = v & 0x7f;
      let e;
      if (low < 0x20 || low === 0x7f) e = [QCTL, ctl(v)];
      else if (v === QCTL || v === REPT) e = [QCTL, v];
      else e = [v];
      if (chunk.length && chunk.length + e.length > max) { chunks.push(Uint8Array.from(chunk)); chunk = []; }
      chunk.push(...e);
    }
    if (chunk.length) chunks.push(Uint8Array.from(chunk));
    return chunks;
  }

  function fileAttributes(size) {
    const len = String(size);
    return Uint8Array.from([...new TextEncoder().encode('""B8'), 0x31, toChar(len.length), ...new TextEncoder().encode(len), 0x40, 0x20]);
  }

  // ---- Evo file container (CBOR) ----
  function cborHead(out, major, n) {
    const p = major << 5;
    if (n < 24) out.push(p | n);
    else if (n < 0x100) out.push(p | 24, n);
    else if (n < 0x10000) out.push(p | 25, n >> 8, n & 0xff);
    else out.push(p | 26, (n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff);
  }
  const cborText = (out, s) => { const b = new TextEncoder().encode(s); cborHead(out, 3, b.length); out.push(...b); };
  const cborBytes = (out, b) => { cborHead(out, 2, b.length); out.push(...b); };

  function validName(name) { return /^[A-Z][A-Z0-9]{0,7}$/.test(name); }
  function nameTokens(name) {
    return [...name].map(c => c >= "A" ? 0xe800 + c.charCodeAt(0) - 65 : 0xe401 + c.charCodeAt(0) - 48);
  }
  const u32 = n => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];

  // Turns Python source into a native Evo Python variable (type 15).
  function pythonToEvo(name, source) {
    name = name.toUpperCase();
    if (!validName(name)) throw new Error("Program name must be 1-8 letters/numbers and start with a letter");
    const src = typeof source === "string" ? new TextEncoder().encode(source) : source;
    if (src.length > 0xffffff) throw new Error("Python program is too large");
    const nameBytes = new TextEncoder().encode(name);
    const prog = [...u32(0x113), ...u32(src.length + nameBytes.length + 18), ...u32(nameBytes.length), ...nameBytes,
      0, src.length & 0xff, (src.length >> 8) & 0xff, (src.length >> 16) & 0xff, 2, ...src, 0];
    const tokenName = [];
    for (const t of nameTokens(name)) tokenName.push(t & 0xff, t >> 8);
    const out = [0xbf];
    cborText(out, "metaData"); out.push(0xbf);
    cborText(out, "type"); cborHead(out, 0, PYTHON_TYPE);
    cborText(out, "version"); cborHead(out, 0, 1);
    cborText(out, "name"); cborBytes(out, tokenName);
    out.push(0xff);
    cborText(out, "version"); cborHead(out, 0, 1);
    cborText(out, "size"); cborHead(out, 0, prog.length);
    cborText(out, "data"); cborBytes(out, prog);
    out.push(0xff);
    return {
      name, kind: PYTHON_TYPE, archived: false,
      wireName: encodeURIComponent(String.fromCharCode(...nameTokens(name))),
      contents: Uint8Array.from(out)
    };
  }

  // ---- Serial transport ----
  class EvoLink {
    constructor(port, log) { this.port = port; this.log = log || (() => {}); this.buf = new Uint8Array(0); }

    static supported() { return !!(global.navigator && navigator.serial); }

    static async choose(log) {
      // Reuse a calculator this site was already allowed to use, so the
      // picker only shows up the first time.
      const known = (await navigator.serial.getPorts()).filter(p => {
        const i = p.getInfo ? p.getInfo() : {};
        return i.usbVendorId === EVO_FILTER.usbVendorId && i.usbProductId === EVO_FILTER.usbProductId;
      });
      const port = known[0] || await navigator.serial.requestPort({ filters: [EVO_FILTER] });
      const link = new EvoLink(port, log);
      await port.open({ baudRate: 115200, dataBits: 8, parity: "none", stopBits: 1 });
      link.writer = port.writable.getWriter();
      link.reader = port.readable.getReader();
      return link;
    }

    async close() {
      try { await this.reader.cancel(); } catch (e) {}
      try { this.reader.releaseLock(); } catch (e) {}
      try { this.writer.releaseLock(); } catch (e) {}
      try { await this.port.close(); } catch (e) {}
    }

    async write(bytes) { await this.writer.write(bytes); }

    readChunk(ms) {
      if (!this.pending) this.pending = this.reader.read().finally(() => { this.pending = null; });
      let timer;
      const timeout = new Promise(res => { timer = setTimeout(() => res("timeout"), ms); });
      return Promise.race([this.pending, timeout]).finally(() => clearTimeout(timer));
    }

    async readPacket(ms = 6000) {
      const deadline = Date.now() + ms;
      for (;;) {
        const parsed = parsePacket(this.buf);
        if (parsed) { this.buf = this.buf.slice(parsed.used); return parsed.packet; }
        const left = deadline - Date.now();
        if (left <= 0) throw new Error("The calculator stopped answering (timed out).");
        const r = await this.readChunk(left);
        if (r === "timeout") continue;
        if (r.done) throw new Error("The calculator disconnected.");
        const merged = new Uint8Array(this.buf.length + r.value.length);
        merged.set(this.buf); merged.set(r.value, this.buf.length);
        this.buf = merged;
      }
    }

    async expectAck(seq, what) {
      for (;;) {
        const p = await this.readPacket();
        if (p.kind === "Y" && p.seq === seq) return;
        if (p.kind === "N") throw new Error(`Calculator rejected packet ${seq} (${what}).`);
        if (p.kind === "E") throw new Error("Calculator said: " + new TextDecoder().decode(decodeData(p.data)));
      }
    }

    async send(seq, kind, data, what) {
      await this.write(encodePacket(seq, kind, data));
      await this.expectAck(seq & 0x3f, what);
    }

    async handshake() {
      this.log("Saying hello to the calculator...");
      await this.send(0, "S", INIT_PARAMS, "hello");
    }

    async sendVariable(v, onProgress) {
      const dest = `hh01/xfr/var?name=${v.wireName}&type=${v.kind}&memtarget=${v.archived ? 1 : 0}&policy=1`;
      await this.handshake();
      this.log(`Sending ${v.name} (${v.contents.length} bytes)...`);
      await this.send(1, "F", new TextEncoder().encode(dest), "file name");
      await this.send(2, "A", fileAttributes(v.contents.length), "file size");
      const chunks = encodeChunks(v.contents, 90);
      let seq = 3;
      for (let i = 0; i < chunks.length; i++) {
        await this.send(seq, "D", chunks[i], "data " + i);
        seq = (seq + 1) & 0x3f;
        if (onProgress) onProgress((i + 1) / chunks.length);
      }
      await this.send(seq, "Z", null, "finish file");
      seq = (seq + 1) & 0x3f;
      await this.send(seq, "B", null, "close");
    }
  }

  global.EvoLink = EvoLink;
  global.EvoLink._internal = { encodePacket, parsePacket, decodeData, encodeChunks, fileAttributes, pythonToEvo };
})(typeof window !== "undefined" ? window : globalThis);
