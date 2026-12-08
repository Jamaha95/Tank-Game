export const NetBus = {
  brokers: [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt'
  ],
  brokerIdx: 0,
  ws: null,
  connected: false,
  connecting: false,
  clientId: 'tk_' + Math.random().toString(36).slice(2, 11),
  subs: new Map(),
  rxBuf: new Uint8Array(0),
  pktId: 1,
  pingTimer: null,
  bc: null,

  init() {
    try {
      this.bc = new BroadcastChannel('tanks2026_local_bus_v8');
      this.bc.onmessage = ev => {
        const { topic, payload } = ev.data || {};
        if (topic && payload) this._dispatch(topic, payload);
      };
    } catch {}
    this.connect();
  },

  connect() {
    if (this.connected || this.connecting) return;
    this.connecting = true;
    const url = this.brokers[this.brokerIdx % this.brokers.length];
    try {
      const ws = new WebSocket(url, ['mqtt']);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      const failover = setTimeout(() => {
        if (!this.connected) {
          try { ws.close(); } catch {}
        }
      }, 5000);

      ws.onopen = () => {
        this.rxBuf = new Uint8Array(0);
        this._sendConnect();
      };
      ws.onmessage = ev => {
        const chunk = new Uint8Array(ev.data);
        const merged = new Uint8Array(this.rxBuf.length + chunk.length);
        merged.set(this.rxBuf);
        merged.set(chunk, this.rxBuf.length);
        this.rxBuf = merged;
        this._parseRx(failover);
      };
      ws.onerror = () => {};
      ws.onclose = () => {
        clearTimeout(failover);
        clearInterval(this.pingTimer);
        this.connected = false;
        this.connecting = false;
        this.brokerIdx = (this.brokerIdx + 1) % this.brokers.length;
        setTimeout(() => this.connect(), 2000);
      };
    } catch {
      this.connecting = false;
      this.brokerIdx = (this.brokerIdx + 1) % this.brokers.length;
      setTimeout(() => this.connect(), 2500);
    }
  },

  _encStr(str) {
    const b = new TextEncoder().encode(str);
    const out = new Uint8Array(2 + b.length);
    out[0] = (b.length >> 8) & 0xff;
    out[1] = b.length & 0xff;
    out.set(b, 2);
    return out;
  },

  _encRemLen(len) {
    const bytes = [];
    do {
      let d = len % 128;
      len = Math.floor(len / 128);
      if (len > 0) d |= 0x80;
      bytes.push(d);
    } while (len > 0);
    return new Uint8Array(bytes);
  },

  _sendRaw(pkt) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try { this.ws.send(pkt); } catch {}
    }
  },

  _sendConnect() {
    const vh = new Uint8Array([0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, 0x02, 0x00, 0x3c]);
    const cid = this._encStr(this.clientId);
    const rem = this._encRemLen(vh.length + cid.length);
    const pkt = new Uint8Array(1 + rem.length + vh.length + cid.length);
    pkt[0] = 0x10;
    pkt.set(rem, 1);
    pkt.set(vh, 1 + rem.length);
    pkt.set(cid, 1 + rem.length + vh.length);
    this._sendRaw(pkt);
  },

  _sendSubscribe(topic) {
    if (!this.connected) return;
    const pid = this.pktId = (this.pktId % 65000) + 1;
    const t = this._encStr(topic);
    const bodyLen = 2 + t.length + 1;
    const rem = this._encRemLen(bodyLen);
    const pkt = new Uint8Array(1 + rem.length + bodyLen);
    pkt[0] = 0x82;
    pkt.set(rem, 1);
    const off = 1 + rem.length;
    pkt[off] = (pid >> 8) & 0xff;
    pkt[off + 1] = pid & 0xff;
    pkt.set(t, off + 2);
    pkt[off + 2 + t.length] = 0x00;
    this._sendRaw(pkt);
  },

  _sendUnsubscribe(topic) {
    if (!this.connected) return;
    const pid = this.pktId = (this.pktId % 65000) + 1;
    const t = this._encStr(topic);
    const bodyLen = 2 + t.length;
    const rem = this._encRemLen(bodyLen);
    const pkt = new Uint8Array(1 + rem.length + bodyLen);
    pkt[0] = 0xa2;
    pkt.set(rem, 1);
    const off = 1 + rem.length;
    pkt[off] = (pid >> 8) & 0xff;
    pkt[off + 1] = pid & 0xff;
    pkt.set(t, off + 2);
    this._sendRaw(pkt);
  },

  _parseRx(failoverTimer) {
    while (this.rxBuf.length >= 2) {
      const firstByte = this.rxBuf[0];
      let mult = 1, remLen = 0, idx = 1, byte = 0;
      let incomplete = false;
      do {
        if (idx >= this.rxBuf.length) { incomplete = true; break; }
        byte = this.rxBuf[idx++];
        remLen += (byte & 127) * mult;
        mult *= 128;
      } while ((byte & 128) !== 0);
      if (incomplete || this.rxBuf.length < idx + remLen) break;

      const payload = this.rxBuf.slice(idx, idx + remLen);
      this.rxBuf = this.rxBuf.slice(idx + remLen);

      const pktType = firstByte & 0xf0;
      if (pktType === 0x20) {
        clearTimeout(failoverTimer);
        this.connected = true;
        this.connecting = false;
        this.subs.forEach((_, topic) => this._sendSubscribe(topic));
        clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => {
          if (this.connected) this._sendRaw(new Uint8Array([0xc0, 0x00]));
        }, 24000);
      } else if (pktType === 0x30) {
        const qos = (firstByte >> 1) & 0x03;
        const tLen = (payload[0] << 8) | payload[1];
        const topic = new TextDecoder().decode(payload.slice(2, 2 + tLen));
        const msgStart = 2 + tLen + (qos > 0 ? 2 : 0);
        const text = new TextDecoder().decode(payload.slice(msgStart));
        try {
          const obj = JSON.parse(text);
          this._dispatch(topic, obj);
        } catch {}
      }
    }
  },

  _dispatch(topic, obj) {
    const set = this.subs.get(topic);
    if (!set) return;
    set.forEach(fn => { try { fn(obj); } catch {} });
  },

  subscribe(topic, fn) {
    if (!this.subs.has(topic)) {
      this.subs.set(topic, new Set());
      this._sendSubscribe(topic);
    }
    this.subs.get(topic).add(fn);
  },

  unsubscribe(topic, fn) {
    const set = this.subs.get(topic);
    if (!set) return;
    set.delete(fn);
    if (set.size === 0) {
      this.subs.delete(topic);
      this._sendUnsubscribe(topic);
    }
  },

  publish(topic, obj) {
    try { if (this.bc) this.bc.postMessage({ topic, payload: obj }); } catch {}
    if (!this.connected) return;
    const t = this._encStr(topic);
    const p = new TextEncoder().encode(JSON.stringify(obj));
    const rem = this._encRemLen(t.length + p.length);
    const pkt = new Uint8Array(1 + rem.length + t.length + p.length);
    pkt[0] = 0x30;
    pkt.set(rem, 1);
    pkt.set(t, 1 + rem.length);
    pkt.set(p, 1 + rem.length + t.length);
    this._sendRaw(pkt);
  }
};