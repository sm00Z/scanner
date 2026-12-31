// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: what a codeplug holds that a radio's firmware can't use, because its owner built it without that part (or it is
// older). Told on the pages (Problems, the lists), asked about when writing (editor/app.js planWrite): it goes along and
// waits in the radio, or stays off the radio. The codeplug itself always keeps it.
import { decode, encode, listenBand, remove } from "./model.js?v=0f65274942";
import { fireChannel, fireFeature } from "./firetones.js?v=b7bf0bf196";
import { KINDS, SYSTEM_TYPES } from "./modes.js?v=cccba65caf";

const words = (f) => (f == null ? null : (Array.isArray(f) ? f : String(f).split(/[,\s]+/)).filter(Boolean));

// The firmware feature a channel needs, or null when every firmware has it
export function channelNeeds(c) {
	if (c.kind) return KINDS.find((k) => k.id === c.kind)?.feature ?? null;	// (a retired or unknown one: validateModes)
	if (listenBand(c.rxHz) === "bcast") return "BCAST_FM";
	return c.mode === "dmr" ? "DMR" : null;
}

const chans = (feature) => ({ list: (m) => m.channels.filter((c) => channelNeeds(c) === feature), drop: (m, l) => dropChannels(m, l) });
const table = (name, pick = () => true) => ({ list: (m) => (m[name] ?? []).filter(pick), drop: (m, l) => remove(m, name, l) });
const setting = (key, count) => ({ list: (m) => (m.general[key] ? count(m.general[key]) : []), drop: (m) => { m.general = { ...m.general, [key]: null }; } });

// Zones that held only channels left off go with them; an empty zone the owner made stays
function dropChannels(m, list) {
	const gone = new Set(list), empty = m.zones.filter((z) => z.channels.length && z.channels.every((c) => gone.has(c)));
	remove(m, "channels", list);
	if (empty.length) remove(m, "zones", empty);
}

// Channels that listen for departments' pages in digital voice, which is a part of its own; only the list of departments goes
const pagesIn = (feature) => ({ list: (m) => m.channels.filter((c) => (c.fire ?? []).length && fireChannel(c) && fireFeature(c) === feature),
	drop: (m, l) => l.forEach((c) => { c.fire = []; c.fireQuiet = 0; }) });

// id: the text editor.missing.what_<id>; tab: the page that holds it
const PARTS = [
	...KINDS.map((k) => ({ id: "channels", kind: k.id, feature: k.feature, tab: "channels", ...chans(k.feature) })),
	{ id: "channels", kind: 0, feature: "DMR", tab: "channels", ...chans("DMR") },
	{ id: "bcast", feature: "BCAST_FM", tab: "channels", ...chans("BCAST_FM") },
	...SYSTEM_TYPES.map((s) => ({ id: "systems", kind: s.id, feature: s.feature, tab: "systems", ...table("systems", (x) => x.type === s.id) })),
	{ id: "contacts", feature: "DMR", tab: "contacts", ...table("contacts") },
	{ id: "rx_lists", feature: "DMR", tab: "rxLists", ...table("rxLists") },
	{ id: "ranges", feature: "DMR", tab: "idRanges", ...table("idRanges") },
	{ id: "pages", feature: "FIRE_TONES", tab: "fireTones", ...table("fireTones") },
	{ id: "pages_dtmf", feature: "DTMF_PAGES", tab: "fireTones", ...table("fireTones", (d) => !!d.dtmf) },
	{ id: "pages_p25", feature: "FIRE_VOICE", tab: "channels", ...pagesIn("FIRE_VOICE") },
	{ id: "pages_digital", feature: "DTMF_VOICE", tab: "channels", ...pagesIn("DTMF_VOICE") },
	{ id: "learned", feature: "TONE_LEARN", tab: "fireTones", ...table("learnedTones") },	// sm00Z
	{ id: "satellites", feature: "SATELLITES", tab: "satellites", ...table("satellites") },	// sm00Z
	{ id: "mdc", feature: "MDC1200", tab: "mdcUnits", ...table("mdcUnits") },
	{ id: "aprs", feature: "APRS", tab: "aprs", ...table("aprs") },
	{ id: "pagers", feature: "PAGERS_OWN", tab: "rAlerts", ...setting("pagers", (p) => p.list) },
	{ id: "weather", feature: "WEATHER", tab: "rAlerts", ...setting("weatherPlaces", (l) => l) },
	{ id: "ten", feature: "TEN_CODES", tab: "rListen", ...setting("tenCodes", (l) => l) },
	{ id: "local", feature: "TEN_CODES", tab: "rListen", ...setting("localCodes", (l) => (l.list.length ? l.list : [l])) },
	{ id: "sounds", feature: "ALERTS", tab: "rAlerts", ...setting("alertSounds", (l) => l.filter((s) => s?.length)) },
	{ id: "sets", feature: "SCAN_ZONES", tab: "rScan", ...setting("scanSets", (v) => v.sets.filter((s) => s.name || s.zones.length)) },
];

// [{ id, kind, feature, tab, n }] of what a radio with these features can't use. Features unknown (null or none told): nothing
export function missingParts(m, features) {
	const have = words(features);
	if (!have?.length) return [];
	// (the other kinds of pages go with the pages when neither is there)
	return PARTS.filter((p) => !have.includes(p.feature) && !(p.id.startsWith("pages_") && !have.includes("FIRE_TONES")))
		.map((p) => ({ id: p.id, kind: p.kind ?? 0, feature: p.feature, tab: p.tab, n: p.list(m).length })).filter((p) => p.n);
}

// The image without what the features can't use, everything else and every number as it was
export function withoutMissing(image, features) {
	const m = decode(image.clone()), have = words(features) ?? [];
	for (const p of have.length ? PARTS : []) {
		if (have.includes(p.feature)) continue;
		const l = p.list(m);
		if (l.length) p.drop(m, l);
	}
	return encode(m);
}

// What to do with them when writing: "ask" (each time), "write" or "leave". Remembered on this computer
const KEY = "sm00z-missing-parts";
export const MISSING_CHOICES = ["ask", "write", "leave"];
export function missingChoice(v) {
	try {
		if (v !== undefined) localStorage.setItem(KEY, MISSING_CHOICES.includes(v) ? v : "ask");
		const now = localStorage.getItem(KEY);
		return MISSING_CHOICES.includes(now) ? now : "ask";
	} catch {
		return "ask";	// blocked storage: not remembered
	}
}
