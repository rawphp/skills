// A zip file with what Node has built in. The entries are stored as they are: pictures do not get smaller.
import { crc32 } from 'node:zlib'

// [[name, bytes], ...] -> the bytes of the zip
export function zip(entries, now = new Date()) {
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, day = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate()
  const parts = [], list = []
  let at = 0
  for (const [name, bytes] of entries) {
    const path = Buffer.from(name), about = Buffer.alloc(26)
    // Version 2.0, names in UTF-8, stored.
    ;[20, 0x800, 0, time, day].forEach((n, i) => about.writeUInt16LE(n, i * 2))
    about.writeUInt32LE(crc32(bytes), 10); about.writeUInt32LE(bytes.length, 14); about.writeUInt32LE(bytes.length, 18); about.writeUInt16LE(path.length, 22)
    const where = Buffer.alloc(14)
    where.writeUInt32LE(at, 10)
    list.push(Buffer.from('504b01021400', 'hex'), about, where, path)
    parts.push(Buffer.from('504b0304', 'hex'), about, path, bytes)
    at += 30 + path.length + bytes.length
  }
  const end = Buffer.alloc(22), size = list.reduce((n, b) => n + b.length, 0)
  end.write('504b0506', 'hex')
  end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(at, 16)
  return Buffer.concat([...parts, ...list, end])
}
