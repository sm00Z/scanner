// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The SSTV pictures a radio received (the firmware's core/cps/cps_pics.c, docs/spec/sstv.md 7): listed, read and deleted over the
// fast codeplug protocol, and made into pixels
import { FastLink, FastError } from "./fastlink.js?v=436ec02dd0";
import { when } from "./calls.js?v=ae74ebdaa4";
import { u16le, u32le } from "../flasher/bytes.js?v=b13dcbcbc9";

const OP = { LIST: 40, READ: 41, DELETE: 42 }, ENTRY = 48, LATE = 1, CUT = 2;
export const PIC_WIDTH = 320, PAIR = 960;	// two rows: 320 of Y, 320 of Y, 160 of Cb, 160 of Cr

// key: the page's text for it (editor.pics.err.*)
export class PicsError extends Error {
	constructor(message, key) {
		super(message);
		this.key = key;
	}
}

const text = (d, o, n) => {
	let s = "";
	for (let i = 0; i < n && d[o + i]; i++) s += String.fromCharCode(d[o + i]);
	return s;
};
const picture = (d, o) => ({ number: u32le(d, o), time: u32le(d, o + 4), hz: u32le(d, o + 8), rows: u16le(d, o + 12), height: u16le(d, o + 14), mode: d[o + 16],
	late: !!(d[o + 17] & LATE), cut: !!(d[o + 17] & CUT), quality: d[o + 18], tz: ((d[o + 19] << 24) >> 24) * 15, from: text(d, o + 20, 16), format: text(d, o + 36, 12) });

export const picId = (p) => `${p.number}-${p.time}-${p.rows}`;
export const percent = (p) => Math.floor(p.rows * 100 / p.height);
// A file's name: the date and time, then the format; two of them can't be the same second
export const picName = (p) => (p.time ? `SSTV ${when(p, true)} ${p.format}.png` : `SSTV picture ${p.number} ${p.format}.png`);

export class Pics {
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
				if (typeof e.status !== "number" && tries < 2) continue;	// an answer lost on the cable: each may be asked twice
				if (e.status === 4) throw payload[0] === OP.LIST ? new PicsError("The radio can\u2019t read its pictures now.", "busy") : new PicsError("The radio no longer has that picture.", "gone");
				throw e;
			}
		}
	}

	// { room, pics: the newest first }, or null from a radio whose firmware has none
	async list() {
		let d;
		try {
			d = await this.op("pictures", [OP.LIST]);
		} catch (e) {
			if (e instanceof FastError && typeof e.status === "number") return null;
			throw e;
		}
		if (d.length < 3 || d[0] !== 1) return null;
		return { room: d[1], pics: Array.from({ length: Math.min(d[2], Math.floor((d.length - 3) / ENTRY)) }, (_, i) => picture(d, 3 + i * ENTRY)).filter((p) => p.height && p.rows <= p.height) };
	}

	// Its rows as they are on the radio, two at a time
	async read(p, { progress = () => {}, signal } = {}) {
		const pairs = Math.ceil(p.rows / 2), out = new Uint8Array(pairs * PAIR);
		for (let i = 0; i < pairs; i++) {
			if (signal?.aborted) throw new DOMException("stopped", "AbortError");
			const n = p.number, row = 2 * i, d = await this.op("picture", [OP.READ, n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24, row & 255, row >> 8]);
			if (d.length !== PAIR) throw new PicsError("The radio no longer has that picture.", "gone");
			out.set(d, i * PAIR);
			progress(i + 1, pairs);
		}
		return out;
	}

	async remove(p) {
		const n = p.number;
		try {
			await this.op("delete picture", [OP.DELETE, n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24]);
		} catch (e) {
			if (e.key !== "gone") throw e;	// already gone: gone
		}
	}
}

const EMPTY = [20, 20, 20];
const byte = (x) => (x < 0 ? 0 : x > 255 ? 255 : x);
// The whole picture as RGBA, 320 points wide: what didn't come is dark, at the top of one whose start was missed
export function pixels(p, raw) {
	const out = new Uint8ClampedArray(PIC_WIDTH * p.height * 4), first = p.late ? p.height - p.rows : 0;
	for (let y = 0, o = 0; y < p.height; y++) {
		const r = y - first, there = r >= 0 && r < p.rows, at = (r >> 1) * PAIR;
		for (let x = 0; x < PIC_WIDTH; x++, o += 4) {
			let c = EMPTY;
			if (there) {	// the radio's own sum (core/ui/ui_sstv.c)
				const l = 298 * (raw[at + (r & 1) * PIC_WIDTH + x] - 16) + 128, cb = raw[at + 640 + (x >> 1)] - 128, cr = raw[at + 800 + (x >> 1)] - 128;
				c = [byte((l + 409 * cr) >> 8), byte((l - 100 * cb - 208 * cr) >> 8), byte((l + 516 * cb) >> 8)];
			}
			out[o] = c[0], out[o + 1] = c[1], out[o + 2] = c[2], out[o + 3] = 255;
		}
	}
	return out;
}
