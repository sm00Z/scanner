// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z (firmware: docs/spec/satellites.md 1, key 0x810C): the satellites whose passes the radio works out, with their orbit
// data. In the model: m.satellites, [{ name, catalog, freqs: [[hz, use]], orbit }], orbit null without data, else the numbers of
// ORBIT below as the radio keeps them. Key 0x810D (which passes aren't told) is the radio's: never touched here.
// Orbit data comes from celestrak.org, one file for a click, or from a file (CSV, JSON or two-line elements)
import { decodeArea, deleteValue, getValue, putArea, setValue } from "./kv.js?v=c63016a2a8";
import { u16le, u32le } from "../flasher/bytes.js?v=b13dcbcbc9";

export const SATELLITES_KEY = 0x810C, SATELLITES_MAX = 10, SATELLITES_BYTES = 72, SAT_NAME = 12, SAT_FREQS = 4;
export const SAT_USES = ["voice", "pictures", "data"];
export const GOOD_DAYS = 14, USED_DAYS = 30;	// the radio says from here on that it is old, and no longer uses it
const SECONDS = 86400;

// Those with an FM signal that a plain radio receives (AMSAT's list of December 2026)
export const KNOWN = [
	{ name: "ISS", catalog: 25544, freqs: [[437800000, 0], [145800000, 0], [437550000, 1], [145825000, 2]] },
	{ name: "SO-50", catalog: 27607, freqs: [[436795000, 0]] },
	{ name: "AO-123", catalog: 61781, freqs: [[435400000, 0]] },
	{ name: "RS95S", catalog: 67291, freqs: [[436950000, 0]] },
	{ name: "PO-101", catalog: 43678, freqs: [[145900000, 0]] },
	{ name: "AO-91", catalog: 43017, freqs: [[145960000, 0]] },
];

// ORBIT: catalog number aside, what a record holds from byte 36 on
const orbitAt = (v, o) => ({ epoch: u32le(v, o + 36), inclination: u32le(v, o + 40), node: u32le(v, o + 44), perigee: u32le(v, o + 48), anomaly: u32le(v, o + 52),
	eccentricity: u32le(v, o + 56), motion: u32le(v, o + 60), dot: u32le(v, o + 64) | 0, fraction: u16le(v, o + 68) });

export function decodeSatellites(m, bytes) {
	const v = getValue(decodeArea(bytes).entries, SATELLITES_KEY);
	m.satellites = [];
	for (let o = 0; v && o + SATELLITES_BYTES <= v.length && m.satellites.length < SATELLITES_MAX && v[o]; o += SATELLITES_BYTES) {
		let name = "";
		for (let i = 0; i < SAT_NAME && v[o + i]; i++) name += String.fromCharCode(v[o + i]);
		const freqs = [], orbit = orbitAt(v, o);
		for (let i = 0; i < SAT_FREQS && u32le(v, o + 12 + 4 * i); i++) freqs.push([u32le(v, o + 12 + 4 * i), v[o + 28 + i]]);
		m.satellites.push({ name, catalog: u32le(v, o + 32), freqs, orbit: orbit.epoch ? orbit : null });
	}
}

export function satellitesBytes(m) {
	const list = (m.satellites ?? []).slice(0, SATELLITES_MAX);
	if (!list.length) return null;
	const out = new Uint8Array(list.length * SATELLITES_BYTES), d = new DataView(out.buffer);
	list.forEach((s, i) => {
		const o = i * SATELLITES_BYTES, x = s.orbit;
		[...s.name].slice(0, SAT_NAME).forEach((c, k) => { out[o + k] = c.charCodeAt(0) < 256 ? c.charCodeAt(0) : 0x3F; });
		s.freqs.slice(0, SAT_FREQS).forEach(([hz, use], k) => { d.setUint32(o + 12 + 4 * k, hz, true); out[o + 28 + k] = use; });
		d.setUint32(o + 32, s.catalog, true);
		if (!x) return;
		[x.epoch, x.inclination, x.node, x.perigee, x.anomaly, x.eccentricity, x.motion].forEach((n, k) => d.setUint32(o + 36 + 4 * k, n, true));
		d.setInt32(o + 64, x.dot, true);
		d.setUint16(o + 68, x.fraction, true);
	});
	return out;
}

// A settings area of a newer version is left alone
export function encodeSatellites(m, bytes) {
	const area = decodeArea(bytes), had = getValue(area.entries, SATELLITES_KEY), want = satellitesBytes(m);
	if (area.state === "newer" || (!had && !want) || (had && want && had.length === want.length && want.every((x, i) => x === had[i]))) return;
	putArea(bytes, want ? setValue(area.entries, SATELLITES_KEY, want) : deleteValue(area.entries, SATELLITES_KEY));
}

// --- Orbit data ---

const DEGREE = 1e6, DOT_MAX = 0.01;	// (more is one about to come down: the radio takes no more, core/satellite/orbit.c)
// The numbers of one satellite; null when they can't be one's
function orbitOf({ epoch, inclination, node, perigee, anomaly, eccentricity, motion, dot }) {
	const all = [epoch, inclination, node, perigee, anomaly, eccentricity, motion, dot];
	if (!all.every(Number.isFinite) || epoch < 946684800 || epoch > 4102444800 || inclination < 0 || inclination > 180 || eccentricity < 0 || eccentricity >= 1 ||
		motion < 0.5 || motion > 18 ) return null;
	const turn = (x) => Math.round((((x % 360) + 360) % 360) * DEGREE) % (360 * DEGREE);
	let whole = Math.floor(epoch), fraction = Math.round((epoch - whole) * 65536);
	if (fraction > 65535) whole++, fraction = 0;
	return { epoch: whole, inclination: Math.round(inclination * DEGREE), node: turn(node), perigee: turn(perigee), anomaly: turn(anomaly), eccentricity: Math.round(eccentricity * 1e7),
		motion: Math.round(motion * 1e8), dot: Math.round(Math.max(-DOT_MAX, Math.min(DOT_MAX, dot)) * 1e8), fraction };
}

// "2026-12-29T15:14:59.331552", UTC, as seconds since 1970 (Date keeps only milliseconds)
function utc(text) {
	const x = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d:\d\d)(\.\d+)?Z?$/.exec(String(text ?? "").trim());
	return x ? Date.parse(`${x[1]}T${x[2]}Z`) / 1000 + Number(x[3] ?? 0) : NaN;
}

const omm = (r) => orbitOf({ epoch: utc(r.EPOCH), inclination: Number(r.INCLINATION || NaN), node: Number(r.RA_OF_ASC_NODE || NaN), perigee: Number(r.ARG_OF_PERICENTER || NaN),
	anomaly: Number(r.MEAN_ANOMALY || NaN), eccentricity: Number(r.ECCENTRICITY || NaN), motion: Number(r.MEAN_MOTION || NaN), dot: Number(r.MEAN_MOTION_DOT || 0) });

// Two-line elements: columns, a checksum at the end of each line
const sum = (l) => [...l.slice(0, 68)].reduce((n, c) => n + (c >= "0" && c <= "9" ? Number(c) : c === "-" ? 1 : 0), 0) % 10;
function catalogOf(text) {	// 5 digits, or a letter for the first two (Alpha-5: A0001 is 100001)
	const s = text.trim(), at = "ABCDEFGHJKLMNPQRSTUVWXYZ".indexOf(s[0]);
	return at < 0 ? Number(s) : (at + 10) * 10000 + Number(s.slice(1));
}
function twoLines(a, b) {
	if (a.length < 69 || b.length < 69 || sum(a) !== Number(a[68]) || sum(b) !== Number(b[68]) || a.slice(2, 7) !== b.slice(2, 7)) return null;
	const yy = Number(a.slice(18, 20)), year = yy < 57 ? 2000 + yy : 1900 + yy;
	const orbit = orbitOf({ epoch: Date.UTC(year, 0, 1) / 1000 + (Number(a.slice(20, 32)) - 1) * SECONDS, inclination: Number(b.slice(8, 16)), node: Number(b.slice(17, 25)),
		eccentricity: Number(`0.${b.slice(26, 33).trim()}`), perigee: Number(b.slice(34, 42)), anomaly: Number(b.slice(43, 51)), motion: Number(b.slice(52, 63)),
		dot: Number(a.slice(33, 43).replace(/\s/g, "")) });
	return orbit && { catalog: catalogOf(a.slice(2, 7)), orbit };
}

// A line of a CSV file (csv.js holds the codeplug's tables, and with them the codeplug: not from here)
const cells = (line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((x) => (x[1] != null ? x[1].replaceAll('""', '"') : x[2]));

// A file's satellites: [{ catalog, name, orbit }], the newest data of each; [] when it isn't such a file
export function parseOrbits(text) {
	const out = new Map(), put = (catalog, name, orbit) => {
		if (!orbit || !Number.isInteger(catalog) || catalog < 1 || catalog > 0xFFFFFFFF) return;
		const had = out.get(catalog);
		if (!had || had.orbit.epoch < orbit.epoch) out.set(catalog, { catalog, name: String(name ?? "").trim(), orbit });
	};
	const s = String(text ?? "").replace(/^\uFEFF/, "");
	if (/^\s*[[{]/.test(s)) {
		let rows;
		try {
			rows = [JSON.parse(s)].flat();
		} catch {
			return [];
		}
		for (const r of rows) if (r && typeof r === "object") put(Number(r.NORAD_CAT_ID), r.OBJECT_NAME, omm(r));
	} else if (/^[^\n]*\bNORAD_CAT_ID\b/.test(s)) {
		const [head, ...rows] = s.split(/\r?\n/).filter(Boolean).map(cells);
		for (const row of rows) {
			const r = Object.fromEntries(head.map((k, i) => [k.trim(), row[i]]));
			put(Number(r.NORAD_CAT_ID), r.OBJECT_NAME, omm(r));
		}
	} else {
		const lines = s.split(/\r?\n/).map((l) => l.trimEnd());
		lines.forEach((l, i) => {
			if (!/^1 /.test(l) || !/^2 /.test(lines[i + 1] ?? "")) return;
			const x = twoLines(l, lines[i + 1]), name = lines[i - 1] ?? "";
			if (x) put(x.catalog, /^[12] /.test(name) ? "" : name.replace(/^0 /, ""), x.orbit);
		});
	}
	return [...out.values()];
}

export const ageDays = (orbit, now = Date.now()) => (orbit ? (now / 1000 - orbit.epoch) / SECONDS : null);

// --- celestrak.org ---
//
// Its rules: the same data at most once in two hours, or it refuses the whole address. What came is kept in this browser, so a
// satellite ticked later has its data without another request
const STORE = "sm00z-orbits", WAIT_MS = 2 * 3600e3, KEEP_MS = USED_DAYS * SECONDS * 1000;
export const AMATEUR = "amateur";	// the file with nearly all of them; else one satellite's number
export const orbitUrl = (what) => `https://celestrak.org/NORAD/elements/gp.php?${what === AMATEUR ? "GROUP=amateur" : `CATNR=${Number(what)}`}&FORMAT=csv`;

let memory = null;	// where a browser keeps nothing
export function kept(now = Date.now()) {
	let k = memory;
	try {
		k = JSON.parse(localStorage.getItem(STORE)) ?? k;
	} catch { /* blocked, or not ours */ }
	k = k && typeof k === "object" && k.asked && k.orbits ? k : { asked: {}, orbits: {} };
	for (const [c, x] of Object.entries(k.orbits)) if (!x?.epoch || now - x.epoch * 1000 > KEEP_MS) delete k.orbits[c];
	return k;
}
function keep(k) {
	memory = k;
	try {
		localStorage.setItem(STORE, JSON.stringify(k));
	} catch { /* kept until the page is closed */ }
}
export const keptOrbit = (catalog) => kept().orbits[catalog] ?? null;

// When `what` may be asked for again (a Date), or null: now. A clock set back doesn't lock it
export function mayAsk(what, now = Date.now()) {
	const at = kept(now).asked[what];
	return at && Math.abs(now - at) < WAIT_MS ? new Date(at + WAIT_MS) : null;	// (also when the clock was set back a little meanwhile)
}

// What a file brought: kept; how many satellites it has
export function keepOrbits(list, what = null, now = Date.now()) {
	const k = kept(now);
	for (const x of list) if (!k.orbits[x.catalog] || k.orbits[x.catalog].epoch <= x.orbit.epoch) k.orbits[x.catalog] = x.orbit;
	if (what != null) k.asked[what] = now;
	keep(k);
	return list.length;
}

// Newer data for the model's satellites, where there is some: how many got it
export function useOrbits(m, orbits = kept().orbits) {
	let n = 0;
	for (const s of m.satellites ?? []) {
		const x = orbits[s.catalog];
		if (x && (!s.orbit || x.epoch > s.orbit.epoch || (x.epoch === s.orbit.epoch && x.fraction > s.orbit.fraction))) s.orbit = { ...x }, n++;
	}
	return n;
}

// Throws an Error whose key is the page's text: "refused" (too often), "offline", "empty" (not a satellite it has)
export async function askOrbits(what, { get = (url) => fetch(url, { signal: AbortSignal.timeout(30000), referrerPolicy: "no-referrer", credentials: "omit" }) } = {}) {
	const failed = (key) => Object.assign(new Error(key), { key });
	let r, text;
	try {
		r = await get(orbitUrl(what), what);
		text = await r.text();
	} catch {
		throw failed("offline");
	}
	if (!r.ok) throw failed("refused");
	const list = parseOrbits(text);
	keepOrbits(list, what);	// (asked for, whatever came: not again at once)
	if (!list.length) throw failed(what === AMATEUR ? "refused" : "empty");
	return list;
}
