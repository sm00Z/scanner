// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z (firmware: docs/spec/pagers.md 4, key 0x8109): the owner's pagers. In the model: general.pagers, { only, list:
// [{ number, name }] } or null: whether Tools > Pagers listens for theirs alone at first, and whose they are
export const PAGERS_KEY = 0x8109, PAGERS_MAX = 32, PAGER_NAME_LEN = 12, PAGER_NUMBER_MAX = 2097151;
const BYTES = 4 + PAGER_NAME_LEN;
const plain = (s) => String(s ?? "").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[\u2018\u2019]/g, "'").normalize("NFD").replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim();

// One pager a line: "1234567 = Station 4", "1234567 Station 4", or two columns of a spreadsheet. { list, problems:
// [{ line, kind: "form" | "range" | "twice" | "many", text }], cut }
export function parsePagers(text) {
	const out = { list: [], problems: [], cut: 0 }, seen = new Set();
	String(text ?? "").split(/\r?\n/).forEach((raw, i) => {
		const line = plain(raw.replace(/\t/g, " "));
		if (!line) return;
		const bad = (kind) => out.problems.push({ line: i + 1, kind, text: line });
		const m = /^(\d+)\s*(?:[=:,;-]\s*)?(.*)$/.exec(line);
		if (!m) return bad("form");
		const number = Number(m[1]), name = m[2];
		if (number > PAGER_NUMBER_MAX) return bad("range");
		if (seen.has(number)) return bad("twice");
		if (out.list.length >= PAGERS_MAX) return bad("many");
		seen.add(number);
		if (name.length > PAGER_NAME_LEN) out.cut++;
		out.list.push({ number, name: name.slice(0, PAGER_NAME_LEN).trim() });
	});
	return out;
}
export const pagersText = (list) => (list ?? []).map((p) => (p.name ? `${p.number} = ${p.name}` : String(p.number))).join("\n");

export function decodePagers(b) {
	if (!b || b.length < 1 + BYTES) return null;
	const list = [];
	for (let o = 1; o + BYTES <= b.length && list.length < PAGERS_MAX; o += BYTES) {
		let name = "";
		for (let i = 0; i < PAGER_NAME_LEN && b[o + 4 + i]; i++) name += String.fromCharCode(b[o + 4 + i]);
		list.push({ number: (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0, name });
	}
	return { only: b[0] === 1, list };
}
export function pagersBytes(p) {
	const list = (p?.list ?? []).slice(0, PAGERS_MAX);
	if (!list.length) return null;
	const out = new Uint8Array(1 + list.length * BYTES);
	out[0] = p.only ? 1 : 0;
	list.forEach((x, i) => {
		const o = 1 + i * BYTES;
		for (let k = 0; k < 4; k++) out[o + k] = (x.number >>> (8 * k)) & 0xFF;
		[...plain(x.name).slice(0, PAGER_NAME_LEN)].forEach((c, k) => (out[o + 4 + k] = c.charCodeAt(0)));
	});
	return out;
}
