// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z (firmware: docs/spec/scan-sets.md): the sets of zones a scan covers. In the model: general.scanSets, null or
// { used, sets }: the set in use, 0 for the zone in use alone, and SCAN_SETS sets of { name, zones: [zone records] }.
// The radio finds a zone by its name's hash, written here from the names as they are then, so a renamed zone stays
import { decodeArea, getValue } from "./kv.js?v=c63016a2a8";

export const SCAN_SET_USED_KEY = 0x810A, SCAN_SET_KEY = 0x8110, SCAN_SETS = 8, SCAN_SET_ZONES = 32, SCAN_SET_NAME_LEN = 12;
const ZONE_NAME_LEN = 16;
// A name as putName of fields.js writes it
const nameBytes = (s) => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i)).map((c) => (c < 0x100 && c !== 0xFF ? c : 0x3F));

// radio_mdc_zone_hash of core/radio/radio.h: FNV-1a, trailing spaces dropped
export function zoneHash(name) {
	const b = nameBytes(String(name ?? "")).slice(0, ZONE_NAME_LEN);
	while (b.length && b[b.length - 1] === 32) b.pop();
	let h = 2166136261;
	for (const x of b) h = Math.imul(h ^ x, 16777619) >>> 0;
	return h;
}
export const emptySets = () => ({ used: 0, sets: Array.from({ length: SCAN_SETS }, () => ({ name: "", zones: [] })) });
const there = (s) => !!s.name || s.zones.length > 0;

// get(key): the key's bytes, or null
export function decodeScanSets(get, zones) {
	const used = get(SCAN_SET_USED_KEY)?.[0] ?? 0, out = emptySets(), by = new Map();
	for (const z of zones) by.set(zoneHash(z.name), [...(by.get(zoneHash(z.name)) ?? []), z]);
	let any = false;
	for (let n = 0; n < SCAN_SETS; n++) {
		const b = get(SCAN_SET_KEY + n);
		if (!b) continue;
		any = true;
		const s = out.sets[n];
		for (let i = 0; i < SCAN_SET_NAME_LEN && b[i]; i++) s.name += String.fromCharCode(b[i]);
		for (let o = SCAN_SET_NAME_LEN; o + 4 <= b.length; o += 4) {
			for (const z of by.get((b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0) ?? []) if (!s.zones.includes(z)) s.zones.push(z);
		}
	}
	out.used = used <= SCAN_SETS ? used : 0;
	return any || out.used ? out : null;
}

export function decodeScanSetsOf(m, b) {
	const e = decodeArea(b).entries;
	return decodeScanSets((k) => getValue(e, k), m.zones);
}

// What each key holds: [key, bytes or null]. Zones that are gone from the codeplug are left out
export function scanSetsBytes(v, zones) {
	const out = [[SCAN_SET_USED_KEY, v?.used ? Uint8Array.of(v.used) : null]];
	for (let n = 0; n < SCAN_SETS; n++) {
		const s = v?.sets[n], list = s ? [...new Set(zones.filter((z) => s.zones.includes(z)).map((z) => zoneHash(z.name)))].slice(0, SCAN_SET_ZONES) : [];
		if (!s || !there({ name: s.name, zones: list })) { out.push([SCAN_SET_KEY + n, null]); continue; }
		const b = new Uint8Array(SCAN_SET_NAME_LEN + 4 * list.length);
		b.set(nameBytes(s.name).slice(0, SCAN_SET_NAME_LEN));
		list.forEach((h, i) => { for (let k = 0; k < 4; k++) b[SCAN_SET_NAME_LEN + 4 * i + k] = (h >>> (8 * k)) & 0xFF; });
		out.push([SCAN_SET_KEY + n, b]);
	}
	return out;
}
