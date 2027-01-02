// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The calls a radio recorded and its call log (the firmware's core/cps/cps_calls.c, docs/spec/call-recording.md 9): listed, read,
// locked and deleted over the fast codeplug protocol, and made into sound. P25 is decoded here (imbe.js); DMR by the radio's
// own codec, which sends the sound as fast as it was spoken.
import { FastLink, FastError } from "./fastlink.js?v=436ec02dd0";
import { mhz } from "./fields.js?v=33f6aa5be1";
import { recordable } from "./records.js?v=21e5851706";
import { ImbeDecoder, IMBE_BYTES } from "./imbe.js?v=188dad1079";
import { u16le, u32le, sleep } from "../flasher/bytes.js?v=b13dcbcbc9";

const OP = { INFO: 32, LIST: 33, READ: 34, LOG: 35, PCM: 36, SET: 37, TRACE: 38 };
const SET = { unlock: 0, lock: 1, delete: 2, clearLog: 3, clearTrace: 4 };
const REF = 20, CALL = 24, BLOCK = 84, RATE = 8000;
export const P25 = 1, DMR = 2;
// why a recording stopped (radio_rec.h RADIO_REC_WHY_*)
const WHY = { 1: "there is none", 2: "the radio can\u2019t play on this channel now. Stop scanning or wait for the channel to be quiet",
	3: "the radio has no voice codec installed", 4: "it was recorded over", 5: "a Priority 1 call came in", 6: "a Phase 2 call came in" };

// key: the page's text for it (editor.calls.err.*), in its language
export class CallsError extends Error {
	constructor(message, key = null) {
		super(message);
		this.key = key;
	}
}

const call = (d, o) => ({
	time: u32le(d, o), dst: u32le(d, o + 4), src: u32le(d, o + 8), channel: u16le(d, o + 12), seconds: u16le(d, o + 14) / 50,
	frames: u16le(d, o + 14), codec: d[o + 16], unit: !!(d[o + 17] & 1), emergency: !!(d[o + 17] & 2), gap: !!(d[o + 17] & 4), locked: !!(d[o + 17] & 8),
	analog: !!(d[o + 17] & 16), am: !!(d[o + 17] & 32),	// an FM or AM channel's: no IDs, src is its frequency in Hz
	prio: d[o + 18], rfss: d[o + 19] === 0xFF ? null : d[o + 19], site: d[o + 20] === 0xFF ? null : d[o + 20],
	system: d[o + 21] === 0xFF ? null : d[o + 21], tz: d[o + 22] === 0xFF ? null : ((d[o + 22] << 24) >> 24) * 15,
});

// The local time where the radio was, as a Date whose UTC parts are that clock; null without a clock
export const localTime = (c) => (c.time ? new Date((c.time + (c.tz ?? 0) * 60) * 1000) : null);
const two = (n) => String(n).padStart(2, "0");
export function when(c, forFile = false) {
	const d = localTime(c);
	if (!d) return forFile ? "no time" : "";
	const day = `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`;
	return `${day} ${[d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()].map(two).join(forFile ? "." : ":")}${c.tz == null && !forFile ? " UTC" : ""}`;
}
export const length = (c) => `${Math.floor(Math.round(c.seconds) / 60)}:${two(Math.round(c.seconds) % 60)}`;

// How it was sent. Half rate voice with a P25 site is Phase 2; without one it is DMR
export const kind = (c) => (c.am ? "AM" : c.analog ? "FM" : c.codec === P25 ? "P25 P1" : c.rfss != null && c.site != null ? "P25 P2" : "DMR");

// Names from the codeplug open in the editor. An FM or AM call is its channel's: the one it was heard on if that still has the
// frequency, else any with it
export function namer(contacts = [], channels = []) {
	const groups = new Map(), units = new Map();
	for (const c of contacts) {
		const m = c.type === "group" ? groups : units;
		if (!m.has(c.id)) m.set(c.id, c.name);
	}
	const at = (c) => channels.find((x) => x.number === c.channel && x.rxHz === c.src) ?? channels.find((x) => x.rxHz === c.src && recordable(x));
	const freq = (c) => `${mhz(c.src)} MHz`;
	return {
		to: (c) => c.analog ? at(c)?.name || freq(c) : (c.unit ? units : groups).get(c.dst) || `${c.unit ? "ID" : "TG"} ${c.dst || "?"}`,
		from: (c) => c.analog ? freq(c) : (c.src ? units.get(c.src) || String(c.src) : ""),
	};
}

// A file's name: the date and time, then the talk group; characters Windows refuses left out
export const fileName = (c, names) => `${when(c, true)} ${names.to(c).replace(/[\\/:*?"<>|\s\u0000-\u001F]+/g, " ").replace(/[ .]+$/, "").trim() || "call"}.wav`;

// 16-bit mono at 8 kHz
export function wav(pcm) {
	const out = new Uint8Array(44 + pcm.length * 2), v = new DataView(out.buffer);
	const tag = (o, s) => [...s].forEach((ch, i) => (out[o + i] = ch.charCodeAt(0)));
	tag(0, "RIFF"), v.setUint32(4, 36 + pcm.length * 2, true), tag(8, "WAVEfmt "), v.setUint32(16, 16, true), v.setUint16(20, 1, true);
	v.setUint16(22, 1, true), v.setUint32(24, RATE, true), v.setUint32(28, RATE * 2, true), v.setUint16(32, 2, true), v.setUint16(34, 16, true);
	tag(36, "data"), v.setUint32(40, pcm.length * 2, true);
	pcm.forEach((x, i) => v.setInt16(44 + i * 2, x, true));
	return out;
}

const STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157,
	173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066,
	2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818,
	18500, 20350, 22385, 24623, 27086, 29794, 32767];
// One block of the radio's sound (IMA ADPCM, its state in its first bytes): 160 samples
export function adpcm(b) {
	let pred = (u16le(b, 0) << 16) >> 16, index = Math.min(88, b[2]);
	return Int16Array.from({ length: 160 }, (_, i) => {
		const n = (b[4 + (i >> 1)] >> (i & 1 ? 4 : 0)) & 15, s = STEPS[index];
		const d = (s >> 3) + (n & 1 ? s >> 2 : 0) + (n & 2 ? s >> 1 : 0) + (n & 4 ? s : 0);
		pred = Math.max(-32768, Math.min(32767, n & 8 ? pred - d : pred + d));
		index = Math.max(0, Math.min(88, index + [-1, -1, -1, -1, 2, 4, 6, 8][n & 7]));
		return pred;
	});
}

const joined = (parts) => {
	const out = new Int16Array(parts.reduce((n, p) => n + p.length, 0));
	parts.reduce((at, p) => (out.set(p, at), at + p.length), 0);
	return out;
};

export class Calls {
	// transport: a CpsSerial that has identified its radio
	constructor(transport) {
		this.fl = transport.fl || new FastLink(transport.link);
	}

	async op(what, payload) {
		for (let tries = 0; ; tries++) {
			try {
				return await this.fl.op(what, payload);
			} catch (e) {
				if (!(e instanceof FastError)) throw e;
				// an answer lost on the cable is asked for again, where asking twice changes nothing
				if (typeof e.status !== "number" && tries < 2 && payload[0] !== OP.PCM) continue;
				if (payload[0] === OP.SET && e.status === 4) throw payload[1] === SET.lock
					? new CallsError("The radio can\u2019t lock it: half its space is locked already, or the call was recorded over.", "lock") : new CallsError("The radio no longer has that call.", "gone");
				if (payload[0] === OP.PCM && e.status === 3) throw new CallsError("The radio is playing a recording. Stop it there first.", "playing");
				throw e;
			}
		}
	}

	// null from a radio whose firmware records no calls
	async info() {
		let d;
		try {
			d = await this.fl.op("calls info", [OP.INFO]);
		} catch (e) {
			if (e instanceof FastError && typeof e.status === "number") return null;
			throw e;
		}
		if (d.length < 44 || d[0] !== 1) return null;
		const at = [28, 32, 36, 40].map((o) => u32le(d, o));
		return { ready: !!(d[1] & 1), codec: !!(d[1] & 2), bytes: u16le(d, 2) * 4096, locked: u16le(d, 4) * 4096, bad: u16le(d, 6) * 4096, lost: u32le(d, 8),
			rounds: u32le(d, 12), log: u32le(d, 16), logLast: u32le(d, 20), logMax: u32le(d, 24), ranges: [[at[0], at[1]], [at[2], at[3]]].filter(([a, b]) => b > a) };
	}

	// The newest calls, or those before `after`, up to max: [{ref, raw, ...call}]
	async list({ after = null, max = 200, progress = () => {}, signal } = {}) {
		const out = [];
		let ref = after?.ref ?? new Uint8Array(REF);
		while (out.length < max && !signal?.aborted) {
			const want = Math.min(22, max - out.length), d = await this.op("calls list", [OP.LIST, ...ref, want]);
			for (let k = 0; k < d[0]; k++) {
				const o = 1 + k * (REF + CALL);
				out.push({ ...call(d, o + REF), ref: d.slice(o, o + REF), raw: d.slice(o, o + REF + CALL), id: u32le(d, o) });
			}
			if (d[0] < want) return { calls: out, more: false };
			ref = out.at(-1).ref;
			progress(out.length, max);
		}
		return { calls: out, more: true };
	}

	async log({ max = 500, before = 0, progress = () => {}, signal } = {}) {
		const out = [];
		for (let at = before; out.length < max && !signal?.aborted;) {
			const want = Math.min(35, max - out.length), d = await this.op("calls log", [OP.LOG, at & 255, (at >> 8) & 255, (at >> 16) & 255, at >>> 24, want]);
			for (let k = 0; k < d[0]; k++) out.push({ ...call(d, 5 + k * (4 + CALL)), entry: u32le(d, 1 + k * (4 + CALL)) });
			if (d[0] < want || out.at(-1).entry === 1) break;
			at = out.at(-1).entry - 1;
			progress(out.length, max);
		}
		return out.filter((c) => c.frames);
	}

	set(c, what) { return this.op("calls set", [OP.SET, SET[what], ...c.ref]); }
	clearTrace() { return this.op("calls set", [OP.SET, SET.clearTrace]); }

	// The debugging log (tracelog.js), whole, the newest entry first
	async trace({ progress = () => {}, signal } = {}) {
		const out = [], SIZE = 28;
		for (let at = 0; !signal?.aborted;) {
			const d = await this.op("debugging log", [OP.TRACE, at & 255, (at >> 8) & 255, (at >> 16) & 255, at >>> 24, 35]);
			for (let k = 0; k < d[0]; k++) {
				const o = 1 + k * SIZE;
				out.push({ entry: u32le(d, o), ms: u32le(d, o + 4), kind: d[o + 8], level: d[o + 9], data: d.slice(o + 10, o + SIZE) });
			}
			if (d[0] < 35 || out.at(-1).entry === 1) break;
			at = out.at(-1).entry - 1;
			progress(out.length, Math.min(4096, out[0].entry));
		}
		return out;
	}
	clearLog() { return this.op("calls set", [OP.SET, SET.clearLog]); }

	// A call's coded frames: null for a lost one
	async frames(c, { progress = () => {}, signal } = {}) {
		const size = c.codec === P25 ? IMBE_BYTES : 7, out = [];
		while (out.length < c.frames) {
			if (signal?.aborted) throw new DOMException("stopped", "AbortError");
			const d = await this.op("calls read", [OP.READ, ...c.ref, c.codec, out.length & 255, out.length >> 8]);
			if (!d[2]) break;	// recorded over meanwhile
			for (let k = 0; k < d[2]; k++) {
				const f = d.slice(3 + k * size, 3 + (k + 1) * size);
				out.push(f.every((x) => x === 0xFF) ? null : f);
			}
			progress(out.length, c.frames);
		}
		if (!out.length) throw new CallsError("The radio no longer has that call. It was recorded over.", "over");
		return out;
	}

	// A call as sound: Int16Array at 8 kHz
	async sound(c, { progress = () => {}, signal } = {}) {
		if (c.codec === P25) {
			const dec = new ImbeDecoder(), frames = await this.frames(c, { progress, signal });
			return joined(frames.map((f) => dec.frame(f)));
		}
		return this.decoded(c, { progress, signal });
	}

	async decoded(c, { progress, signal }) {
		const parts = [];
		let d = await this.op("calls sound", [OP.PCM, 0, ...c.raw]);
		try {
			for (;;) {
				if (signal?.aborted) throw new DOMException("stopped", "AbortError");
				for (let k = 0; k < d[2]; k++) parts.push(adpcm(d.subarray(3 + k * BLOCK, 3 + (k + 1) * BLOCK)));
				progress(Math.min(parts.length, c.frames), c.frames);
				if (d[0] !== 1) break;
				if (!d[2]) await sleep(40);
				d = await this.op("calls sound", [OP.PCM, 1]);
			}
			if (d[1]) throw new CallsError(`The radio stopped decoding this call: ${WHY[d[1]] ?? "it didn\u2019t say why"}.`, WHY[d[1]] ? `why${d[1]}` : "why");
		} finally {
			await this.fl.op("calls stop", [OP.PCM, 2]).catch(() => {});
		}
		if (!parts.length) throw new CallsError("The radio sent no sound for this call.", "silent");
		return joined(parts);
	}
}

// What writing [from, to) of the flash takes from the recordings, in bytes
export const taken = (info, from, to) => info.ranges.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0);
