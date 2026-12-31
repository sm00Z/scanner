// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The talk groups recorded when the radio's Record calls is Manual (the firmware's docs/spec/call-recording.md 5). In the settings area:
//   0x8104 byte n-1: contact n's: bit 0 its calls are recorded; cut after the last that isn't 0, absent when none is
// (in a codeplug store it is in the contact's record, cpstore.js). In the model: c.rec, true or absent
import { decodeArea, getValue, setValue, deleteValue, dedupe, putArea } from "./kv.js?v=c63016a2a8";

export const KEY_CONTACT_REC = 0x8104;

export function decodeContactRecord(m, b) {
	const v = getValue(decodeArea(b).entries, KEY_CONTACT_REC);
	if (v) for (const c of m.contacts) if ((v[(c.number ?? 0) - 1] ?? 0) & 1) c.rec = true;
}

// After the contacts have their numbers
export function encodeContactRecord(m, b, limits) {
	const bytes = new Uint8Array(limits.contacts);
	let hi = 0;
	for (const c of m.contacts) {
		if (!c.rec || !c.number || c.type === "private") continue;
		bytes[c.number - 1] = 1;
		hi = Math.max(hi, c.number);
	}
	const area = decodeArea(b);
	if (area.state === "newer") return;
	const have = getValue(area.entries, KEY_CONTACT_REC), want = hi ? bytes.slice(0, hi) : null;
	if ((have == null && want == null) || (have && want && have.length === want.length && have.every((x, j) => x === want[j]))) return;
	const entries = dedupe(area.entries);
	putArea(b, want == null ? deleteValue(entries, KEY_CONTACT_REC) : setValue(entries, KEY_CONTACT_REC, want));
}
