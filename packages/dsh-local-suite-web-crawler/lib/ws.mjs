// Minimal dependency-free RFC 6455 WebSocket client for localhost CDP.
// Handles client masking, 16/64-bit lengths, fragmented frames, ping/pong and close.
import http from 'node:http'
import crypto from 'node:crypto'
import { EventEmitter } from 'node:events'

export class MiniWebSocket extends EventEmitter {
  constructor(wsUrl) {
    super()
    this.url = new URL(wsUrl)
    this.socket = null
    this.buffer = Buffer.alloc(0)
    this.fragments = []
    this.closed = false
    // Prevent unhandled 'error' throws on EventEmitter
    this.on('error', () => {})
  }

  connect(timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64')
      const port = Number(this.url.port || (this.url.protocol === 'wss:' ? 443 : 80))
      const req = http.request({
        hostname: this.url.hostname,
        port,
        path: this.url.pathname + this.url.search,
        method: 'GET',
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Version': '13',
          'Sec-WebSocket-Key': key,
        },
      })
      const timer = setTimeout(() => {
        req.destroy(new Error('WebSocket handshake timeout'))
      }, timeoutMs)

      const fail = (err) => {
        clearTimeout(timer)
        if (!this.closed) {
          this.closed = true
          reject(err)
          this.emit('error', err)
        }
      }
      req.once('error', fail)
      req.once('response', (res) => {
        fail(new Error(`WebSocket handshake failed: HTTP ${res.statusCode}`))
        res.resume()
      })
      req.once('upgrade', (_res, socket, head) => {
        clearTimeout(timer)
        socket.setNoDelay(true)
        this.socket = socket
        socket.on('data', (chunk) => this._onData(chunk))
        socket.on('error', (err) => this._onClose(err))
        socket.on('close', () => this._onClose())
        this.closed = false
        if (head && head.length) this._onData(head)
        resolve(this)
      })
      req.end()
    })
  }

  _onData(chunk) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0]
      const b1 = this.buffer[1]
      const fin = (b0 & 0x80) !== 0
      const opcode = b0 & 0x0f
      const masked = (b1 & 0x80) !== 0
      let len = b1 & 0x7f
      let offset = 2
      if (len === 126) {
        if (this.buffer.length < 4) return
        len = this.buffer.readUInt16BE(2)
        offset = 4
      } else if (len === 127) {
        if (this.buffer.length < 10) return
        len = Number(this.buffer.readBigUInt64BE(2))
        offset = 10
      }
      const maskLen = masked ? 4 : 0
      const total = offset + maskLen + len
      if (this.buffer.length < total) return
      let payload = this.buffer.subarray(offset + maskLen, total)
      if (masked) {
        const mask = this.buffer.subarray(offset, offset + 4)
        const unmasked = Buffer.alloc(len)
        for (let i = 0; i < len; i++) unmasked[i] = payload[i] ^ mask[i & 3]
        payload = unmasked
      } else {
        payload = Buffer.from(payload)
      }
      this.buffer = this.buffer.subarray(total)

      if (opcode === 0x8) {
        this._writeFrame(0x8, payload)
        this.socket?.end()
        this._onClose()
        return
      }
      if (opcode === 0x9) {
        this._writeFrame(0xa, payload)
        continue
      }
      if (opcode === 0xa) continue

      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          this.emit('message', payload.toString('utf8'))
        } else {
          this.fragments = [payload]
          this.fragOpcode = opcode
        }
      } else if (opcode === 0x0) {
        this.fragments.push(payload)
        if (fin && this.fragments.length) {
          const full = Buffer.concat(this.fragments)
          this.fragments = []
          this.emit('message', full.toString('utf8'))
        }
      }
    }
  }

  _writeFrame(opcode, payload) {
    if (!this.socket || this.socket.destroyed) return
    const len = payload.length
    let header
    if (len < 126) {
      header = Buffer.alloc(2)
      header[1] = 0x80 | len
    } else if (len <= 0xffff) {
      header = Buffer.alloc(4)
      header[1] = 0x80 | 126
      header.writeUInt16BE(len, 2)
    } else {
      header = Buffer.alloc(10)
      header[1] = 0x80 | 127
      header.writeBigUInt64BE(BigInt(len), 2)
    }
    header[0] = 0x80 | opcode
    const mask = crypto.randomBytes(4)
    const masked = Buffer.alloc(len)
    for (let i = 0; i < len; i++) masked[i] = payload[i] ^ mask[i & 3]
    this.socket.write(Buffer.concat([header, mask, masked]))
  }

  send(text) {
    this._writeFrame(0x1, Buffer.from(text, 'utf8'))
  }

  close() {
    if (this.closed) return
    try { this._writeFrame(0x8, Buffer.alloc(0)) } catch {}
    this.socket?.end()
    this._onClose()
  }

  _onClose(err) {
    if (this.closed) return
    this.closed = true
    if (err) this.emit('error', err)
    this.emit('close')
  }
}
