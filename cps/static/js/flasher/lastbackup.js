// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// When a radio was last backed up in full: the list sm00Z Rescue keeps on this computer (%APPDATA%\sm00Z\radios.json:
// {unique ID: {cal: [sha256], backups: [{date, file}]}}), which the sm00Z CPS program serves to its own page
// (electron/main.js). The Android app keeps its own (phoneapp.js). In a browser there is no such list, and nothing is
// asked of it.

import { inApp, rescueHost } from "./phoneapp.js?v=fe2058ac57";

const URL_ = "/sm00z-radios.json";
export const RECENT_DAYS = 30;

// {known: false} without the list or the radio's ID; else {known: true, last: {date, file} | null, recent}
export async function lastBackup(uid, now = Date.now()) {
	if (!uid) return { known: false };
	try {
		let radios;
		if (inApp) radios = await rescueHost().radios();
		else {
			const r = await fetch(URL_, { cache: "no-store" });
			if (!r.ok || !/json/.test(r.headers.get("Content-Type") || "")) return { known: false };
			radios = await r.json();
		}
		const last = radios[uid]?.backups?.at(-1) || null;
		return { known: true, last, recent: !!last && now - Date.parse(last.date) < RECENT_DAYS * 86400000 };
	} catch {
		return { known: false };
	}
}

// A full backup just made with the editor joins the list
export async function noteBackup(uid, file, date = new Date().toISOString()) {
	if (!uid) return;
	try {
		if (inApp) {
			const radios = await rescueHost().radios(), mine = (radios[uid] ||= {});
			(mine.backups ||= []).push({ date, file });
			await rescueHost().saveRadios(radios);
			return;
		}
		await fetch(URL_, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uid, file, date }) });
	} catch { /* no list here */ }
}
