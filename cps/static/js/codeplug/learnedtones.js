// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z (firmware: docs/spec/paging.md 4, key 0x810B): the pager tones the radio learned. In the model: m.learnedTones,
// [{ name, a, b, aS, bS, dtmf, voice, count, channel, group }], a, b, aS, bS and dtmf as a department's (firetones.js),
// channel the channel's record (null: heard on the VFO, or its channel is gone), group the talk group's number or 0
import { decodeArea, deleteValue, getValue, putArea, setValue } from "./kv.js?v=c63016a2a8";
import { FIRE_NAME, FIRE_PER_CHANNEL, QC2_GROUPS, fireChannel, fireTonesAt, putFireTones } from "./firetones.js?v=b7bf0bf196";

export const LEARNED_KEY = 0x810B, LEARNED_MAX = 16, LEARNED_BYTES = 24;
const VOICE = 1;

export function decodeLearned(m, bytes) {
	const v = getValue(decodeArea(bytes).entries, LEARNED_KEY), by = new Map(m.channels.map((c) => [c.number, c]));
	m.learnedTones = [];
	for (let o = 0; v && o + LEARNED_BYTES <= v.length && m.learnedTones.length < LEARNED_MAX; o += LEARNED_BYTES) {
		let name = "";
		for (let i = 14; i < 14 + FIRE_NAME && v[o + i]; i++) name += String.fromCharCode(v[o + i]);
		m.learnedTones.push({ name, ...fireTonesAt(v, o), voice: !!(v[o + 6] & VOICE), count: v[o + 7],
			channel: by.get(v[o + 8] | v[o + 9] << 8) ?? null, group: v[o + 10] | v[o + 11] << 8 | v[o + 12] << 16 });
	}
}

export function learnedBytes(m) {
	const list = (m.learnedTones ?? []).slice(0, LEARNED_MAX);
	if (!list.length) return null;
	const out = new Uint8Array(list.length * LEARNED_BYTES);
	list.forEach((x, i) => {
		const o = i * LEARNED_BYTES, ch = m.channels.includes(x.channel) ? x.channel.number ?? 0 : 0;
		putFireTones(out, o, x);
		out[o + 6] = x.voice ? VOICE : 0;
		out[o + 7] = x.count;
		out.set([ch & 0xFF, ch >> 8, x.group & 0xFF, x.group >> 8 & 0xFF, x.group >> 16 & 0xFF], o + 8);
		[...x.name].slice(0, FIRE_NAME).forEach((c, k) => { out[o + 14 + k] = c.charCodeAt(0) < 256 ? c.charCodeAt(0) : 0x3F; });
	});
	return out;
}

// After the channels' numbers are given. A settings area of a newer version is left alone
export function encodeLearned(m, bytes) {
	const area = decodeArea(bytes), had = getValue(area.entries, LEARNED_KEY), want = learnedBytes(m);
	if (area.state === "newer" || (!had && !want) || (had && want && had.length === want.length && want.every((x, i) => x === had[i]))) return;
	putArea(bytes, want ? setValue(area.entries, LEARNED_KEY, want) : deleteValue(area.entries, LEARNED_KEY));
}

// The standard tones a learned page's are closest to: { a, b } in Hz, or null when one is too far from any. Digital
// voice moves a pitch by up to 1.4 %, about half the way to the next standard one: a guess
export function nearestStandard(x) {
	if (x.dtmf || !x.a) return null;
	const all = QC2_GROUPS.flatMap(([, tones]) => tones);
	const near = (hz) => all.reduce((best, s) => (Math.abs(s - hz) < Math.abs(best - hz) ? s : best));
	const ok = (hz) => Math.abs(near(hz) - hz) <= hz * (x.voice ? 0.015 : 0.006);
	return ok(x.a) && (!x.b || ok(x.b)) ? { a: near(x.a), b: x.b ? near(x.b) : 0 } : null;
}

// A learned page into the departments' table, listened for on the channel it was heard on. What it can't: "name" (it has
// none), "table" (full), "channel" (the channel listens for all it can)
export function learnedToTable(m, x, max) {
	if (!x.name) return "name";
	if (m.fireTones.length >= max) return "table";
	const c = m.channels.includes(x.channel) && fireChannel(x.channel) ? x.channel : null;
	if (c && (c.fire ?? []).length >= FIRE_PER_CHANNEL) return "channel";
	const d = { name: x.name.toUpperCase(), group: "", a: x.a, b: x.b, aS: x.aS, bS: x.bS, dtmf: x.dtmf };
	m.fireTones.push(d);
	if (c) c.fire = [...(c.fire ?? []), d];
	m.learnedTones = m.learnedTones.filter((y) => y !== x);
	return null;
}
