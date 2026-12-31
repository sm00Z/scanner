// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The fixer's rules (fixer.js draws them): what the check of a radio means, and which repairs come, the mildest that can
// help first. No page and no radio here, so sm00z/qa/fixer.mjs can try every case.

// What a person sees on a radio that isn't right, as the first page asks it
export const SEES = ["dark", "light", "stopped", "partway", "deaf", "novoice", "channels", "back"];
// These two need no look at the radio: the person says what they want
const UNCHECKED = ["channels", "back"];
export const needsCheck = (see) => !UNCHECKED.includes(see);

// found (c7000ui.js inspect):
//   running  sm00Z or a related firmware answered, so the radio started
//   boot     its start-up area is a DM-32UV's
//   same, total   how many 4 KB pieces of this program's sm00Z are on it, of how many
//   kind     what the firmware is (firstinstall.js radioKind), or "empty"; noted: known from this computer's notes only
//   codec    the DMR voice codec is in its place; null where the firmware keeps it elsewhere (Baofeng's own)
//   cal      the factory calibration: true, false, or null when it can't be told
export function state(found) {
	if (!found) return "noreach";
	if (!found.boot) return "boot";
	if (found.total && found.same === found.total) return found.codec === false ? "nocodec" : found.cal === false ? "nocal" : "whole";
	if (found.empty) return "empty";
	if (found.noted) return found.now ? "open" : "unknown";
	if (found.kind === "sm00z") return !found.running && found.same > 0 && found.same >= found.total / 10 ? "part" : "other";
	return { classic: "stock", newer: "stock", open: "open" }[found.kind] || "unknown";
}

// An installation refuses a radio whose kind nobody knows (firstinstall.js blockers): it isn't offered then
export const mayInstall = (found) => !!found?.boot && ["sm00z", "classic", "newer", "open"].includes(found.kind);

// The repairs for what was seen and found, the first one recommended. can: {stock: Baofeng's firmware can be put back
// here (not in the app), factory: the factory update mode can be used (a computer that backed this radio up before)}
export function ways(see, found, can = {}) {
	const st = state(found);
	let list;
	if (see === "channels") list = ["codeplug", "recovery"];
	else if (see === "back") list = ["recovery", "stock"];
	else if (st === "noreach") list = ["factory"];
	else if (st === "boot") list = [];
	else if (st === "nocal") list = ["recovery"];
	else if (st === "whole") list = see === "deaf" && found.newer ? ["recovery", "stock"] : ["restart", "recovery", "stock"];
	else if (st === "stock") list = see === "partway" ? ["install", "recovery", "stock"] : ["restart", "stock", "recovery", "install"];
	else list = ["install", "recovery", "stock"];
	const ok = { install: mayInstall(found), stock: !!can.stock, factory: !!can.factory };
	return [...list.filter((w) => ok[w] ?? true), "report"];
}

// The next one to try: the first that wasn't tried yet. The report always comes last
export const recommend = (list, tried = []) => list.find((w) => w === "report" || !tried.includes(w));
