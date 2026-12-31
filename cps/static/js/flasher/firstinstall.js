// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: what must be true before firmware is written to a DM-32UV that doesn't run sm00Z yet. Which radio it is comes
// from its own program memory, read before anything is written; what still stands in the way is one list (blockers),
// asked by the page to draw the step and again by the write itself. No page needed: sm00z/qa/firstinstall.mjs checks it.
//
// Baofeng sells two kinds of DM-32UV. The newer one ships with DM32.NRFB.01.050 and has another receiver part
// (hardware-dm32.md 8.10): builds 046 to 049 leave it dead, and nobody has tried sm00Z on it.

export const SENTENCE = "I can live with losing this radio";
export const AGREE = ["tx", "warranty", "law"];

const text = (b) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };
const VERSION = /DM32\.([0-9A-Z]{2,6})\.([0-9A-Z]{2,4})\.(\d{3})(?!\d)/;
const LAST_CLASSIC = 49;

// The version text in a program memory or a firmware file, as Baofeng wrote it: {version, kind: "classic" | "newer" | null}
export function stockKind(bytes) {
	const m = VERSION.exec(text(bytes));
	if (!m) return { version: null, kind: null };
	return { version: m[0], kind: m[1] === "NRFB" ? "newer" : Number(m[3]) <= LAST_CLASSIC ? "classic" : null };
}

// What the radio is, from its whole program memory. codec: its voice codec is one the flasher knows (c7000.js analyze),
// which with the version text makes it a firmware the flasher knows. image: the one about to be written; was: what this
// computer noted about the same radio earlier.
//   sm00z     runs sm00Z, or an installation of it stopped partway
//   classic   Baofeng's firmware for the classic radio
//   newer     Baofeng's firmware for the newer radio
//   open      another open firmware: which kind of radio it is can't be told
//   unknown   anything else: nothing may be written
export function radioKind(progmem, { appStart, slot, codec = false, image = null, was = null }) {
	const app = progmem.subarray(appStart, slot), s = text(app);
	if (s.includes("sm00Z") || halfWritten(app, image)) return { kind: "sm00z", version: null };
	const open = ["RadioFoundry", "OpenDigitalRadio", "WaveX"].find((x) => s.includes(x));
	if (open) return known(was) ? { ...pick(was), now: open } : { kind: "open", version: open };
	const st = stockKind(app);
	if (codec && st.kind) return st;
	return known(was) ? pick(was) : { kind: "unknown", version: st.version };
}
const known = (was) => ["classic", "newer"].includes(was?.kind);
const pick = ({ kind, version = null }) => ({ kind, version, noted: true });

// An installation of this image that stopped: many of its 4 KB pieces are there already
function halfWritten(app, image) {
	if (!image) return false;
	let same = 0;
	for (let a = 0; a + 4096 <= image.length && a + 4096 <= app.length; a += 4096) {
		const x = image.subarray(a, a + 4096);
		if (new Set(x).size > 16 && x.every((v, i) => app[a + i] === v)) same++;
	}
	return same >= 4;
}

// Whether a radio that answers runs sm00Z (probe: its VERSION answer). Versions before 1.2 call their build "custom",
// but have the switch only a listen-only build has
export function runsSm00z(probe) {
	if (!probe) return false;
	const feats = Array.isArray(probe.features) ? probe.features : String(probe.features || "").split(/[,\s]+/);
	return probe.version?.preset === "scanner" || feats.includes("RX_ONLY");
}

const plain = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const saysIt = (typed, sentence = SENTENCE) => plain(typed) === plain(sentence);

// The boxes to tick. Firmware that isn't sm00Z (a file picked by hand) may transmit, so that box isn't true for it
export const agreeTo = (sm00z) => (sm00z ? AGREE : AGREE.filter((k) => k !== "tx"));

// Why the firmware may not be written yet, as a list of codes; empty: it may. first: {kind, checked (the saved backup
// was read back and is the one read from the radio), full (it holds both chips), agreed: {tx, warranty, law}, typed}
export function blockers(first, { sm00z = true, sentence = SENTENCE } = {}) {
	if (!first?.kind || first.kind === "unknown") return ["unknown"];
	if (first.kind === "sm00z") return [];
	const out = [];
	if (!first.checked) out.push("backup");
	if (first.kind === "newer" && !first.full) out.push("full");
	out.push(...agreeTo(sm00z).filter((k) => !first.agreed?.[k]));
	if (first.kind === "open" && !first.agreed?.open) out.push("open");
	if (first.kind === "newer" && !saysIt(first.typed, sentence)) out.push("sentence");
	return out;
}

// Whether Baofeng's file may go to a radio: "ok", "wrong" (made for the other kind), or "ask" (one of them isn't known)
export function stockFits(radio, file) {
	if (!["classic", "newer"].includes(radio) || !file) return "ask";
	return radio === file ? "ok" : "wrong";
}

// What this computer noted about a radio by its ID, so a radio can still be told apart after its firmware changed
const KEY = "sm00z-radio-kinds";
const all = (store) => { try { return JSON.parse(store.getItem(KEY)) || {}; } catch { return {}; } };
export const noted = (uid, store = globalThis.localStorage) => (uid ? all(store)[uid] || null : null);
export const anyNoted = (store = globalThis.localStorage) => Object.values(all(store));
export function note(uid, what, store = globalThis.localStorage) {
	if (!uid) return;
	try {
		const a = all(store);
		a[uid] = { ...a[uid], ...what };
		store.setItem(KEY, JSON.stringify(a));
	} catch { /* a private window: the radio is read again next time */ }
}
