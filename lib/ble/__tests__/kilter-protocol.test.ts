import {
  encodeColor,
  encodeColorV2,
  encodePreset,
  encodeAllOffEmpty,
  encodeAllOffBlackout,
  hasApiLevelSuffix,
  parseApiLevel,
  PLACEMENT_ROLES,
  type EncoderHold,
} from '../kilter-protocol';

// --- encodeColor ---

describe('encodeColor', () => {
  test('pure red #FF0000 → 0b11100000 = 224', () => {
    // R=255→7, G=0→0, B=0→0 → (7<<5)|(0<<2)|0 = 224
    expect(encodeColor('FF0000')).toBe(0b11100000); // 224
  });

  test('pure green #00FF00 → 0b00011100 = 28', () => {
    // R=0→0, G=255→7, B=0→0 → (0<<5)|(7<<2)|0 = 28
    expect(encodeColor('00FF00')).toBe(0b00011100); // 28
  });

  test('pure blue #0000FF → 0b00000011 = 3', () => {
    // R=0→0, G=0→0, B=255→3 → (0<<5)|(0<<2)|3 = 3
    expect(encodeColor('0000FF')).toBe(0b00000011); // 3
  });

  test('white #FFFFFF → 0b11111111 = 255', () => {
    expect(encodeColor('FFFFFF')).toBe(0xFF);
  });

  test('black #000000 → 0', () => {
    expect(encodeColor('000000')).toBe(0);
  });

  test('handles # prefix', () => {
    expect(encodeColor('#FF0000')).toBe(224);
  });

  test('Start role color 00FF00 → 28', () => {
    expect(encodeColor(PLACEMENT_ROLES[12])).toBe(28);
  });

  test('Foot role color FFB600 → 0b11110100 = 244', () => {
    // R=255→7, G=0xB6=182→floor(182/32)=5, B=0→0
    // (7<<5)|(5<<2)|0 = 224+20 = 244
    expect(encodeColor('FFB600')).toBe(244);
  });

  test('Foot role lights red and green at full (yellow, as bright as the other roles)', () => {
    // (7<<5)|(7<<2)|0 = 224+28 = 252
    expect(encodeColor(PLACEMENT_ROLES[15])).toBe(252);
  });
});

// --- encodePreset: reference vector for Preset #1 "All Corners" ---

describe('encodePreset', () => {
  const PRESET_1_HOLDS: EncoderHold[] = [
    { position: 33, role_id: 12 },
    { position: 0, role_id: 12 },
    { position: 68, role_id: 12 },
    { position: 476, role_id: 12 },
  ];

  test('Preset #1 "All Corners" matches hand-computed reference vector', () => {
    const chunks = encodePreset(PRESET_1_HOLDS);

    // 4 holds × 3 bytes = 12 data bytes + 1 marker = 13-byte body
    // Wrapped: [0x01, 13, checksum, 0x02, ...13 body bytes, 0x03] = 18 bytes
    // 18 < 20 → 1 chunk
    expect(chunks).toHaveLength(1);

    // Body: [T=84, 33,0,28, 0,0,28, 68,0,28, 220,1,28]
    // Checksum: (84+33+0+28+0+0+28+68+0+28+220+1+28) & 0xFF = 518 & 255 = 6
    //           ~6 & 255 = 249
    const expected = new Uint8Array([
      1, 13, 249, 2, // header: SOH, length, checksum, STX
      84,             // V3_ONLY marker 'T'
      33, 0, 28,      // position 33 (LE), color green
      0, 0, 28,       // position 0, color green
      68, 0, 28,      // position 68, color green
      220, 1, 28,     // position 476 (LE: 476&255=220, 476>>8=1), color green
      3,              // ETX footer
    ]);

    expect(chunks[0]).toEqual(expected);
  });

  test('empty holds array produces same output as encodeAllOffEmpty', () => {
    const emptyChunks = encodePreset([]);
    const allOffChunks = encodeAllOffEmpty();
    expect(emptyChunks).toEqual(allOffChunks);
  });

  test('custom color preset (#9) encodes color directly', () => {
    const holds: EncoderHold[] = [
      { position: 67, color: 'FF0000' },
      { position: 72, color: 'FF0000' },
    ];
    const chunks = encodePreset(holds);
    expect(chunks.length).toBeGreaterThanOrEqual(1);

    // Flatten and find the data section (after 0x02 marker)
    const flat = Array.from(chunks[0]);
    const stxIdx = flat.indexOf(2); // 0x02 = STX
    const body = flat.slice(stxIdx + 1, flat.length - 1); // exclude ETX

    // Body: [T=84, 67,0,224, 72,0,224]
    expect(body[0]).toBe(84); // V3_ONLY
    expect(body[1]).toBe(67); // position 67 low
    expect(body[2]).toBe(0);  // position 67 high
    expect(body[3]).toBe(224); // red = 0b11100000
    expect(body[4]).toBe(72);
    expect(body[5]).toBe(0);
    expect(body[6]).toBe(224);
  });
});

// --- Chunking: large preset splits into multiple chunks ---

describe('chunking', () => {
  test('preset with many holds splits into >=2 BLE chunks', () => {
    // 44 holds → 44×3=132 data bytes + 1 marker = 133-byte body
    // Wrapped: 133 + 5 overhead = 138 bytes → ceil(138/20) = 7 chunks
    const holds: EncoderHold[] = Array.from({ length: 44 }, (_, i) => ({
      position: i,
      role_id: 13,
    }));
    const chunks = encodePreset(holds);
    expect(chunks.length).toBeGreaterThanOrEqual(2);

    // All chunks are Uint8Array with max 20 bytes
    for (const chunk of chunks) {
      expect(chunk).toBeInstanceOf(Uint8Array);
      expect(chunk.length).toBeLessThanOrEqual(20);
    }
  });

  test('multi-body preset has R (0x52) first marker and S (0x53) last marker', () => {
    // 85 holds × 3 bytes = 255 data + 1 marker = 256 → exceeds 255-byte body max
    // → 2 wrapped bodies: first starts R=0x52, last starts S=0x53
    const holds: EncoderHold[] = Array.from({ length: 85 }, (_, i) => ({
      position: i,
      role_id: 12,
    }));
    const chunks = encodePreset(holds);
    const flat: number[] = [];
    for (const c of chunks) flat.push(...Array.from(c));

    // Find all wrapped packet starts: 0x01 followed by length, checksum, 0x02
    // The first body's marker (byte after first 0x02) should be R=0x52
    const firstStx = flat.indexOf(0x02);
    expect(flat[firstStx + 1]).toBe(0x52); // V3_FIRST = 'R'

    // The last body's marker should be S=0x53
    const lastStx = flat.lastIndexOf(0x02);
    expect(lastStx).not.toBe(firstStx); // must be a different packet
    expect(flat[lastStx + 1]).toBe(0x53); // V3_LAST = 'S'
  });

  test('reassembled chunks form a valid wrapped packet', () => {
    const holds: EncoderHold[] = Array.from({ length: 10 }, (_, i) => ({
      position: i * 10,
      role_id: 12,
    }));
    const chunks = encodePreset(holds);

    // Reassemble
    const flat: number[] = [];
    for (const chunk of chunks) flat.push(...Array.from(chunk));

    // Must start with 0x01 and end with 0x03
    expect(flat[0]).toBe(0x01);
    expect(flat[flat.length - 1]).toBe(0x03);

    // Verify checksum: bytes between 0x02 and 0x03
    const stxIdx = flat.indexOf(0x02);
    const etxIdx = flat.lastIndexOf(0x03);
    const body = flat.slice(stxIdx + 1, etxIdx);
    const declaredLength = flat[1];
    const declaredChecksum = flat[2];

    expect(body.length).toBe(declaredLength);

    // Recompute checksum
    let sum = 0;
    for (const b of body) sum = (sum + b) & 0xFF;
    const computed = ~sum & 0xFF;
    expect(computed).toBe(declaredChecksum);
  });
});

// --- Checksum integrity ---

describe('checksum integrity', () => {
  test('flipping one byte in payload changes checksum', () => {
    const holds: EncoderHold[] = [
      { position: 100, role_id: 12 },
      { position: 200, role_id: 13 },
    ];
    const chunks = encodePreset(holds);
    const flat = Array.from(chunks[0]);

    // Extract original checksum
    const originalChecksum = flat[2];

    // Flip a byte in the body (after STX=0x02 at index 3)
    const bodyStart = flat.indexOf(0x02) + 1;
    const modified = [...flat];
    modified[bodyStart] ^= 0xFF; // flip marker byte

    // Recompute checksum over modified body
    const etxIdx = modified.lastIndexOf(0x03);
    const modBody = modified.slice(bodyStart, etxIdx);
    let sum = 0;
    for (const b of modBody) sum = (sum + b) & 0xFF;
    const newChecksum = ~sum & 0xFF;

    expect(newChecksum).not.toBe(originalChecksum);
  });
});

// --- encodeAllOffEmpty ---

describe('encodeAllOffEmpty', () => {
  test('produces a valid single-chunk packet with T marker only', () => {
    const chunks = encodeAllOffEmpty();
    expect(chunks).toHaveLength(1);

    // Body = [T=84], wrapped = [1, 1, checksum(84), 2, 84, 3]
    // checksum(84) = ~(84 & 255) & 255 = ~84 & 255 = 171
    const expected = new Uint8Array([1, 1, 171, 2, 84, 3]);
    expect(chunks[0]).toEqual(expected);
  });
});

// --- encodeAllOffBlackout ---

describe('encodeAllOffBlackout', () => {
  test('sends all positions with color 0x00 (black)', () => {
    const positions = [0, 33, 68, 476];
    const chunks = encodeAllOffBlackout(positions);
    expect(chunks.length).toBeGreaterThanOrEqual(1);

    // Flatten and check body contains 4 holds with color byte 0x00
    const flat: number[] = [];
    for (const c of chunks) flat.push(...Array.from(c));

    const stxIdx = flat.indexOf(0x02);
    const etxIdx = flat.lastIndexOf(0x03);
    const body = flat.slice(stxIdx + 1, etxIdx);

    // Marker + 4 holds × 3 bytes = 13 bytes
    expect(body[0]).toBe(84); // V3_ONLY (T)
    // Each hold's 3rd byte (color) should be 0x00 (black)
    expect(body[3]).toBe(0);  // hold 0 color
    expect(body[6]).toBe(0);  // hold 33 color
    expect(body[9]).toBe(0);  // hold 68 color
    expect(body[12]).toBe(0); // hold 476 color
  });

  test('differs from encodeAllOffEmpty', () => {
    const emptyChunks = encodeAllOffEmpty();
    const blackoutChunks = encodeAllOffBlackout([0, 33]);
    // Blackout has hold data, empty does not
    const emptyFlat = Array.from(emptyChunks[0]);
    const blackoutFlat: number[] = [];
    for (const c of blackoutChunks) blackoutFlat.push(...Array.from(c));
    expect(blackoutFlat.length).toBeGreaterThan(emptyFlat.length);
  });
});

// --- parseApiLevel ---

describe('parseApiLevel', () => {
  test('device name with @3 → 3', () => {
    expect(parseApiLevel('mykilterboard@3')).toBe(3);
  });

  test('device name with @2 → 2', () => {
    expect(parseApiLevel('board@2')).toBe(2);
  });

  test('device name without @ → 2 (legacy default)', () => {
    expect(parseApiLevel('Kilter Board')).toBe(2);
  });

  test('device name with # serial and @3 → 3', () => {
    expect(parseApiLevel('KB#12345@3')).toBe(3);
  });
});

describe('hasApiLevelSuffix', () => {
  test('true only with an explicit @<level> suffix', () => {
    expect(hasApiLevelSuffix('mykilterboard@3')).toBe(true);
    expect(hasApiLevelSuffix('KB#12345@2')).toBe(true);
    expect(hasApiLevelSuffix('Kilter Board')).toBe(false);
    expect(hasApiLevelSuffix('board@')).toBe(false);
  });
});

// --- API level 2 ---
// Layout per fake_kilter_board DataDecoder (API_LEVEL < 3):
//   position = byte0 + ((byte1 & 0b11) << 8)
//   R = (byte1 >> 6) & 3, G = (byte1 >> 4) & 3, B = (byte1 >> 2) & 3

describe('encodeColorV2', () => {
  test('channels land in the upper 6 bits, low 2 bits free', () => {
    expect(encodeColorV2('FF0000')).toBe(0b11000000);
    expect(encodeColorV2('00FF00')).toBe(0b00110000);
    expect(encodeColorV2('0000FF')).toBe(0b00001100);
    expect(encodeColorV2('FFFFFF')).toBe(0b11111100);
    expect(encodeColorV2('#000000')).toBe(0);
  });

  test('Foot role FFB600 → R=3, G=floor(182/64)=2, B=0', () => {
    expect(encodeColorV2('FFB600')).toBe((3 << 6) | (2 << 4));
  });

  test('Foot role → R=3, G=3, B=0 (both channels at full)', () => {
    expect(encodeColorV2(PLACEMENT_ROLES[15])).toBe((3 << 6) | (3 << 4));
  });
});

describe('encodePreset (API level 2)', () => {
  test('All Corners reference vector: 2 bytes per hold, P marker', () => {
    const holds: EncoderHold[] = [
      { position: 33, role_id: 12 },
      { position: 476, role_id: 14 },
    ];
    const chunks = encodePreset(holds, 2);
    expect(chunks).toHaveLength(1);

    // Body: [P=80, 33, green=0b00110000 (48), 476&255=220, (476>>8)=1 | magenta 0b11001100 (204) = 205]
    // Checksum: (80+33+48+220+205) & 255 = 586 & 255 = 74 → ~74 & 255 = 181
    expect(chunks[0]).toEqual(new Uint8Array([1, 5, 181, 2, 80, 33, 48, 220, 205, 3]));
  });

  test('decodes back to the same positions and roles (fake board decoder)', () => {
    const holds: EncoderHold[] = [
      { position: 0, role_id: 12 },
      { position: 300, role_id: 13 },
      { position: 1023, role_id: 15 },
    ];
    const flat = Array.from(encodePreset(holds, 2)[0]);
    const body = flat.slice(5, flat.length - 1);
    const decoded = [];
    for (let i = 0; i < body.length; i += 2) {
      decoded.push({
        position: body[i] + ((body[i + 1] & 0b11) << 8),
        rgb: [(body[i + 1] >> 6) & 3, (body[i + 1] >> 4) & 3, (body[i + 1] >> 2) & 3],
      });
    }
    expect(decoded).toEqual([
      { position: 0, rgb: [0, 3, 0] },    // start — green
      { position: 300, rgb: [0, 3, 3] },  // middle — cyan
      { position: 1023, rgb: [3, 3, 0] }, // foot — yellow, both channels at full
    ]);
  });

  test('multi-packet message uses N / M / O markers', () => {
    // 476 holds × 2 bytes = 952 bytes → 4 bodies of ≤255 bytes
    const holds: EncoderHold[] = Array.from({ length: 476 }, (_, i) => ({ position: i, color: 'FFFFFF' }));
    const flat: number[] = [];
    for (const c of encodePreset(holds, 2)) flat.push(...Array.from(c));

    const markers: number[] = [];
    let i = 0;
    while (i < flat.length) {
      const len = flat[i + 1];
      expect(len).toBeLessThanOrEqual(255);
      markers.push(flat[i + 4]);
      i += len + 5;
    }
    expect(markers[0]).toBe(78); // N
    expect(markers[markers.length - 1]).toBe(79); // O
    expect(markers.slice(1, -1).every((m) => m === 77)).toBe(true); // M
  });

  test('position above 10 bits throws instead of lighting the wrong LED', () => {
    expect(() => encodePreset([{ position: 1024, role_id: 12 }], 2)).toThrow(/API level 2/);
  });

  test('all-off packets use the P marker', () => {
    expect(encodeAllOffEmpty(2)[0]).toEqual(new Uint8Array([1, 1, 175, 2, 80, 3]));
    const blackout = Array.from(encodeAllOffBlackout([5], 2)[0]);
    expect(blackout.slice(4, 7)).toEqual([80, 5, 0]);
  });

  test('API level 3 stays the default', () => {
    expect(encodePreset([{ position: 1, role_id: 12 }])).toEqual(
      encodePreset([{ position: 1, role_id: 12 }], 3),
    );
  });
});
