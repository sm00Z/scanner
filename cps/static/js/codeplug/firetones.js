// SPDX-License-Identifier: MIT
// Copyright (c) 2026 N2UGS
// Fire tones (sm00Z firmware, core/mdc/firetone.h): Quick Call II two-tone and long-tone paging departments, and the
// channels that listen for them: FM, P25, DMR and NXDN. They live in the codeplug's color boot image area (EEPROM image 0xB000-0xDFFF),
// which a firmware that reports FIRE_TONES gives up for them. Little endian:
//   header  16 bytes: "FTN1", u16 departments, u16 watching channels, u32 CRC-32 of the rest, u32 the rest's length
//   then    16 bytes a department: u16 tone A in 0.1 Hz, u16 tone B in 0.1 Hz (0: one long tone), u8 A length in
//           0.1 s, u8 B length in 0.1 s, the name in 10 bytes, NUL padded (Latin-1)
//           a page sent as touch tones: tone A 0xFF00 + the number of digits (1-8), then the digits in the next 4 bytes, a
//           digit a nibble, the first one lowest, "0123456789ABCD*#" as 0 to 15 (firmware feature DTMF_PAGES on FM, DTMF_VOICE in
//           DMR, NXDN and P25 Phase 2 calls)
//   then    a record a watching channel: u16 channel number, u8 n (1-32), u8 quiet, n department indexes (0-based)
//   then    the editor's dispatch names (the radio stops before them): u8 count, then each u8 first department,
//           u8 length, the name
//           quiet: 0 the channel is heard as any other, 1 quiet until paged and again half a minute after, 2 quiet until
//           paged and then heard until a key
// In the model: m.fireTones = [{ name, group, a, b, aS, bS, dtmf }] (Hz and seconds; b 0 for a long tone; dtmf: the
// touch tones that page it, "" for a department with tones), and each
// channel's c.fire, the departments it listens for (references into m.fireTones, so a reorder keeps them), and c.fireQuiet.

import { EE } from "./image.js?v=366cf1638f";
import { decodeArea, getValue, deleteValue, dedupe, putArea } from "./kv.js?v=c63016a2a8";

export const FIRE_AREA = [EE + 0xB000, EE + 0xE000];
const AREA_BYTES = FIRE_AREA[1] - FIRE_AREA[0];
const HEADER = 16;
const MAGIC = 0x314E5446;	// "FTN1"
export const FIRE_MAX = 255;		// departments in the table
export const FIRE_PER_CHANNEL = 32;	// departments a channel listens for
export const FIRE_NAME = 10;
export const FIRE_HZ_MIN = 250;
export const FIRE_HZ_MAX = 3200;
export const FIRE_S_MAX = 25.5;
export const FIRE_DTMF_MAX = 8;		// touch tones of a page
const DTMF_MARK = 0xFF00;
const DTMF_KEYS = "0123456789ABCD*#";
export const fireDigits = (v) => String(v ?? "").toUpperCase().replace(/[\s.-]/g, "");
export const fireDigitsOk = (v) => /^[0-9A-D*#]{1,8}$/.test(v);
// Keys the settings area no longer needs: the zone colors of the removed zone border, and fire tones' first home
const P25_KINDS = [2, 3];	// a P25 channel, and one of a trunked system: the firmware's FIRE_VOICE
// The channels that can listen for departments, and whether the speaker waits for them
const fireP25 = (c) => P25_KINDS.includes(c.kind);
// DMR (a repeater's or a trunked system's) and NXDN: touch tones only, the firmware's DTMF_VOICE
const fireDigital = (c) => c.mode === "dmr" && (!c.kind || c.kind === 1 || c.kind === 4);
export const fireChannel = (c) => (c.mode === "fm" && !c.kind) || fireP25(c) || fireDigital(c);
export const fireFeature = (c) => (fireP25(c) ? "FIRE_VOICE" : fireDigital(c) ? "DTMF_VOICE" : "FIRE_TONES");
export const FIRE_QUIET = [0, 1, 2];
const OLD_KEYS = [0x7E01, 0x7E02, 0x7E03];

// Motorola Quick Call II standard tone groups (Hz), for the tone chart
export const QC2_GROUPS = [
	["1", [330.5, 349.0, 368.5, 389.0, 410.8, 433.7, 457.9, 483.5, 510.5, 539.0]],
	["2", [569.1, 600.9, 634.5, 669.9, 707.3, 746.8, 788.5, 832.5, 879.0, 928.1]],
	["3", [288.5, 296.5, 304.7, 313.0, 953.7, 979.9, 1006.9, 1034.7, 1063.2, 1092.4]],
	["4", [321.7, 339.6, 358.6, 378.6, 399.8, 422.1, 445.7, 470.5, 496.8, 524.6]],
	["5", [553.9, 584.8, 617.4, 651.9, 688.3, 726.8, 767.4, 810.2, 855.5, 903.2]],
	["6", [1122.5, 1153.4, 1185.2, 1217.8, 1251.4, 1285.8, 1321.2, 1357.6, 1395.0, 1433.4]],
];

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const put16 = (b, o, v) => { b[o] = v & 0xFF; b[o + 1] = (v >> 8) & 0xFF; };
const put32 = (b, o, v) => { put16(b, o, v & 0xFFFF); put16(b, o + 2, v >>> 16); };

let TABLE = null;
export function crc32(bytes) {
	if (!TABLE) {
		TABLE = new Uint32Array(256);
		for (let n = 0; n < 256; n++) {
			let c = n;
			for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
			TABLE[n] = c >>> 0;
		}
	}
	let c = 0xFFFFFFFF;
	for (const x of bytes) c = TABLE[(c ^ x) & 0xFF] ^ (c >>> 8);
	return (c ^ 0xFFFFFFFF) >>> 0;
}

const latin1 = (s) => Array.from(String(s), (ch) => { const c = ch.charCodeAt(0); return c < 256 ? c : 0x3F; });

export function newFireTone(name, group = "") {
	return { name, group, a: 349.0, b: 600.9, aS: 1.0, bS: 3.0, dtmf: "" };
}

// The six bytes of a page's tones, or of its touch tones: { a, b, aS, bS, dtmf }. A learned page's too (learnedtones.js)
export function fireTonesAt(b, o) {
	const digits = u16(b, o) - DTMF_MARK;
	if (digits >= 1 && digits <= FIRE_DTMF_MAX) {
		let dtmf = "";
		for (let k = 0; k < digits; k++) dtmf += DTMF_KEYS[b[o + 2 + (k >> 1)] >> (4 * (k & 1)) & 15];
		return { a: 0, b: 0, aS: 0, bS: 0, dtmf };
	}
	return { a: u16(b, o) / 10, b: u16(b, o + 2) / 10, aS: b[o + 4] / 10, bS: b[o + 5] / 10, dtmf: "" };
}
export function putFireTones(b, o, d) {
	if (d.dtmf) {
		const code = d.dtmf.slice(0, FIRE_DTMF_MAX);
		put16(b, o, DTMF_MARK + code.length);
		[...code].forEach((c, k) => { b[o + 2 + (k >> 1)] |= Math.max(0, DTMF_KEYS.indexOf(c)) << (4 * (k & 1)); });
		return;
	}
	put16(b, o, Math.round((d.a || 0) * 10));
	put16(b, o + 2, Math.round((d.b || 0) * 10));
	b[o + 4] = Math.min(255, Math.round((d.aS || 0) * 10));
	b[o + 5] = d.b ? Math.min(255, Math.round((d.bS || 0) * 10)) : 0;
}

export function decodeFire(m, bytes) {
	m.fireTones = [];
	for (const c of m.channels) { c.fire = []; c.fireQuiet = 0; }
	const area = bytes.subarray(FIRE_AREA[0], FIRE_AREA[1]);
	if (area.length < HEADER || u32(area, 0) !== MAGIC) return;
	const tones = u16(area, 4), watching = u16(area, 6), len = u32(area, 12);
	if (len > AREA_BYTES - HEADER || tones * 16 > len || crc32(area.subarray(HEADER, HEADER + len)) !== u32(area, 8)) return;
	const end = HEADER + len;
	for (let i = 0; i < tones; i++) {
		const o = HEADER + 16 * i;
		let name = "";
		for (let k = 0; k < FIRE_NAME && area[o + 6 + k]; k++) name += String.fromCharCode(area[o + 6 + k]);
		m.fireTones.push({ name, group: "", ...fireTonesAt(area, o) });
	}
	const byNumber = new Map(m.channels.filter((c) => c.number).map((c) => [c.number, c]));
	let at = HEADER + 16 * tones;
	for (let w = 0; w < watching && at + 4 <= end; w++) {
		const n = area[at + 2];
		const c = byNumber.get(u16(area, at));
		if (c) {
			c.fire = [...area.subarray(at + 4, at + 4 + n)].map((i) => m.fireTones[i]).filter(Boolean);
			c.fireQuiet = FIRE_QUIET.includes(area[at + 3]) ? area[at + 3] : 0;
		}
		at += 4 + n;
	}
	// the dispatch names, each from its first department to the next one's
	if (at < end) {
		const groups = [];
		const count = area[at++];
		for (let g = 0; g < count && at + 2 <= end; g++) {
			const first = area[at], n = area[at + 1];
			groups.push([first, String.fromCharCode(...area.subarray(at + 2, at + 2 + n))]);
			at += 2 + n;
		}
		groups.forEach(([first, name], g) => {
			const last = g + 1 < groups.length ? groups[g + 1][0] : tones;
			for (let i = first; i < last && i < tones; i++) m.fireTones[i].group = name;
		});
	}
}

// The area's bytes as the next save writes them (null: no departments), or a RangeError when they don't fit
export function fireArea(m) {
	const tones = (m.fireTones || []).slice(0, FIRE_MAX);
	if (!tones.length) return null;
	const out = [];
	for (const d of tones) {
		const e = new Uint8Array(16);
		putFireTones(e, 0, d);
		e.set(latin1(String(d.name || "").slice(0, FIRE_NAME)), 6);
		out.push(...e);
	}
	let watching = 0;
	for (const c of [...m.channels].filter((c) => c.number).sort((x, y) => x.number - y.number)) {
		if (!fireChannel(c) || !c.fire?.length) continue;
		const idx = [...new Set(c.fire.map((d) => tones.indexOf(d)).filter((i) => i >= 0))].slice(0, FIRE_PER_CHANNEL);
		if (!idx.length) continue;
		out.push(c.number & 0xFF, c.number >> 8, idx.length, FIRE_QUIET.includes(c.fireQuiet) ? c.fireQuiet : 0, ...idx);
		watching++;
	}
	const runs = [];
	tones.forEach((d, i) => {
		const g = String(d.group || "").slice(0, 40);
		if (!runs.length || runs[runs.length - 1][1] !== g) runs.push([i, g]);
	});
	const named = runs.slice(0, 255);
	if (named.some(([, g]) => g)) {
		out.push(named.length);
		for (const [first, g] of named) {
			const b = latin1(g);
			out.push(first, b.length, ...b);
		}
	}
	if (HEADER + out.length > AREA_BYTES) throw new RangeError("fire tones don't fit");
	const area = new Uint8Array(AREA_BYTES).fill(0xFF);
	const payload = Uint8Array.from(out);
	put32(area, 0, MAGIC);
	put16(area, 4, tones.length);
	put16(area, 6, watching);
	put32(area, 8, crc32(payload));
	put32(area, 12, payload.length);
	area.set(payload, HEADER);
	return area;
}

export function fireAreaUse(m) {
	try {
		const a = fireArea(m);
		return { used: a ? HEADER + u32(a, 12) : 0, max: AREA_BYTES };
	} catch (e) {
		return { used: AREA_BYTES + 1, max: AREA_BYTES };
	}
}

// The area was the color boot image's (bootimage.js, "RFB1"); the CPS no longer makes one, and one left over goes
export function encodeFire(m, bytes) {
	const area = bytes.subarray(FIRE_AREA[0], FIRE_AREA[1]);
	const want = fireArea(m);
	if (want) area.set(want);
	else if (u32(area, 0) === MAGIC || u32(area, 0) === 0x31424652) area.fill(0xFF);
	// the settings area's leftovers go
	const kv = decodeArea(bytes);
	if (kv.state === "newer" || !OLD_KEYS.some((k) => getValue(kv.entries, k) != null)) return;
	let entries = dedupe(kv.entries);
	for (const k of OLD_KEYS) entries = deleteValue(entries, k);
	putArea(bytes, entries);
}

export const OLD_FIRE_KEYS = OLD_KEYS;

export function validateFire(m, err, warn) {
	const tones = m.fireTones || [];
	const names = new Set(), codes = new Set();
	for (const d of tones) {
		const key = `${d.group || ""}|${(d.name || "").toUpperCase()}`;
		if (!d.name) err("fireTones", d, "name", "no_name");
		else if (names.has(key)) warn("fireTones", d, "name", "fire_dup_name");
		names.add(key);
		if (d.dtmf) {
			if (!fireDigitsOk(d.dtmf)) err("fireTones", d, "dtmf", "fire_dtmf");
			if (codes.has(d.dtmf)) warn("fireTones", d, "dtmf", "fire_dup_dtmf");
			codes.add(d.dtmf);
			continue;
		}
		if (!(d.a >= FIRE_HZ_MIN && d.a <= FIRE_HZ_MAX)) err("fireTones", d, "a", "fire_hz");
		if (d.b && !(d.b >= FIRE_HZ_MIN && d.b <= FIRE_HZ_MAX)) err("fireTones", d, "b", "fire_hz");
		if (!(d.aS > 0)) err("fireTones", d, "aS", "fire_len");
		if (d.b && !(d.bS > 0)) err("fireTones", d, "bS", "fire_len");
		if (d.b && Math.abs(d.a - d.b) / d.a < 0.025) warn("fireTones", d, "b", "fire_close");
	}
	if (tones.length > FIRE_MAX) err("fireTones", null, null, "fire_too_many", { max: FIRE_MAX });
	for (const c of m.channels) {
		if ((c.fire || []).filter((d) => tones.includes(d)).length > FIRE_PER_CHANNEL)
			err("channels", c, "fire", "fire_channel_many", { max: FIRE_PER_CHANNEL });
		const on = (c.fire || []).filter((d) => tones.includes(d));
		if (fireP25(c) && on.some((d) => d.dtmf)) warn("channels", c, "fire", "fire_dtmf_p25");
		if (fireDigital(c) && on.some((d) => !d.dtmf)) warn("channels", c, "fire", "fire_tones_digital");
	}
	const use = fireAreaUse(m);
	if (use.used > use.max) err("fireTones", null, null, "fire_area_full", { used: use.used, max: use.max });
}

// Play a department's page through the speakers (Web Audio): tone A, then tone B
let ctx = null;
export function playFire(d) {
	ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
	const t0 = ctx.currentTime + 0.05;
	const gain = ctx.createGain();
	gain.gain.value = 0.18;
	gain.connect(ctx.destination);
	const osc = ctx.createOscillator();
	osc.type = "sine";
	if (d.dtmf) {	// each digit 0.1 s, 0.1 s apart
		const high = ctx.createOscillator();
		gain.gain.setValueAtTime(0, ctx.currentTime);
		[...d.dtmf].forEach((c, i) => {
			const k = "123A456B789C*0#D".indexOf(c), at = t0 + 0.2 * i;
			osc.frequency.setValueAtTime([697, 770, 852, 941][k >> 2], at);
			high.frequency.setValueAtTime([1209, 1336, 1477, 1633][k & 3], at);
			gain.gain.setValueAtTime(0.12, at);
			gain.gain.setValueAtTime(0, at + 0.1);
		});
		const done = t0 + 0.2 * d.dtmf.length;
		for (const o of [osc, high]) { o.connect(gain); o.start(t0); o.stop(done); }
		return done - ctx.currentTime;
	}
	osc.frequency.setValueAtTime(d.a, t0);
	let end = t0 + d.aS;
	if (d.b) {
		osc.frequency.setValueAtTime(d.b, end);
		end += d.bS;
	}
	osc.connect(gain);
	osc.start(t0);
	osc.stop(end);
	return end - ctx.currentTime;
}
