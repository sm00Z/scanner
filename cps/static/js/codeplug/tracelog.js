// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The radio's debugging log (the firmware's core/storage/tracelog.c, docs/spec/debug-log.md): its entries as a text file, one line
// each, in the words of the firmware project's tests/emulator/air.c, so that a recording made with a USB receiver can be laid beside it
import { u16le, u32le } from "../flasher/bytes.js?v=b13dcbcbc9";

const ON = 1, TIME = 2, BLOCK = 16, PACKET = 17, TUNE = 18, REFUSE = 19, LEAVE = 20, UNITS = 21, COUNT = 22;
const FOR = ["control channel", "group", "unit", "our call", "a look at another site"];	// P25_FOLLOW_TUNE_*, TRACE_TUNE_LOOK
const WHY_NOT = ["", "encrypted", "two-slot channel", "channel identifier unknown", "out of the receiver's range"];	// P25_REFUSE_*
const WHY_LEFT = ["over", "encrypted", "another call", "look: no voice", "not this call", "silent"];	// p25_follow.c LEAVE_*
const DUID = { 0: "HDU", 3: "TDU", 5: "LDU", 7: "TSDU", 10: "LDU", 12: "PDU", 15: "TDULC", 0x40: "slot voice", 0x41: "slot end", 0x42: "slot free", 0x43: "slot encrypted" };

const hex = (b) => Array.from(b, (x) => x.toString(16).toUpperCase().padStart(2, "0")).join("");
const nac = (d, o) => u16le(d, o).toString(16).toUpperCase().padStart(3, "0");
const be = (d, o, n) => d.slice(o, o + n).reduce((v, x) => v * 256 + x, 0);
const channel = (c) => `${c >> 12}-${c & 0xFFF}`;

// The calls a site announces, in words; everything else only as it came
function call(d) {
	const op = d[0] & 0x3F;
	if (d[1] > 1) return "";
	if (op === 0) return `call group ${be(d, 5, 2)} from ${be(d, 7, 3)} on ${channel(be(d, 3, 2))}`;
	if (op === 2) return `calls group ${be(d, 4, 2)} on ${channel(be(d, 2, 2))}, group ${be(d, 8, 2)} on ${channel(be(d, 6, 2))}`;
	if (op === 3) return `call group ${be(d, 8, 2)} on ${channel(be(d, 4, 2))}`;
	return "";
}

// kind, d (its 18 bytes): what one entry says. clock: a time of the radio's own clock (ms) as text
export function words(kind, d, clock) {
	switch (kind) {
		case ON: return `log on${u16le(d, 4) ? `, ${u16le(d, 4)} entries lost before` : ""}`;
		case TIME: return `time${u16le(d, 4) ? `, ${u16le(d, 4)} entries lost so far` : ""}`;
		case BLOCK: return `block ${hex([d[0] & 0x3F])} ${hex([d[1]])} ${hex(d.slice(0, 10))} nac ${nac(d, 10)} ${call(d)}`.trimEnd();
		case PACKET: {
			const op = d[7] & 0x3F, text = op === 0 && d[2] <= 1 ? `call group ${be(d, 16, 2)} from ${be(d, 3, 3)} on ${channel(be(d, 12, 2))}` : "";
			return `packet ${hex([op])} ${hex([d[2]])} ${hex(d.slice(0, 10))} ${hex(d.slice(10, 18))} ${text}`.trimEnd();
		}
		case TUNE: return `tune ${(u32le(d, 0) / 1e6).toFixed(6)} ${FOR[d[8]] ?? d[8]}${u32le(d, 4) ? ` ${u32le(d, 4)}` : ""}`;
		case REFUSE: return `not followed group ${u16le(d, 0)}: ${WHY_NOT[d[2]] ?? d[2]}`;
		case LEAVE: return `left group ${u16le(d, 0)}: ${WHY_LEFT[d[2]] ?? d[2]}`;
		case UNITS: return `voice channel ${DUID[d[4]] ?? hex([d[4]])} x${u16le(d, 2)} since ${clock(u32le(d, 5))}${d[4] & 0x40 ? "" : ` nac ${nac(d, 0)}`}`;
		case COUNT: return `count ${u32le(d, 0)} blocks read, ${u32le(d, 4)} damaged`;
		default: return `entry ${kind} ${hex(d)}`;
	}
}

// entries, the newest first as the radio sends them: [{entry, ms, kind, level, data}]. zone: minutes the times are ahead of UTC
export function traceText(entries, { zone = -new Date().getTimezoneOffset(), about = [] } = {}) {
	const all = entries.filter((e) => e.kind).sort((a, b) => a.entry - b.entry), out = [];
	const sign = zone < 0 ? "-" : "+", two = (n) => String(Math.floor(n)).padStart(2, "0");
	const utc = (e) => (e.kind === ON || e.kind === TIME ? u32le(e.data, 0) : 0);
	for (let at = 0; at < all.length;) {
		// From one start of the radio's clock to the next: one time known in it dates them all
		let end = at + 1;
		while (end < all.length && all[end].ms + 2000 >= all[end - 1].ms) end++;	// (two tasks write: a little out of order)
		const known = all.slice(at, end).find(utc);
		const clock = (ms) => (known ? new Date(utc(known) * 1000 + ms - known.ms + zone * 60000).toISOString().slice(0, 23).replace("T", " ") : `${(ms / 1000).toFixed(3)} s`);
		if (at) out.push("");
		for (const e of all.slice(at, end)) out.push(`${clock(e.ms)} ${e.level ? `-${e.level}` : "-"} ${words(e.kind, e.data, clock)}`);
		at = end;
	}
	return [...about, `${all.length} entries. Times: UTC${sign}${two(Math.abs(zone) / 60)}:${two(Math.abs(zone) % 60)}, or seconds since the radio was turned on where it had no clock.`,
		"Each line: time, signal in dBm, what it is.", "", ...out, ""].join("\r\n");
}
