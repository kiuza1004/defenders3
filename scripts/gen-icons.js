const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// CRC32 table for PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generateIcon(size, outPath) {
  const pixels = Buffer.alloc(size * size * 4);
  const setPixel = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    pixels[idx] = r;
    pixels[idx + 1] = g;
    pixels[idx + 2] = b;
    pixels[idx + 3] = a;
  };

  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x - cx) / (size / 2);
      const ny = (y - cy) / (size / 2);
      const dist = Math.hypot(nx, ny);

      // Deep tactical night-sky gradient
      let r = Math.round(9 + (1 - y / size) * 18);
      let g = Math.round(16 + (1 - y / size) * 26);
      let b = Math.round(30 + (1 - y / size) * 40);

      // Subtle radar rings
      if (Math.abs(dist - 0.78) < 0.018 || Math.abs(dist - 0.52) < 0.014) {
        r = 36; g = 148; b = 212;
      }

      // Crosshair lines
      if ((Math.abs(nx) < 0.012 && Math.abs(ny) < 0.85) || (Math.abs(ny) < 0.012 && Math.abs(nx) < 0.85)) {
        r = 30; g = 110; b = 165;
      }

      // Highway roads left and right
      if (ny > 0.24 && ny < 0.62) {
        r = 30; g = 38; b = 52;
        if (Math.abs(ny - 0.43) < 0.022 && (Math.floor((x / size) * 14) % 2 === 0)) {
          r = 250; g = 204; b = 21;
        }
      }

      // Left & Right threat chevrons (amber/red)
      if (Math.abs(ny - 0.43) < 0.14 && ((nx > -0.78 && nx < -0.52) || (nx > 0.52 && nx < 0.78))) {
        const localY = Math.abs(ny - 0.43);
        const targetX = nx < 0 ? (-0.62 - localY * 0.7) : (0.62 + localY * 0.7);
        if (Math.abs(nx - targetX) < 0.05) {
          r = 239; g = 68; b = 68;
        }
      }

      // Central City Command Tower / Shield emblem
      const inShield = Math.abs(nx) < 0.34 && ny > -0.56 && ny < 0.54;
      if (inShield) {
        const bevel = Math.abs(nx) > 0.29 || ny < -0.51 || ny > 0.49;
        if (bevel) {
          r = 56; g = 189; b = 248;
        } else {
          r = 22; g = 46; b = 78;
          // Illuminated skyscraper windows inside HQ
          const wx = Math.floor(((nx + 0.26) / 0.52) * 5);
          const wy = Math.floor(((ny + 0.44) / 0.82) * 7);
          const fx = (((nx + 0.26) / 0.52) * 5) - wx;
          const fy = (((ny + 0.44) / 0.82) * 7) - wy;
          if (wx >= 0 && wx < 5 && wy >= 0 && wy < 7 && fx > 0.22 && fx < 0.78 && fy > 0.25 && fy < 0.75) {
            r = 251; g = 191; b = 36;
          }
        }
      }

      // HQ Roof Antenna + beacon
      if (Math.abs(nx) < 0.025 && ny < -0.56 && ny > -0.78) {
        r = 148; g = 163; b = 184;
      }
      if (Math.hypot(nx, ny + 0.79) < 0.055) {
        r = 56; g = 189; b = 248;
      }

      // Outer rounded border glow
      if (dist > 0.92 && dist < 0.97) {
        r = 56; g = 189; b = 248;
      }

      setPixel(x, y, r, g, b, 255);
    }
  }

  // Filter scanlines (filter type 0 = None)
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0))
  ]);

  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}

const root = path.resolve(__dirname, '..');
generateIcon(192, path.join(root, 'icon-192.png'));
generateIcon(512, path.join(root, 'icon-512.png'));
