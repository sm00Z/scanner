// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z (firmware: docs/spec/ten-codes.md, keys 0x8107 and 0x8108): the owner's own radio codes. In the model:
// general.tenCodes, a list of { code, name } in the radio's order, or null: the 10-codes, before the radio's common ones;
// general.localCodes, { kind, list } or null: what "Code 1, 2, 3" are here, LOCAL.*, and the owner's

export const TEN_CODES_KEY = 0x8107, LOCAL_CODES_KEY = 0x8108;
export const TEN_CODES_MAX = 60, LOCAL_CODES_MAX = 25, TEN_CODE_LEN = 10, TEN_NAME_LEN = 22;
export const LOCAL = { response: 0, places: 1, none: 2 };
const BYTES = TEN_CODE_LEN + TEN_NAME_LEN;

// What the radio's font takes
const plain = (s) => String(s ?? "").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[\u2018\u2019]/g, "'").normalize("NFD").replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim();

// 0 to 99 of a "10-n" the radio's own list has too, else -1 (those come first)
export const tenNumber = (code) => (/^10-(0|[1-9]\d?)$/.test(code) ? Number(code.slice(3)) : -1);
const endNumber = (code) => Number(/(\d+)\D*$/.exec(code)?.[1] ?? -1);
const sortBy = (list, num) => list.map((c, i) => [c, i]).sort(([a, i], [b, j]) => num(a.code) - num(b.code) || i - j).map(([c]) => c);
export const sortCodes = (list) => sortBy(list, tenNumber);
export const sortLocal = (list) => sortBy(list, endNumber);

// A 10-code a spreadsheet took for a date: "4-Oct", "Oct-50", or the day's number (days since 1899-12-30). It reads 10-1
// to 10-31 as a day of October, 10-32 and up as October of 1932 to 1999
export function undate(code) {
	let m;
	if ((m = /^0?(\d{1,2})-Oct$/i.exec(code))) return `10-${Number(m[1])}`;
	if ((m = /^Oct-(\d\d)$/i.exec(code))) return `10-${Number(m[1])}`;
	if (/^\d{5}(\.0+)?$/.test(code)) {
		const d = new Date(Date.UTC(1899, 11, 30) + Number(code) * 86400000), y = d.getUTCFullYear();
		if (d.getUTCMonth() === 9) return `10-${d.getUTCDate() === 1 && y >= 1932 && y <= 1999 ? y - 1900 : d.getUTCDate()}`;
	}
	return code;
}

// rows: [{ line, code, name, to }], to "ten", "local" or null (told by the code's form). { ten, local, problems, cut }:
// problems [{ line, kind: "form" | "long" | "twice" | "many", code, n }], cut how many meanings were shortened
export function collect(rows) {
	const out = { ten: [], local: [], problems: [], cut: 0 }, seen = { ten: new Set(), local: new Set() };
	for (const r of rows) {
		const bad = (kind, code, n = 0) => out.problems.push({ line: r.line, kind, code, n });
		let code = undate(plain(r.code)).replace(/^10-0(\d)$/, "10-$1");	// 10-04 is 10-4
		const name = plain(r.name);
		if (!code || !name) { bad("form", `${code} ${name}`.trim()); continue; }
		const to = r.to ?? (/^10-/.test(code) ? "ten" : /^((code|loc|location)[ -]?)?\d+[A-Za-z]?$/i.test(code) ? "local" : "ten");
		if (to === "local" && /^\d+[A-Za-z]?$/.test(code)) code = `Code ${code}`;
		const max = to === "ten" ? TEN_CODES_MAX : LOCAL_CODES_MAX;
		if (code.length > TEN_CODE_LEN) { bad("long", code, TEN_CODE_LEN); continue; }
		if (seen[to].has(code.toLowerCase())) { bad("twice", code); continue; }
		if (out[to].length >= max) { bad("many", code, max); continue; }
		seen[to].add(code.toLowerCase());
		if (name.length > TEN_NAME_LEN) out.cut++;
		out[to].push({ code, name: name.slice(0, TEN_NAME_LEN).trim() });
	}
	out.ten = sortCodes(out.ten);
	out.local = sortLocal(out.local);
	return out;
}

// One code a line: "10-50 Accident", "Signal 5 = Fire", "Code 3: lights and siren", or two columns of a spreadsheet
export function parseLines(text, to) {
	const rows = [];
	String(text ?? "").split(/\r?\n/).forEach((raw, i) => {
		if (!raw.trim()) return;
		const line = plain(raw);
		const m = /^\s*([^\t=:]+?)\s*[\t=:]\s*(.+)$/.exec(raw)
			?? /^(10-\d+[A-Za-z]?)(?:\s*-\s+|\s+)(.+)$/.exec(line) ?? /^([A-Za-z]+[ -]\d+[A-Za-z]?)(?:\s*-\s+|\s+)(.+)$/.exec(line) ?? /^(\S*\d\S*)(?:\s+-\s+|\s+)(.+)$/.exec(line);
		rows.push(m ? { line: i + 1, code: m[1], name: m[2], to } : { line: i + 1, code: line, name: "", to });
	});
	return collect(rows);
}
export const codesText = (list) => (list ?? []).map((c) => `${c.code} = ${c.name}`).join("\n");

// --- A spreadsheet: the columns Kind, Code, Meaning ---
export const KINDS = ["10-code", "Location code", "Response code"];
const COLUMNS = ["Kind", "Code", "Meaning"];
const kindOf = (s) => (/^10|ten/i.test(s) ? "ten" : /loc|place|lugar/i.test(s) ? "places" : /resp|status|estado/i.test(s) ? "response" : null);

export function sheetRows(tenCodes, localCodes) {
	const local = KINDS[localCodes?.kind === LOCAL.places ? 1 : 2];
	return [COLUMNS, ...(tenCodes ?? []).map((c) => [KINDS[0], c.code, c.name]), ...(localCodes?.list ?? []).map((c) => [local, c.code, c.name])];
}

// Rows of cells, with or without that first row, its columns in any order, or a code and its meaning alone. { ten, local,
// kind (LOCAL.* or null: not told), problems, cut }: "mixed" when both kinds of local codes are in one file (the first stays)
export function readSheet(cells) {
	const head = (cells.find((r) => r.some((c) => plain(c))) ?? []).map((c) => plain(c).toLowerCase());
	const find = (re) => head.findIndex((c) => re.test(c));
	let at = { kind: find(/^(kind|type|tipo|list)$/), code: find(/^((location|response|ten|radio|10).?)?(code|c.?digo|signal|number)s?$/), name: find(/^(meaning|name|place|location|description|significado|lugar|text)s?$/) };
	const titled = at.code >= 0 && at.name >= 0;
	if (!titled) at = head.length >= 3 && kindOf(head[0]) ? { kind: 0, code: 1, name: 2 } : { kind: -1, code: 0, name: 1 };
	let kind = null, first = titled;
	const rows = [], mixed = [];
	cells.forEach((r, i) => {
		if (!r.some((c) => plain(c))) return;
		if (first) { first = false; return; }
		const k = at.kind >= 0 ? kindOf(plain(r[at.kind])) : null, code = plain(r[at.code]);
		if (!code && !plain(r[at.name])) return;	// a kind alone: a row not filled in
		if (k === "places" || k === "response") {
			if (kind != null && kind !== LOCAL[k]) return void mixed.push({ line: i + 1, kind: "mixed", code, n: 0 });
			kind = LOCAL[k];
		}
		rows.push({ line: i + 1, code, name: r[at.name], to: k == null ? null : k === "ten" ? "ten" : "local" });
	});
	const out = collect(rows);
	out.problems = [...out.problems, ...mixed].sort((a, b) => a.line - b.line);
	return { ...out, kind };
}

// --- The records ---
function records(b, from, max) {
	const out = [];
	for (let o = from; b && o + BYTES <= b.length && out.length < max; o += BYTES) {
		const text = (at, n) => { let s = ""; for (let i = 0; i < n && b[at + i]; i++) s += String.fromCharCode(b[at + i]); return s; };
		const code = plain(text(o, TEN_CODE_LEN));
		if (!code) break;	// the radio stops there too
		out.push({ code, name: plain(text(o + TEN_CODE_LEN, TEN_NAME_LEN)) });
	}
	return out;
}
function put(list, from) {
	const out = new Uint8Array(from + list.length * BYTES);
	list.forEach((c, i) => {
		const o = from + i * BYTES;
		[...plain(c.code).slice(0, TEN_CODE_LEN)].forEach((x, k) => (out[o + k] = x.charCodeAt(0)));
		[...plain(c.name).slice(0, TEN_NAME_LEN)].forEach((x, k) => (out[o + TEN_CODE_LEN + k] = x.charCodeAt(0)));
	});
	return out;
}
const filled = (codes) => (codes ?? []).filter((c) => plain(c.code));

export const decodeTenCodes = (b) => { const l = records(b, 0, TEN_CODES_MAX); return l.length ? l : null; };
export function tenCodesBytes(codes) {
	const list = sortCodes(filled(codes)).slice(0, TEN_CODES_MAX);
	return list.length ? put(list, 0) : null;
}
export const decodeLocalCodes = (b) => (b?.length ? { kind: b[0] <= LOCAL.none ? b[0] : LOCAL.response, list: records(b, 1, LOCAL_CODES_MAX) } : null);
export function localCodesBytes(l) {
	const list = sortLocal(filled(l?.list)).slice(0, LOCAL_CODES_MAX), kind = l?.kind ?? LOCAL.response;
	if (!list.length && kind === LOCAL.response) return null;	// as the radio does without the record
	const out = put(list, 1);
	out[0] = kind;
	return out;
}
