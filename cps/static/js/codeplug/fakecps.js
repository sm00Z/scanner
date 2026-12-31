// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// A simulated sm00Z Firmware radio as the codeplug editor sees it: the debug link VERSION answer and the open-firmware CPS
// (reads, sector writes, C 5), on a data flash with the codeplug at a base address. Writes outside the codeplug's
// room are refused as the radio refuses them (cps-protocol.md 2.3). For the tests and the page's #sim mode.

import { concat } from "../flasher/bytes.js?v=b13dcbcbc9";
import { frame, parseFrames } from "../flasher/link.js?v=20c2d8d6ad";

export class FakeCpsRadio {
	// foreign: the settings region still holds another firmware's data until a STORAGE CLAIM (settings-store.md 5).
	// uid: the byte the chip UID is filled with (INFO_CHIP), so two radios can be told apart. features: VERSION's list
	// (IDDB_COMPACT for a radio that reads a format C ID database; no CPS_FAST: this radio speaks only the CPS).
	// release: VERSION's release, for a radio that runs one. gitTime: VERSION's git_time, 0 for none. noMap: a memory chip
	// smaller than the board's flash map needs: no settings region (STORAGE answers unavailable). region: the STORAGE
	// INFO region byte instead of ours or foreign (0: a map whose flash didn't start). radioInfo: area 9
	// answered, with the chip's size (core/cps/cps_openfw.c)
	constructor({ board = "DM-1701", base = 0, end = 0xE00000, size = 0x1000000, image = null, cable = false, foreign = false, uid = 0x11,
		features = "FM,DMR", release = null, gitTime = 0, noMap = false, radioInfo = false, region = null, programmingLocked = false } = {}) {
		Object.assign(this, { board, base, end, cable, foreign, uid, features, release, gitTime, noMap, radioInfo, region, programmingLocked });
		this.spi = new Uint8Array(size).fill(0xFF);
		if (image) this.spi.set(image.subarray(0, Math.min(image.length, end - base)), base);
		this.writes = [];		// [addr, length] of every X 2
		this.commits = 0;
		this.reloads = 0;
		this.readBytes = 0;
	}

	writable(a, n) {
		const ee = a >= this.base && a + n <= this.base + 0x10000;
		const fl = a >= this.base + 0x20000 && a + n <= this.end;
		return ee || fl;
	}

	answer(req) {
		if (req[0] === 0xA5) {
			const f = parseFrames(req)[0];
			if (f?.cmd === 0x02) {
				const text = `proto=1\ngit=0123abcd\n${this.gitTime ? `git_time=${this.gitTime}\n` : ""}${this.release ? `release=${this.release}\n` : ""}board=${this.board}\nfeatures=${this.features}\ncodec=present\n${this.programmingLocked ? "programming_locked=1\n" : ""}`;
				return frame(0x82, f.seq, concat(new Uint8Array([0]), new TextEncoder().encode(text)));
			}
			const ok = (...b) => frame(f.cmd | 0x80, f.seq, new Uint8Array([0, ...b]));
			if (f?.cmd === 0x0B) return ok(...new Uint8Array(28).fill(this.uid));	// INFO_CHIP: the UID's low word 0x11111111 by default
			if (f?.cmd === 0x0F && this.noMap) return frame(0x8F, f.seq, new Uint8Array([4]));
			if (f?.cmd === 0x0F && f.payload[0] === 0) return ok(this.region ?? (this.foreign ? 2 : 1), 0, ...new Uint8Array(24));
			if (f?.cmd === 0x0F && f.payload[0] === 2) {
				if (!this.foreign || f.payload[1] !== this.uid) return frame(0x8F, f.seq, new Uint8Array([this.foreign ? 7 : 4, 1]));
				this.foreign = false;
				this.claims = (this.claims || 0) + 1;
				return ok();
			}
			if (f?.cmd === 0x1C && f.payload[0] >= 40 && this.features.includes("SSTV")) return frame(0x9C, f.seq, this.pictures(f.payload));
			if (f?.cmd === 0x1C && this.features.includes("CALL_RECORD")) return frame(0x9C, f.seq, this.calls(f.payload));
			return frame((f?.cmd ?? 0) | 0x80, f?.seq ?? 0, new Uint8Array([1]));
		}
		if (req[0] === 0x52) {
			const addr = ((req[2] << 24) | (req[3] << 16) | (req[4] << 8) | req[5]) >>> 0, len = (req[6] << 8) | req[7];
			if (req[1] === 9 && this.radioInfo) {
				const d = new Uint8Array(46);
				d[0] = 3;
				d[4] = 6;
				d.set(new TextEncoder().encode("0123abcd"), 8);
				d.set(new TextEncoder().encode("20261101120000"), 24);
				d[40] = Math.log2(this.spi.length);
				d[41] = 0x40;
				return concat(new Uint8Array([0x52, 0, 46]), d);
			}
			if (req[1] !== 1 || len === 0 || addr + len > this.spi.length) return new Uint8Array([0x2D]);
			this.readBytes += len;
			return concat(new Uint8Array([0x52, len >> 8, len & 0xFF]), this.spi.subarray(addr, addr + len));
		}
		if (req[0] === 0x58) {
			if (req[1] === 1) {
				if (this.foreign || this.sector) {
					this.sector = null;	// a sector still pending is dropped with the refusal, as the radio does
					return new Uint8Array([0x2D]);
				}
				this.pending = ((req[2] << 16) | (req[3] << 8) | req[4]) * 4096;
				this.sector = this.spi.slice(this.pending, this.pending + 4096);
				return req.subarray(0, 2);
			}
			if (req[1] === 2 && this.sector) {
				const addr = ((req[2] << 24) | (req[3] << 16) | (req[4] << 8) | req[5]) >>> 0, len = (req[6] << 8) | req[7];
				if (addr < this.pending || addr + len > this.pending + 4096 || !this.writable(addr, len)) {
					this.sector = null;	// a refusal drops the pending sector (open-firmware-cps.md 2.2)
					return new Uint8Array([0x2D]);
				}
				this.sector.set(req.subarray(8, 8 + len), addr - this.pending);
				this.writes.push([addr, len]);
				return req.subarray(0, 2);
			}
			if (req[1] === 3 && this.sector) {
				this.spi.set(this.sector, this.pending);
				this.sector = null;
				this.commits++;
				return req.subarray(0, 2);
			}
			return new Uint8Array([0x2D]);
		}
		if (req[0] === 0x43) {
			if (req[1] === 5) this.reloads++;
			return new Uint8Array([0x2D]);
		}
		return new Uint8Array([0x2D]);
	}

	// sm00Z: recorded calls (calls.js), when the features have CALL_RECORD: made-up ones, P25 silence and a DMR tone
	calls(q) {
		const le = (n, size) => Array.from({ length: size }, (_, i) => Math.floor(n / 256 ** i) & 255);
		this.made ??= Array.from({ length: 60 }, (_, i) => ({ id: i + 1, frames: 150 + ((i * 37) % 600), codec: i % 6 === 4 ? 2 : 1, dst: i % 6 === 4 ? 5001 : [1001, 1011, 201, 1021][i % 4],	// (the example codeplug's)
			src: 1000 + (i % 7), flags: i % 11 === 3 ? 2 : 0, time: 1798036200 + i * 397 }));
		const ref = (c) => [...le(c.id, 4), ...new Array(16).fill(0)];
		const data = (c) => [...le(c.time, 4), ...le(c.dst, 4), ...le(c.src, 4), 1, 0, ...le(c.frames, 2), c.codec, c.flags, 0, ...(c.codec === 2 ? [0xFF, 0xFF] : [1, 7]), 0, 0xE4, 0];	// (a DMR call has no P25 site)
		const id = (o) => q[o] | (q[o + 1] << 8), at = (o) => this.made.findIndex((c) => c.id === id(o));
		const ok = (...b) => new Uint8Array([0, ...b]), gone = new Uint8Array([4]);
		if (q[0] === 32) return ok(1, 3, ...le(1318, 2), ...le(this.made.filter((c) => c.flags & 8).length, 2), 0, 0, ...le(0, 4), ...le(1, 4), ...le(60, 4), ...le(60, 4),
			...le(10240, 4), ...le(0x7D8000, 4), ...le(0xFFF000, 4), ...le(0, 8));
		if (q[0] === 33) {
			const from = id(1) ? at(1) : this.made.length, some = this.made.slice(Math.max(0, from - q[21]), from).reverse();
			return ok(some.length, ...some.flatMap((c) => [...ref(c), ...data(c)]));
		}
		if (q[0] === 34) {
			const c = this.made[at(1)], from = id(22), n = c ? Math.max(0, Math.min(80, c.frames - from)) : 0, size = q[21] === 1 ? 11 : 7;
			return ok(q[22], q[23], n, ...Array.from({ length: n }, () => [0xD8, ...new Array(size - 1).fill(0)]).flat());
		}
		if (q[0] === 35) {
			const top = id(1) || 60, some = Array.from({ length: Math.min(q[5], top) }, (_, i) => top - i);
			return ok(some.length, ...some.flatMap((e) => [...le(e, 4), ...data(this.made.find((c) => c.id === e) ?? { ...this.made[0], id: e })]));
		}
		if (q[0] === 36) {
			if (q[1] === 0) this.playing = { left: this.made[at(2)]?.frames ?? 0 };
			if (q[1] === 2) return ok();
			const n = Math.min(11, this.playing.left);
			this.playing.left -= n;
			return ok(this.playing.left ? 1 : 2, 0, n, ...new Array(n).fill([0, 0, 40, 0, ...new Array(80).fill(0x3B)]).flat());
		}
		if (q[0] === 38) {	// the debugging log, with TRACE_LOG: a site's announcements, a call followed and left
			this.traced ??= Array.from({ length: 90 }, (_, i) => i + 1);
			const kinds = [[2, 0, [...le(1798036200, 4), 0, 0]], [16, 97, [0, 0, 0x04, 0x10, 0x07, 0x03, 0xE9, 0, 0x03, 0xE8, 0x93, 0x02]], [18, 0, [...le(155010000, 4), ...le(1001, 4), 1]],
				[21, 95, [0x93, 0x02, 40, 0, 5, ...le(3300, 4)]], [20, 0, [...le(1001, 2), 0]], [22, 0, [...le(1200, 4), ...le(3, 4)]]];
			const top = id(1) || this.traced.length, some = Array.from({ length: Math.min(q[5], top, this.traced.length) }, (_, i) => top - i);
			return ok(some.length, ...some.flatMap((e) => {
				const [kind, level, d] = kinds[(e - 1) % 6];
				return [...le(e, 4), ...le(3000 + ((e - 1) % 6) * 200 + Math.floor((e - 1) / 6) * 5000, 4), kind, level, ...d, ...new Array(18 - d.length).fill(0xFF)];
			}));
		}
		const i = at(2);
		if (q[1] === 3) return ok();
		if (q[1] === 4) return (this.traced = []), ok();
		if (i < 0) return gone;
		if (q[1] === 2) this.made.splice(i, 1);
		else this.made[i].flags = (this.made[i].flags & ~8) | (q[1] === 1 ? 8 : 0);
		return ok();
	}

	// sm00Z: SSTV pictures (sstvpics.js), when the features have SSTV: made-up ones, a whole one, one cut short, one begun late
	pictures(q) {
		const le = (n, size) => Array.from({ length: size }, (_, i) => Math.floor(n / 256 ** i) & 255), str = (s, n) => Array.from({ length: n }, (_, i) => s.charCodeAt(i) || 0);
		this.pics ??= [[3, 1798578840, 437550000, 248, 248, 0, "ISS", "PD120"], [2, 1798573020, 437550000, 198, 248, 2, "ISS", "PD120"], [1, 1798538520, 145800000, 150, 240, 1, "Weather", "Robot 36"]];
		const n = q[1] | (q[2] << 8) | (q[3] << 16) | (q[4] << 24), at = this.pics.findIndex((p) => p[0] === n);
		if (q[0] === 40) return new Uint8Array([0, 1, 10, this.pics.length, ...this.pics.flatMap(([no, time, hz, rows, all, flags, from, name]) =>
			[...le(no, 4), ...le(time, 4), ...le(hz, 4), ...le(rows, 2), ...le(all, 2), 1, flags, 80, 0xE4, ...str(from, 16), ...str(name, 12)])]);
		if (at < 0) return new Uint8Array([4]);
		if (q[0] === 42) return this.pics.splice(at, 1), new Uint8Array([0]);
		const row = q[5] | (q[6] << 8), late = this.pics[at][5] === 1, y0 = row + (late ? this.pics[at][4] - this.pics[at][3] : 0), out = new Uint8Array(961);
		if (row & 1 || row >= this.pics[at][3]) return new Uint8Array([1]);
		for (let x = 0; x < 320; x++) {	// the Earth's edge in the dark
			const far = Math.hypot(x - 160, y0 - 420) - 260, sky = far > 0, cloud = Math.sin(x / 17 + n) * Math.sin(y0 / 9) > .6;
			const y = sky ? Math.max(16, 120 - far * 6) : cloud ? 215 : 95;
			out[1 + x] = out[321 + x] = y;
			if (!(x & 1)) out[641 + (x >> 1)] = sky ? (far < 16 ? 150 : 128) : cloud ? 128 : 165, out[801 + (x >> 1)] = sky ? 122 : cloud ? 128 : 95;
		}
		return out;
	}

	// A stream as SerialStream offers it (buf, clear, take, write, close)
	stream() {
		const radio = this;
		const s = {
			buf: new Uint8Array(0),
			clear() { s.buf = new Uint8Array(0); },
			take(n) {
				const o = s.buf.slice(0, n);
				s.buf = s.buf.slice(n);
				return o;
			},
			async write(data) {
				s.buf = concat(s.buf, radio.answer(data));
			},
			async close() {},
		};
		return s;
	}
}
