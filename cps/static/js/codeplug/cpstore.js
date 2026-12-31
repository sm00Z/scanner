// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The codeplug store (the firmware's docs/spec/codeplug-store.md): one copy of it as a file's bytes, and today's image
// (image.js) to and from it. In between are the "parts": every record as stored, by number, with no table or address.
//   parts: {used: Set of channel numbers, channels: Map n -> {record, tag, clist, list, system},
//           zones: Map slot (0 on) -> {name (16 bytes), channels: [n]}, contacts: Map n -> {record, mode, folder, system, zone},
//           lists: Map n -> {name, members: [n]}, systems: Map n (0 on) -> {value, secret, entries: [value]},
//           scanLists: Map n (0 on) -> value, settings: [{key, value}], eeprom: 64 KB, notes: [string]}

import { crc32 } from "../flasher/bytes.js?v=b13dcbcbc9";
import { CodeplugImage, EE, FL, isWide } from "./image.js?v=366cf1638f";
import { decodeArea, dedupe, encodeArea, familyIndex, familyKey, KV_ADDR, KV_SIZE, KV_HDR, putArea } from "./kv.js?v=c63016a2a8";
import {
	channelAddr, channelUsed, CH_SIZE, contactAddr, CONTACT_SIZE, decodeContact, limitsOf, listStored, OLD_LIMITS, setChannelUsed,
	setZoneUsed, storeList, zoneAddr, zoneLayout, zoneUsed, ZONE_RECORD,
} from "./records.js?v=006aa153a2";

export const SECTOR = 4096;
export const COPY_SECTORS = 512;	// one copy in the radio
const MAGIC = [0x52, 0x46, 0x43, 0x53], VERSION = 1, HDR = 32;

export const TYPE = {
	sums: 1, log: 2, channels: 3, chUsed: 4, zones: 5, contacts: 6, contactIndex: 7, contactEdited: 8, lists: 9, systems: 10,
	entries: 11, scanLists: 12, settings: 13, eeprom: 14, redo: 15,
};
// Type, record size, capacity: the tables of a store made here, in their order. A higher capacity needs no new format
export const TABLES = [
	[TYPE.sums, 4, 512], [TYPE.log, SECTOR, 4], [TYPE.channels, 128, 4000], [TYPE.chUsed, SECTOR, 1], [TYPE.zones, 256, 500],
	[TYPE.contacts, 32, 10000], [TYPE.contactIndex, 6, 10000], [TYPE.contactEdited, 2, 2048], [TYPE.lists, 544, 250],
	[TYPE.systems, 512, 128], [TYPE.entries, 80, 4000], [TYPE.scanLists, 640, 100], [TYPE.settings, SECTOR, 8],
	[TYPE.eeprom, SECTOR, 16], [TYPE.redo, SECTOR, 1],
];
const NO_SUM = [TYPE.sums, TYPE.log, TYPE.contactEdited, TYPE.redo];
export const STORE_LIMITS = {
	channels: 4000, zones: 500, zoneChannels: 80, contacts: 10000, rxLists: 250, rxListContacts: 256, systems: 128, entries: 4000,
	scanLists: 100, tag: 64, system: 496, entry: 68, scanList: 638,
};

const K = { system: 0x0100, secret: 0x0300, mode: 0x8025, contactSystem: 0x8028, folder: 0x8035, zone: 0x8036, clist: 0x8037, rec: 0x8104 };
const IN_RECORDS = [K.mode, K.contactSystem, K.folder, K.zone, K.clist, K.rec];

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (u16(b, o) | (u16(b, o + 2) << 16)) >>> 0;
const put16 = (b, o, v) => { b[o] = v & 0xFF; b[o + 1] = (v >> 8) & 0xFF; };
const put32 = (b, o, v) => { put16(b, o, v); put16(b, o + 2, v >>> 16); };

export class StoreError extends Error {
	constructor(what, detail = {}) {
		super(`codeplug store: ${what} ${JSON.stringify(detail)}`);
		this.what = what;
		this.detail = detail;
	}
}

// --- Parts to a store ---

export function partsToStore(p, tables = TABLES) {
	let used = 1;
	const dir = tables.map(([type, rec, cap]) => {
		const per = Math.floor(SECTOR / rec), sectors = Math.ceil(cap / per);
		const t = { type, rec, cap, per, first: used, sectors };
		used += sectors;
		return t;
	});
	if (used > COPY_SECTORS) throw new StoreError("too_big", { sectors: used });
	const b = new Uint8Array(used * SECTOR).fill(0xFF);
	const table = (type) => dir.find((t) => t.type === type);
	const at = (type, n) => {
		const t = table(type);
		if (!(n >= 0 && n < t.cap)) throw new StoreError("too_many", { type, number: n + 1, max: t.cap });
		const o = (t.first + Math.floor(n / t.per)) * SECTOR + (n % t.per) * t.rec;
		return b.subarray(o, o + t.rec);
	};
	const fits = (v, max, what, number) => {
		if (v.length > max) throw new StoreError("too_long", { what, number, length: v.length, max });
		return v;
	};
	const zeroed = (type, from = 0) => { for (let n = 0; n < table(type).cap; n++) at(type, n).fill(0, from); };

	zeroed(TYPE.channels, CH_SIZE);
	at(TYPE.chUsed, 0).fill(0);
	for (const n of p.used) {
		if (!p.channels.has(n)) throw new StoreError("no_record", { channel: n });
		at(TYPE.chUsed, 0)[(n - 1) >> 3] |= 1 << ((n - 1) & 7);
	}
	for (const [n, c] of p.channels) {
		const r = at(TYPE.channels, n - 1), tag = fits(c.tag ?? new Uint8Array(0), STORE_LIMITS.tag, "tag", n);
		r.set(c.record);
		r[56] = tag.length;
		r[57] = c.clist;
		put16(r, 58, c.list);
		put16(r, 60, c.system === null ? 0 : c.system + 1);
		r.set(tag, 64);
	}
	zeroed(TYPE.zones);
	for (const [n, z] of p.zones) {
		const r = at(TYPE.zones, n);
		r.set(z.name);
		fits(z.channels, STORE_LIMITS.zoneChannels, "zone", n + 1).forEach((c, i) => put16(r, 16 + 2 * i, c));
	}
	zeroed(TYPE.contacts, CONTACT_SIZE);
	const index = [];
	for (const [n, c] of p.contacts) {
		const r = at(TYPE.contacts, n - 1), d = decodeContact(c.record);
		r.set(c.record);
		r[24] = c.mode;
		r[25] = c.folder;
		put16(r, 26, c.system);
		put16(r, 28, c.zone);
		r[30] = c.rec ?? 0;
		if (d) index.push([(d.id + (d.type === "private" ? 0x80000000 : 0)) >>> 0, n]);
	}
	index.sort((x, y) => x[0] - y[0] || x[1] - y[1]).forEach(([key, n], i) => {
		const r = at(TYPE.contactIndex, i);
		put32(r, 0, key);
		put16(r, 4, n);
	});
	zeroed(TYPE.lists);
	for (const [n, l] of p.lists) {
		const r = at(TYPE.lists, n - 1);
		r.set(l.name);
		put16(r, 16, fits(l.members, STORE_LIMITS.rxListContacts, "list", n).length + 1);
		l.members.forEach((c, i) => put16(r, 18 + 2 * i, c));
	}
	zeroed(TYPE.systems);
	zeroed(TYPE.entries);
	let e = 0;
	for (const [n, s] of [...p.systems].sort((x, y) => x[0] - y[0])) {
		const r = at(TYPE.systems, n), secret = s.secret ?? new Uint8Array(0);
		fits({ length: s.value.length + secret.length }, STORE_LIMITS.system, "system", n + 1);
		put16(r, 0, s.value.length);
		put16(r, 2, secret.length);
		put16(r, 4, s.entries.length ? e + 1 : 0);
		r.set(s.value, 16);
		r.set(secret, 16 + s.value.length);
		s.entries.forEach((v, i) => {
			const x = at(TYPE.entries, e++);
			put16(x, 0, fits(v, STORE_LIMITS.entry, "entry", n + 1).length);
			put16(x, 2, i + 1 < s.entries.length ? e + 1 : 0);
			x.set(v, 12);
		});
	}
	zeroed(TYPE.scanLists);
	for (const [n, v] of p.scanLists) {
		const r = at(TYPE.scanLists, n);
		put16(r, 0, fits(v, STORE_LIMITS.scanList, "scanList", n + 1).length);
		r.set(v, 2);
	}
	// Settings: areas filled in order, a new one when the next key doesn't fit
	const areas = [[]];
	let room = SECTOR - KV_HDR;
	// Settings kept in the contacts' and channels' records: their keys are here without a value, so the radio knows
	// that there are some
	const any = (key, items, field) => ([...items.values()].some((x) => x[field]) ? [{ key, value: new Uint8Array(0) }] : []);
	const kept = [...any(K.mode, p.contacts, "mode"), ...any(K.contactSystem, p.contacts, "system"), ...any(K.folder, p.contacts, "folder"),
		...any(K.zone, p.contacts, "zone"), ...any(K.rec, p.contacts, "rec"), ...any(K.clist, p.channels, "clist")];
	for (const x of [...dedupe(p.settings), ...kept]) {
		const n = 4 + x.value.length;
		fits({ length: n }, SECTOR - KV_HDR, "setting", x.key);
		if (n > room) {
			areas.push([]);
			room = SECTOR - KV_HDR;
		}
		areas.at(-1).push(x);
		room -= n;
	}
	areas.forEach((a, i) => at(TYPE.settings, i).set(encodeArea(a)));
	for (let i = 0; i < 16; i++) at(TYPE.eeprom, i).set(p.eeprom.subarray(i * SECTOR, (i + 1) * SECTOR));

	const sums = table(TYPE.sums), none = dir.filter((t) => NO_SUM.includes(t.type));
	const ss = b.subarray(sums.first * SECTOR, (sums.first + 1) * SECTOR);
	for (let s = 0; s < used; s++) {
		const skip = s === 0 || none.some((t) => s >= t.first && s < t.first + t.sectors);
		put32(ss, 4 * s, skip ? 0 : crc32(b.subarray(s * SECTOR, (s + 1) * SECTOR)));
	}
	const len = HDR + 16 * dir.length;
	b.fill(0, 0, len);
	b.set(MAGIC);
	put16(b, 4, VERSION);
	put16(b, 6, len);
	put16(b, 12, used);
	put16(b, 14, dir.length);
	put32(b, 16, crc32(ss));
	dir.forEach((t, i) => {
		const o = HDR + 16 * i;
		put16(b, o, t.type);
		put16(b, o + 2, t.rec);
		put32(b, o + 4, t.cap);
		put16(b, o + 8, t.first);
		put16(b, o + 10, t.sectors);
		put16(b, o + 12, t.per);
	});
	put32(b, len, crc32(b.subarray(0, len)));
	return b;
}

// --- A store to parts ---

// The tables of a store, each checked as the radio checks it, edits made on the radio (the log) included
export function readStore(b) {
	const bad = (why, detail) => { throw new StoreError("damaged", { why, ...detail }); };
	if (b.length < 2 * SECTOR || !MAGIC.every((x, i) => b[i] === x)) throw new StoreError("not_a_store");
	if (u16(b, 4) !== VERSION) throw new StoreError("newer", { version: u16(b, 4) });
	const len = u16(b, 6), count = u16(b, 14), used = u16(b, 12);
	if (len !== HDR + 16 * count || len > SECTOR - 4 || crc32(b.subarray(0, len)) !== u32(b, len)) bad("header");
	if (used * SECTOR > b.length) bad("short", { sectors: used });
	const dir = new Map();
	let taken = 1;
	for (let i = 0; i < count; i++) {
		const o = HDR + 16 * i;
		const t = { type: u16(b, o), rec: u16(b, o + 2), cap: u32(b, o + 4), first: u16(b, o + 8), sectors: u16(b, o + 10), per: u16(b, o + 12) };
		if (t.first < taken || !t.sectors || t.first + t.sectors > used || !t.rec || !t.per || t.per * t.rec > SECTOR ||
			t.cap > t.per * t.sectors || dir.has(t.type)) bad("table", { type: t.type });
		taken = t.first + t.sectors;
		dir.set(t.type, t);
	}
	const sums = dir.get(TYPE.sums), log = dir.get(TYPE.log);
	if (!sums || !log) bad("table");
	const ss = b.subarray(sums.first * SECTOR, (sums.first + 1) * SECTOR);
	if (crc32(ss) !== u32(b, 16)) bad("sums");
	const crcs = new Map();
	let gen = -1, cur = null;
	for (let i = 0; i < log.sectors; i++) {
		const s = b.subarray((log.first + i) * SECTOR, (log.first + i + 1) * SECTOR);
		if (u32(s, 0) === (~u32(s, 4) >>> 0) && u32(s, 0) > gen) [gen, cur] = [u32(s, 0), s];
	}
	for (let o = 8; cur && o < SECTOR; o += 8) {
		const s = u16(cur, o), crc = u32(cur, o + 4);
		if (((~(s ^ crc ^ (crc >>> 16))) & 0xFFFF) === u16(cur, o + 2)) crcs.set(s, [...(crcs.get(s) ?? [u32(ss, 4 * s)]).slice(-1), crc]);
	}
	const none = [...dir.values()].filter((t) => NO_SUM.includes(t.type));
	for (let s = 1; s < used; s++) {
		if (none.some((t) => s >= t.first && s < t.first + t.sectors)) continue;
		if (!(crcs.get(s) ?? [u32(ss, 4 * s)]).includes(crc32(b.subarray(s * SECTOR, (s + 1) * SECTOR)))) bad("sector", { sector: s });
	}
	return {
		dir, used,
		count: (type) => dir.get(type)?.cap ?? 0,
		// Record n (from 0), at least size bytes: those a shorter record lacks are 0
		record(type, n, size = 0) {
			const t = dir.get(type), o = (t.first + Math.floor(n / t.per)) * SECTOR + (n % t.per) * t.rec;
			const r = b.slice(o, o + t.rec);
			if (r.length >= size) return r;
			const out = new Uint8Array(size);
			out.set(r);
			return out;
		},
	};
}

const blankBytes = (r) => r.every((x) => x === 0xFF);

export function storeToParts(bytes) {
	const s = readStore(bytes);
	const p = { used: new Set(), channels: new Map(), zones: new Map(), contacts: new Map(), lists: new Map(), systems: new Map(),
		scanLists: new Map(), settings: [], eeprom: new Uint8Array(0x10000).fill(0xFF), notes: [] };
	const bits = s.count(TYPE.chUsed) ? s.record(TYPE.chUsed, 0) : [];
	for (let i = 0; i < s.count(TYPE.channels); i++) {
		const r = s.record(TYPE.channels, i, 128), inUse = (bits[i >> 3] & (1 << (i & 7))) !== 0;
		if (inUse) p.used.add(i + 1);
		if (!inUse && blankBytes(r.subarray(0, CH_SIZE)) && !r[56] && !r[57]) continue;
		p.channels.set(i + 1, { record: r.slice(0, CH_SIZE), tag: r[56] ? r.slice(64, 64 + r[56]) : null, clist: r[57], list: u16(r, 58),
			system: u16(r, 60) ? u16(r, 60) - 1 : null });
	}
	for (let i = 0; i < s.count(TYPE.zones); i++) {
		const r = s.record(TYPE.zones, i, 176), z = { name: r.slice(0, 16), channels: [] };
		if (r[0] === 0 || r[0] === 0xFF) continue;
		for (let k = 0; k < 80 && u16(r, 16 + 2 * k); k++) z.channels.push(u16(r, 16 + 2 * k));
		p.zones.set(i, z);
	}
	for (let i = 0; i < s.count(TYPE.contacts); i++) {
		const r = s.record(TYPE.contacts, i, 32);
		if (blankBytes(r.subarray(0, CONTACT_SIZE)) && r.subarray(24, 32).every((x) => x === 0)) continue;
		p.contacts.set(i + 1, { record: r.slice(0, CONTACT_SIZE), mode: r[24], folder: r[25], system: u16(r, 26), zone: u16(r, 28), rec: r[30] });
	}
	for (let i = 0; i < s.count(TYPE.lists); i++) {
		const r = s.record(TYPE.lists, i, 544), n = u16(r, 16);
		if (n) p.lists.set(i + 1, { name: r.slice(0, 16), members: Array.from({ length: Math.min(n - 1, 256) }, (_, k) => u16(r, 18 + 2 * k)) });
	}
	for (let i = 0; i < s.count(TYPE.systems); i++) {
		const r = s.record(TYPE.systems, i, 512), n = u16(r, 0), m = u16(r, 2), y = { value: r.slice(16, 16 + n), secret: m ? r.slice(16 + n, 16 + n + m) : null, entries: [] };
		if (!n) continue;
		for (let e = u16(r, 4), left = s.count(TYPE.entries); e && left > 0; left--) {
			if (e > s.count(TYPE.entries)) throw new StoreError("damaged", { why: "entry", system: i + 1 });
			const x = s.record(TYPE.entries, e - 1, 80);
			y.entries.push(x.slice(12, 12 + u16(x, 0)));
			e = u16(x, 2);
		}
		p.systems.set(i, y);
	}
	for (let i = 0; i < s.count(TYPE.scanLists); i++) {
		const r = s.record(TYPE.scanLists, i);
		if (u16(r, 0)) p.scanLists.set(i, r.slice(2, 2 + u16(r, 0)));
	}
	for (let i = 0; i < s.count(TYPE.settings); i++) {
		const a = decodeArea(shifted(s.record(TYPE.settings, i)));
		if (a.state === "bad" || a.state === "newer") throw new StoreError("damaged", { why: "settings", area: i });
		p.settings.push(...a.entries);
	}
	p.settings = dedupe(p.settings).filter((x) => !IN_RECORDS.includes(x.key));
	for (let i = 0; i < Math.min(16, s.count(TYPE.eeprom)); i++) p.eeprom.set(s.record(TYPE.eeprom, i), i * SECTOR);
	return p;
}

// kv.js reads an area at its place in an image
function shifted(sector) {
	const b = new Uint8Array(KV_ADDR + KV_SIZE);
	b.set(sector, KV_ADDR);
	return b;
}

// --- Today's image to and from parts ---

// The EEPROM image's ranges that have a table
const MOVED = [[0x3780, 0x3790 + 128 * CH_SIZE], [0x8010, 0x8030 + OLD_LIMITS.zones * ZONE_RECORD], [KV_ADDR - EE, KV_ADDR - EE + KV_SIZE]];

export function imageToParts(image) {
	const b = image.bytes, area = decodeArea(b), L = limitsOf(b);
	if (area.state === "bad" || area.state === "newer") throw new StoreError("settings_area", { state: area.state });
	const all = new Map(dedupe(area.entries).map((e) => [e.key, e.value]));
	const p = { used: new Set(), channels: new Map(), zones: new Map(), contacts: new Map(), lists: new Map(), systems: new Map(),
		scanLists: new Map(), settings: [], eeprom: b.slice(EE, EE + 0x10000), notes: [] };
	for (const [from, to] of MOVED) p.eeprom.fill(0xFF, from, to);
	const taken = new Set(IN_RECORDS);
	const byteOf = (key, n) => all.get(key)?.[n - 1] ?? 0;
	const take = (key) => {
		if (all.has(key)) taken.add(key);
		return all.get(key) ?? null;
	};

	for (let n = 1; n <= L.channels; n++) {
		const record = b.slice(channelAddr(n), channelAddr(n) + CH_SIZE);
		const inUse = channelUsed(b, n), tag = take(familyKey("tag", n - 1)), clist = byteOf(K.clist, n);
		if (inUse) p.used.add(n);
		if (!inUse && blankBytes(record) && !tag && !clist) continue;
		const sys = tag && tag.length > 1 && tag[0] !== 0 && tag[0] !== 0xFF ? tag[1] : 0xFF;
		p.channels.set(n, { record, tag, clist, list: record[0x2B] === 0xFF ? 0 : record[0x2B], system: sys === 0xFF ? null : sys });
	}
	const per = zoneLayout(b), size = 16 + 2 * per;
	for (let n = 0; n < L.zones; n++) {
		const r = b.subarray(zoneAddr(n, size), zoneAddr(n, size) + size), z = { name: r.slice(0, 16), channels: [] };
		if (!zoneUsed(b, n) || r[0] === 0 || r[0] === 0xFF) continue;
		for (let k = 0; k < per && u16(r, 16 + 2 * k); k++) z.channels.push(u16(r, 16 + 2 * k));
		p.zones.set(n, z);
	}
	for (let n = 1; n <= L.contacts; n++) {
		const a = contactAddr(n), record = b.slice(a, a + CONTACT_SIZE);
		const c = { record, mode: (byteOf(K.mode, ((n - 1) >> 2) + 1) >> (2 * ((n - 1) & 3))) & 3, folder: byteOf(K.folder, n),
			system: byteOf(K.contactSystem, n), zone: byteOf(K.zone, n), rec: byteOf(K.rec, n) };
		if (!blankBytes(record) || c.mode || c.folder || c.system || c.zone || c.rec) p.contacts.set(n, c);
	}
	for (let n = 1; n <= L.rxLists; n++) {
		const l = listStored(b, n);
		if (l) p.lists.set(n, l);
	}
	for (let n = 0; n < 255; n++) {
		const value = take(K.system + n);
		if (value?.length) p.systems.set(n, { value, secret: take(K.secret + n), entries: [] });
	}
	for (const [, key, v] of [...all].map(([key, v]) => [familyIndex("entry", key), key, v]).filter(([i]) => i >= 0).sort((x, y) => x[0] - y[0])) {
		const s = p.systems.get(v[0]);
		if (!s) continue;	// of a system that isn't there: stays a key, as found
		s.entries.push(v);
		taken.add(key);
	}
	for (let n = 0; n < STORE_LIMITS.scanLists; n++) {
		const v = take(familyKey("scanList", n));
		if (v?.length) p.scanLists.set(n, v);
	}
	p.settings = [...all].filter(([key]) => !taken.has(key)).map(([key, value]) => ({ key, value }));
	// The flash image's other uses aren't part of a store: the boot melody and satellites (never read by this firmware) and
	// the ID database, which has its own area
	if (b.subarray(FL, FL + 0x11A0).some((x) => x !== 0xFF)) p.notes.push("custom_data");
	return p;
}

// Parts as today's image, a wide one when the open-firmware layout has no room for them. Throws when they don't fit that
export function partsToImage(p) {
	try {
		return partsAs(p, CodeplugImage.blank());
	} catch (e) {
		if (!(e instanceof RangeError || (e instanceof StoreError && e.what === "too_many"))) throw e;
		return partsAs(p, CodeplugImage.blank().widen());
	}
}

function partsAs(p, img) {
	const b = img.bytes, L = limitsOf(b);
	const max = (n, m, what) => { if (n > m) throw new StoreError("too_many", { what, number: n, max: m }); };
	const [from, to] = [EE, EE + 0x10000], keep = MOVED.map(([x, y]) => [x, b.slice(x, y)]);
	b.set(p.eeprom, from);
	for (const [x, was] of keep) b.set(was, x);
	if (to !== p.eeprom.length) throw new StoreError("eeprom");
	let kv = [...p.settings];
	const add = (key, value) => kv.push({ key, value });
	const array = (key, items, get, width = 1) => {
		const v = new Uint8Array(L.contacts);	// (more than there are channels)
		let end = 0;
		for (const [n, x] of items) {
			const y = get(x);
			max(y, 255, "reference");
			if (!y) continue;
			const i = Math.floor((n - 1) / width);
			v[i] |= width === 4 ? y << (2 * ((n - 1) & 3)) : y;
			end = Math.max(end, i + 1);
		}
		if (end) add(key, v.slice(0, end));
	};
	for (const [n, c] of p.channels) {
		max(n, L.channels, "channel");
		b.set(c.record, channelAddr(n));
		if (c.tag) add(familyKey("tag", n - 1), c.tag);
	}
	for (const n of p.used) setChannelUsed(b, n, true);
	for (const [n, z] of p.zones) {
		max(n + 1, L.zones, "zone");
		setZoneUsed(b, n, true);
		b.fill(0, zoneAddr(n), zoneAddr(n) + ZONE_RECORD);
		b.set(z.name, zoneAddr(n));
		z.channels.forEach((c, i) => put16(b, zoneAddr(n) + 16 + 2 * i, c));
	}
	for (const [n, c] of p.contacts) {
		max(n, L.contacts, "contact");
		b.set(c.record, contactAddr(n));
	}
	for (const [n, l] of p.lists) {
		max(n, L.rxLists, "list");
		max(l.members.length, L.rxListContacts, "list members");
		storeList(b, n, l);
	}
	array(K.clist, p.channels, (c) => c.clist);
	array(K.mode, p.contacts, (c) => c.mode, 4);
	array(K.contactSystem, p.contacts, (c) => c.system);
	array(K.folder, p.contacts, (c) => c.folder);
	array(K.zone, p.contacts, (c) => c.zone);
	array(K.rec, p.contacts, (c) => c.rec ?? 0);
	const busy = new Set(kv.map((e) => e.key));
	let e = 0;
	const entries = isWide(b) ? STORE_LIMITS.entries : 256, scanLists = isWide(b) ? STORE_LIMITS.scanLists : 16;
	for (const [n, s] of p.systems) {
		add(K.system + n, s.value);
		if (s.secret) add(K.secret + n, s.secret);
		for (const v of s.entries) {
			while (busy.has(familyKey("entry", e))) e++;
			max(e + 1, entries, "entry");
			add(familyKey("entry", e++), v);
		}
	}
	for (const [n, v] of p.scanLists) {
		max(n + 1, scanLists, "scan list");
		add(familyKey("scanList", n), v);
	}
	kv = dedupe(kv);
	if (kv.length) putArea(b, kv);
	return img;
}

export const imageToStore = (image) => partsToStore(imageToParts(image));
export const storeToImage = (bytes) => partsToImage(storeToParts(bytes));
export const isStore = (b) => b.length >= 2 * SECTOR && MAGIC.every((x, i) => b[i] === x);

// What of an image a radio can't take, {what, count, max}, or null. limits: the most its firmware uses of a store (fastlink.js
// info), null for a radio without one or with firmware from before the larger limits: only the open-firmware layout's
export function overLimits(image, limits) {
	if (!isWide(image.bytes)) return null;	// (every store holds these)
	if (!limits) return { what: "format" };
	const p = imageToParts(image), top = (map, one) => Math.max(0, ...map.keys()) + one;
	const all = {
		channels: top(p.channels, 0), zones: p.zones.size ? top(p.zones, 1) : 0, contacts: top(p.contacts, 0), rxLists: top(p.lists, 0),
		rxListContacts: Math.max(0, ...[...p.lists.values()].map((l) => l.members.length)), systems: p.systems.size ? top(p.systems, 1) : 0,
		entries: [...p.systems.values()].reduce((n, s) => n + s.entries.length, 0), scanLists: p.scanLists.size ? top(p.scanLists, 1) : 0,
	};
	const what = Object.keys(all).find((k) => all[k] > limits[k]);
	return what ? { what, count: all[what], max: limits[what] } : null;
}
