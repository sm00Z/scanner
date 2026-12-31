// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// Where the open codeplug came from, for a write that keeps what the radio itself changed (kv.js areaForWrite). It belongs to
// one radio: to any other the codeplug goes whole, as an opened file does. It is no part of the codeplug, so Undo leaves it alone.
//
// {uid: the radio's chip ID, null when it doesn't say; base: the codeplug as it left the editor or came from the radio, before
// anything of the radio's was merged in; seen: what the radio held then}
import { decode } from "../codeplug/model.js?v=0f65274942";
import { EDITOR_REGIONS, isWide, WIDE_AT, WIDE } from "../codeplug/image.js?v=366cf1638f";
import { VFOS } from "../codeplug/transport.js?v=74b53b7d6a";

export const originOf = (uid, base, seen = base) => ({ uid: uid || null, base: base.clone(), seen: seen.clone() });

// The bytes the editor owns are the same in both, the live VFOs aside
export function sameContent(a, b) {
	const at = (x, i) => (i < x.bytes.length ? x.bytes[i] : 0xFF);
	return [...EDITOR_REGIONS, ...(isWide(a.bytes) || isWide(b.bytes) ? [[WIDE, WIDE_AT.end]] : [])].every(([from, to]) => {
		for (let i = from; i < to; i++) if (at(a, i) !== at(b, i) && !(i >= VFOS[0] && i < VFOS[1])) return false;
		return true;
	});
}

// Whether the radio on the cable (uid, now: what it holds) is the one the codeplug came from. Without an ID on one of the two
// sides, only one that still holds exactly the same is
export function sameRadio(origin, uid, now) {
	if (!origin) return false;
	if (origin.uid && uid) return origin.uid === uid;
	return !origin.uid && !uid && sameContent(origin.seen, now);
}

// What was changed on the radio since the codeplug came from it, in what a write puts in the codeplug's place:
// {channels, zones, contacts, rxLists}, or null when nothing was
const TABLES = ["channels", "zones", "contacts", "rxLists"];
export function changedOnRadio(origin, now) {
	if (!origin || sameContent(origin.seen, now)) return null;
	const was = decode(origin.seen.clone()), is = decode(now.clone()), out = {};
	for (const table of TABLES) {
		const a = rows(was[table]), b = rows(is[table]);
		const n = new Set([...a.keys(), ...b.keys()].filter((k) => a.get(k) !== b.get(k))).size;
		if (n) out[table] = n;
	}
	return Object.keys(out).length ? out : null;
}
// Each record as text by its number; what it names (a contact, a list, a system) by that one's number or name
function rows(list = []) {
	const plain = (v, deep = 0) => ArrayBuffer.isView(v) ? [...v] : !v || typeof v !== "object" ? v ?? null : Array.isArray(v) ? v.map((x) => plain(x, deep + 1))
		: v.number ?? v.name ?? (deep > 3 ? null : fields(v, deep + 1));
	const fields = (o, deep) => Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, plain(v, deep)]);
	return new Map(list.map((r, i) => [r.number ?? i + 1, JSON.stringify(fields(r, 0))]));
}
