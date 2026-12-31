// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// The fast codeplug protocol (docs/spec/cps-fast.md): the debug link's CODEPLUG command, 4 KB blocks compared by
// CRC-32 and moved as LZ4 streams. transport.js uses it when the radio lists CPS_FAST; the open-firmware CPS stays the
// way for everything else. Addresses are image addresses, as in transport.js: the radio adds its base.

import { frame, parseFrames } from "../flasher/link.js?v=20c2d8d6ad";
import { decodeBlock, encodeBlock } from "../flasher/lz4.js?v=047bf2e6c1";
import { concat, crc32, le32, sleep, u16le, u32le } from "../flasher/bytes.js?v=b13dcbcbc9";
import { note } from "../diag.js?v=6bc65dfa33";

export const BLOCK = 4096;
const CMD = 0x1C;
const OP = { INFO: 0, SUMS: 1, READ: 2, BEGIN: 3, BLOCK: 4, DATA: 5, END: 6, COMMIT: 7, STATUS: 8, ABORT: 9 };
const REFUSED = 7;	// dl_frame.h DL_ST_REFUSED
const LOOKS = new Set([OP.INFO, OP.SUMS, OP.READ, OP.STATUS]);	// change nothing: a lost answer is asked for again
export const REASON = { RANGE: 1, STORAGE: 2, NO_STAGING: 3, STAGE_FULL: 4, STAGE_BUSY: 5, STATE: 6, CRC: 7, STREAM: 8, FLASH: 9, STORE: 10 };
// sm00Z: sector n of the radio's codeplug store (cps-fast.md 13) is the block STORE_AT + n x 4 KB
export const STORE_AT = 0x40000000;
const WINDOW = 8;		// DATA requests in flight (3.6)
const FORMAT_LZ4 = 1, FORMAT_BLANK = 2;
export const BLANK_CRC = 0xF154670A;

// The most of each a store's codeplug may hold for the radio's firmware to use all of it (cps-fast.md 13); null: it doesn't
// say, firmware from before the larger limits
const storeLimits = (d) => (d.length < 50 ? null : Object.fromEntries(["channels", "zones", "contacts", "rxLists", "rxListContacts",
	"systems", "entries", "scanLists"].map((k, i) => [k, u16le(d, 34 + 2 * i)])));

export class FastError extends Error {
	constructor(what, status, reason = 0) {
		super(`${what}: status ${status}${reason ? ` reason ${reason}` : ""}`);
		this.name = "FastError";
		Object.assign(this, { what, status, reason });
	}
}

const u16 = (n) => [n & 0xFF, (n >> 8) & 0xFF];
const isBlank = (b) => b.every((x) => x === 0xFF);
const lostAnswer = (e) => e instanceof FastError && e.status === "no answer";

export class FastLink {
	// link: the debug link client (flasher/link.js Link): its stream, sequence counter and wait
	constructor(link) {
		this.link = link;
		this.s = link.s;
		this.wire = 0;		// bytes sent and received, for the log and the tests
		this.requests = 0;
	}

	next() {
		this.link.seq = (this.link.seq + 1) & 0xFF;
		return this.link.seq;
	}

	// Answers to the frames sent with seqs, in order: [{status, reason, data}], undefined for one that didn't come
	async answers(seqs, timeout) {
		const got = await this.link.waitFor((buf) => {
			const fs = parseFrames(buf);
			const all = seqs.map((q) => fs.find((f) => f.seq === q && (f.cmd === (CMD | 0x80) || f.cmd === 0xFF)));
			if (all.every(Boolean)) return all;
			return undefined;
		}, timeout);
		const fs = got || parseFrames(this.s.buf);
		const out = seqs.map((q) => fs.find((f) => f.seq === q && (f.cmd === (CMD | 0x80) || f.cmd === 0xFF)));
		const end = out.reduce((n, f) => Math.max(n, f?.end || 0), 0);
		if (end) this.s.take(end);
		for (const f of out) if (f) this.wire += f.payload.length + 8;
		return out.map((f) => f && { status: f.payload[0], reason: f.payload[0] === 7 ? f.payload[1] || 0 : 0, data: f.payload.subarray(1) });
	}

	// One request and its answer; throws FastError unless the status is OK. Busy (the storage sector buffer taken, a
	// commit running) is waited out for a few seconds
	async op(what, payload, { timeout } = {}) {
		const until = Date.now() + 5000;
		for (let lost = 0, asked = false; ;) {
			this.s.clear();
			const seq = this.next();
			const guarded = this.readPin && [OP.INFO, OP.SUMS, OP.READ].includes(payload[0]);
			const wirePayload = guarded ? Uint8Array.of(10, ...this.readPin, ...payload) : Uint8Array.from(payload);
			const f = frame(CMD, seq, wirePayload);
			if (guarded) wirePayload.fill(0);
			this.wire += f.length;
			this.requests++;
			try { await this.s.write(f); }
			finally { if (guarded) f.fill(0); }
			const [r] = await this.answers([seq], timeout);
			// a radio that went away while it was asked (unplugged, restarted) is a lost connection, as a write to it
			// would say (link.js SerialStream.write), not a radio that won't answer
			if (!r && this.s.lost) throw new DOMException("The device has been lost.", "NetworkError");
			if (!r && LOOKS.has(payload[0]) && lost++ < 1 && what !== "info") continue;	// info: older firmware never answers it
			if (!r) throw new FastError(what, "no answer");
			if (r.status === 3 && Date.now() < until) {
				await sleep(20);
				continue;
			}
			if (r.status === REFUSED && !r.reason && this.relock && !asked) {	// sm00Z: the codeplug password ran out (transport.js)
				asked = true;
				if (await this.relock()) continue;
			}
			if (r.status !== 0) throw new FastError(what, r.status, r.reason);
			return r.data;
		}
	}

	// INFO (3.1), or null from a radio that doesn't speak the protocol
	async info() {
		let d;
		try {
			d = await this.op("info", [OP.INFO]);
		} catch (e) {
			if (e instanceof FastError) return null;
			throw e;
		}
		if (d.length < 26 || d[0] !== 1) return null;
		this.limits = {
			version: d[0], staging: !!(d[1] & 1), writable: !!(d[1] & 2), block: u16le(d, 2), sums: d[4], data: d[5],
			read: u16le(d, 6), eeSize: u32le(d, 8), flashStart: u32le(d, 12), end: u32le(d, 16), base: u32le(d, 20),
			stageMax: u16le(d, 24),
			// sm00Z: the store: sectors a copy has room for, those the active one uses (0: none yet), its sequence number
			store: d.length >= 34 && d[1] & 4 ? { active: !!(d[1] & 8), sectors: u16le(d, 26), used: u16le(d, 28), seq: u32le(d, 30),
				limits: storeLimits(d) } : null,
		};
		return this.limits;
	}

	// The CRC and blank flag of each block from addr: [{addr, crc, blank}]
	async sums(addr, count) {
		const out = [];
		for (let i = 0; i < count;) {
			const n = Math.min(this.limits.sums, count - i), a = addr + i * BLOCK;
			const d = await this.op("sums", [OP.SUMS, ...le32(a), n]);
			const mask = u16le(d, 5);
			for (let k = 0; k < n; k++) out.push({ addr: a + k * BLOCK, crc: u32le(d, 7 + 4 * k), blank: !!(mask & (1 << k)) });
			i += n;
		}
		return out;
	}

	// One block's 4096 bytes. A block that changes while it is read (its length or CRC moves) is read again
	async read(addr) {
		for (let tries = 0; tries < 3; tries++) {
			let stream = new Uint8Array(0), len = -1, crc = 0, changed = false;
			while (len < 0 || stream.length < len) {
				const d = await this.op("read", [OP.READ, ...le32(addr), ...u16(stream.length)]);
				if (d[4] === FORMAT_BLANK) return new Uint8Array(BLOCK).fill(0xFF);
				const l = u16le(d, 5), c = u32le(d, 7);
				if (len >= 0 && (l !== len || c !== crc)) {
					changed = true;
					break;
				}
				len = l;
				crc = c;
				stream = concat(stream, d.subarray(14));	// after the offset, a reserved byte (3.3)
			}
			if (changed) continue;
			const out = decodeBlock(stream, BLOCK);
			if (crc32(out) === crc) return out;
		}
		throw new FastError("read", "changing", 0);
	}

	// A lost answer may mean the session opened, and a second BEGIN would be refused: end it and open it again
	async begin(staged) {
		let d;
		try {
			d = await this.op("begin", [OP.BEGIN, Number(staged)]);	// 2: the store
		} catch (e) {
			if (!lostAnswer(e)) throw e;
			note("fast write: BEGIN answer lost, session ended and opened again");
			await this.abort();
			d = await this.op("begin", [OP.BEGIN, Number(staged)]);
		}
		return u16le(d, 0);
	}

	// One block: BLOCK, its stream in DATA windows of 8, then END. A window that goes wrong sends the block again,
	// one DATA at a time (3.6)
	async write(addr, bytes) {
		const crc = crc32(bytes), blank = isBlank(bytes), stream = blank ? new Uint8Array(0) : encodeBlock(bytes);
		for (let window = WINDOW, lost = 0; ;) {
			try {
				await this.op("block", [OP.BLOCK, ...le32(addr), blank ? FORMAT_BLANK : FORMAT_LZ4, ...u16(stream.length), ...le32(crc)]);
				if (!blank && !(await this.data(stream, window))) {
					if (window === 1) throw new FastError("data", "refused", REASON.STREAM);
					note("fast write: window failed, block sent again one DATA at a time", { addr });
					window = 1;
					continue;
				}
				// END writes the flash: a sector erase can take 400 ms, two of them in direct mode
				await this.op("end", [OP.END], { timeout: 5000 });
				return stream.length;
			} catch (e) {
				// END after a lost answer is refused (3.4): the block is sent again
				if (!lostAnswer(e) || lost++ >= 2) throw e;
				note(`fast write: ${e.what.toUpperCase()} answer lost, block sent again`, { addr });
			}
		}
	}

	// The stream's DATA requests, window at a time; false when an answer is missing or refused
	async data(stream, window) {
		const per = this.limits.data;
		for (let off = 0; off < stream.length;) {
			const seqs = [], frames = [];
			for (let k = 0; k < window && off < stream.length; k++) {
				const n = Math.min(per, stream.length - off), seq = this.next();
				frames.push(frame(CMD, seq, Uint8Array.from([OP.DATA, ...u16(off), ...stream.subarray(off, off + n)])));
				seqs.push(seq);
				off += n;
			}
			this.s.clear();
			const all = concat(...frames);
			this.wire += all.length;
			this.requests += frames.length;
			await this.s.write(all);
			const got = await this.answers(seqs);
			if (got.some((r) => !r || r.status !== 0)) return false;
		}
		return true;
	}

	// A lost answer: STATUS tells whether the COMMIT came (committing, done or failed) or the session still waits for it
	async commit() {
		for (let lost = 0; ;) {
			try {
				await this.op("commit", [OP.COMMIT], { timeout: 5000 });
				return;
			} catch (e) {
				if (!lostAnswer(e) || lost++ >= 2) throw e;
			}
			const st = await this.status();
			if (st.state === 3 || st.state === 4) return;
			if (st.state === 5) throw new FastError("commit", 7, st.reason);
			if (st.state !== 1) throw new FastError("commit", "no answer");
			note("fast write: COMMIT answer lost before it came, sent again");
		}
	}

	async status() {
		const d = await this.op("status", [OP.STATUS]);
		return { state: d[0], mode: d[1], blocks: u16le(d, 2), copied: u16le(d, 4), reason: d[6] };
	}

	async abort() {
		try {
			await this.op("abort", [OP.ABORT]);
		} catch {
			// nothing open, or the radio gone: the session times out by itself
		}
	}
}
