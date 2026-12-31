// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// Scanner fork: RX group lists of any length in the editor. A list record holds 32 contacts in the open-firmware layout
// (76 of them), 256 in a codeplug store (250 of them). A P25 trunked channel also follows up to 4 more lists its tag
// names (p25-codeplug.md 4). So the editor keeps one list of any length and, only when it writes, cuts a long one into its
// first part (the list itself) and more that take free list records ("<name> 2", "<name> 3", ...) and that each trunked
// channel using the list names. Reading merges them back. sm00Z: the parts are 32 long while the codeplug fits the
// open-firmware layout (oldFits), else 256.

import { LIMITS, OLD_LIMITS } from "./records.js?v=006aa153a2";

// model.js assignNumbers, here to keep this module out of an import cycle
function assignNumbers(list, max) {
	const taken = new Set(), todo = [];
	for (const x of list) {
		if (Number.isInteger(x.number) && x.number >= 1 && x.number <= max && !taken.has(x.number)) taken.add(x.number);
		else todo.push(x);
	}
	let n = 1;
	for (const x of todo) {
		while (taken.has(n)) n++;
		x.number = n <= max ? n : null;
		taken.add(n);
	}
}

const PER = LIMITS.rxListContacts, OLD_PER = OLD_LIMITS.rxListContacts;	// 256, 32
export const PARTS_MAX = 4;		// p25-codeplug.md 4: the lists a channel adds
export const FOLLOW_MAX = 512;		// the firmware's RADIO_P25_TRUNK_GROUPS
const OLD_FOLLOW_MAX = 128;		// ... before the larger limits
const KIND_P25T = 3;

const usersOf = (m, l) => [...m.channels, ...m.vfo].filter((c) => c && c.rxList === l);
// the parts a list of n contacts needs beyond its own record
export const partsFor = (n, per = PER) => Math.max(0, Math.ceil(n / per) - 1);
// list records in use, the parts of long lists counted
export const recordsUsed = (m, per = PER) => m.rxLists.reduce((a, l) => a + 1 + partsFor(l.contacts.length, per), 0);

// Whether the lists fit the open-firmware layout: a list past 32 only where every channel using it is trunked, and
// what a trunked channel follows within its 5 lists and the 128 talk groups older firmware follows
export function oldFits(m) {
	if (recordsUsed(m, OLD_PER) > OLD_LIMITS.rxLists || m.rxLists.some((l) => l.number > OLD_LIMITS.rxLists)) return false;
	const users = new Map();
	for (const c of [...m.channels, ...m.vfo]) if (c?.rxList) users.set(c.rxList, (users.get(c.rxList) ?? true) && c.kind === KIND_P25T);
	if (m.rxLists.some((l) => l.contacts.length > OLD_PER && (!users.get(l) || l.contacts.length > OLD_FOLLOW_MAX))) return false;
	return m.channels.every((c) => {
		const also = c.kind === KIND_P25T ? c.params?.also ?? [] : [];
		return !also.length || (also.every((l) => l.contacts.length <= OLD_PER) && partsFor(c.rxList?.contacts.length ?? 0, OLD_PER) + also.length <= PARTS_MAX);
	});
}

// How long list l may grow: 256 unless every channel using it is a trunked one; then as far as the free list records
// and the radio allow
export function listMax(m, l) {
	const users = usersOf(m, l);
	if (!users.length || users.some((c) => c.kind !== KIND_P25T)) return PER;
	const free = LIMITS.rxLists - (recordsUsed(m) - partsFor(l.contacts.length));
	const also = Math.max(0, ...users.map((c) => (c.params?.also ?? []).length));
	const parts = Math.max(0, Math.min(PARTS_MAX - also, free - 1));
	return Math.min(FOLLOW_MAX, PER * (1 + parts));
}

// The name of a long list's part n (2 to 5): its own cut to make room for the number
const partName = (name, n) => name.slice(0, LIMITS.name - 2) + ` ${n}`;

// After decoding: a trunked channel's added lists (its tag's) go back into its list, and parts nothing else uses leave
// the list table
export function mergeLongLists(m) {
	// a list another channel follows too, or that is a channel's own list, is followed as itself (params.also); a
	// channel's own parts ("<its list> 2", "<its list> 3" ...) go back into its list
	const refs = new Map();
	for (const c of m.channels) for (const p of c.params?.more ?? []) refs.set(p, (refs.get(p) ?? 0) + 1);
	const isOwnList = (p) => [...m.channels, ...m.vfo].some((c) => c && c.rxList === p);
	const parts = new Set();
	for (const c of m.channels) {
		const more = c.params?.more;
		if (c.kind !== KIND_P25T || !Array.isArray(more) || !more.length) continue;
		if (!c.rxList) c.rxList = more.shift();
		const l = c.rxList, base = l.name.replace(/\s+\d+$/, ""), own = [2, 3, 4, 5].map((n) => partName(l.name, n));
		const also = [];
		for (const p of more) {
			const part = refs.get(p) === 1 && !isOwnList(p) && (own.includes(p.name) || new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+\\d+$`).test(p.name));
			if (!part) {
				also.push(p);
				continue;
			}
			for (const k of p.contacts) if (k && !l.contacts.includes(k)) l.contacts.push(k);
			parts.add(p);
		}
		c.params = { ...c.params, more: [], also };
	}
	m.rxLists = m.rxLists.filter((l) => !parts.has(l));
}

// Before encoding: long lists cut into parts that take free list records, and their trunked channels name the parts.
// Returns the function that puts the model back as it was
export function expandLongLists(m, large = false) {
	const per = large ? PER : OLD_PER, max = large ? LIMITS.rxLists : OLD_LIMITS.rxLists;
	const saved = { lists: m.rxLists, contacts: new Map(), params: new Map() };
	const added = [];
	for (const l of m.rxLists) {
		if (l.contacts.length <= per) continue;
		const all = l.contacts.slice(0, per * (1 + PARTS_MAX));
		saved.contacts.set(l, l.contacts);
		l.contacts = all.slice(0, per);
		const parts = [];
		for (let i = per, n = 2; i < all.length; i += per, n++) {
			parts.push({ number: null, name: partName(l.name, n), contacts: all.slice(i, i + per) });
		}
		added.push(...parts);
		for (const c of m.channels) {
			if (c.rxList !== l || c.kind !== KIND_P25T) continue;
			saved.params.set(c, c.params);
			c.params = { ...c.params, more: parts };
		}
	}
	// the lists a channel also follows go after its own parts, as far as the 4 the tag holds
	for (const c of m.channels) {
		const also = (c.params?.also ?? []).filter((l) => m.rxLists.includes(l));
		if (c.kind !== KIND_P25T || !also.length) continue;
		if (!saved.params.has(c)) saved.params.set(c, c.params);
		c.params = { ...c.params, more: [...(c.params.more ?? []), ...also].slice(0, PARTS_MAX) };
	}
	if (added.length) {
		m.rxLists = [...m.rxLists, ...added];
		assignNumbers(m.rxLists, max);
	}
	return () => {
		m.rxLists = saved.lists;
		for (const [l, k] of saved.contacts) l.contacts = k;
		for (const [c, p] of saved.params) c.params = p;
	};
}

// Problems: a list longer than its channels can hear, more list records than the radio has
export function validateLongLists(m, err, warn) {
	for (const l of m.rxLists) {
		const n = l.contacts.length;
		if (n <= PER) continue;
		const users = usersOf(m, l);
		const plain = users.filter((c) => c.kind !== KIND_P25T);
		if (plain.length) warn("rxLists", l, "contacts", "long_plain", { n, max: PER, channel: plain[0].name });
		if (n > PER * (1 + PARTS_MAX)) err("rxLists", l, "contacts", "too_many", { max: PER * (1 + PARTS_MAX), count: n });
		else if (n > FOLLOW_MAX) warn("rxLists", l, "contacts", "long_follow", { n, max: FOLLOW_MAX });
	}
	for (const c of m.channels) {
		const also = c.params?.also ?? [];
		if (c.kind !== KIND_P25T || !also.length) continue;
		if (also.some((l) => l.contacts.length > PER)) err("channels", c, "params", "also_long", { max: PER });
		if (partsFor(c.rxList?.contacts.length ?? 0) + also.length > PARTS_MAX) err("channels", c, "params", "too_many_lists", { max: PARTS_MAX + 1 });
	}
	const used = recordsUsed(m);
	if (used > LIMITS.rxLists) err("rxLists", null, null, "records_full", { used, max: LIMITS.rxLists });
}
