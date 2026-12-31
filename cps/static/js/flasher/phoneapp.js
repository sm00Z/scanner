// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// What the pages ask of the sm00Z Android app around them (sm00z/android, AppBridge.kt), through window.AndroidApp:
// what the app is, saving a file, and saying when the radio is being read. Outside the app inApp is false and nothing
// here runs. The cable itself is nativeserial.js.
import { sha256 } from "./bytes.js?v=b13dcbcbc9";
import { toBase64 } from "./nativeserial.js?v=1f5cd66580";

const bridge = globalThis.AndroidApp;
export const inApp = !!bridge;

// {version, writes: what this version of the app may write to the radio ("codeplug", "firmware", "recordings", "restore"), battery: percent or null, charging,
// cable: the name of the plugged in programming cable, "" for none}, as it is now
export const appInfo = () => (bridge ? JSON.parse(bridge.info()) : null);
// Whether the page may offer to write this to the radio: "codeplug", "recordings", "restore" (sm00Z Rescue's). Always on a computer
const writes = inApp ? appInfo().writes || [] : null;
export const mayWrite = (what) => !writes || writes.includes(what);

const PIECE = 0x60000;	// bytes a call: a multiple of 3, so each piece's base64 stands alone

// Save a file in the phone's Downloads/sm00Z: written, then read back by the app and compared before it counts as saved.
// Resolves {name, place}: a file of that name is never replaced, so the name may have got a number
export async function appSave(name, bytes, type = "application/octet-stream") {
	const ask = (s) => {
		const r = JSON.parse(s);
		if (r.error) throw new Error(r.error);
		return r;
	};
	const { id } = ask(bridge.saveStart(name, type));
	for (let o = 0; o < bytes.length; o += PIECE) {
		ask(bridge.saveData(id, toBase64(bytes.subarray(o, o + PIECE))));
		await new Promise((r) => setTimeout(r));	// the page stays alive
	}
	return ask(bridge.saveEnd(id, bytes.length, await sha256(bytes)));
}

// what: shown in the phone's notification while the radio is being used; null when it's over. Meanwhile the app stays
// awake, also with the screen off, and holds the Back button
export function appBusy(what) {
	if (!bridge) return;
	document.documentElement.classList.toggle("is-busy", !!what);
	bridge.busy(what || "");
}

// The app's language (AppBridge.kt): {chosen: "" for the phone's, phone: the phone's, or English where the app doesn't have it, now: the one of the two in use}.
// chooseLanguage: "" for the phone's; answers the one in use from now on. An older app has English only
export const appLanguage = () => (bridge?.language ? JSON.parse(bridge.language()) : { chosen: "", phone: "en", now: "en" });
export function chooseLanguage(code) {
	bridge?.setLanguage?.(code);
	return appLanguage().now;
}

export const appToast = (text) => bridge?.toast(text);
export const appShare = (name) => bridge?.share(name);
export const appDownloads = () => bridge?.openDownloads();

// Orbit data for the Satellites page (satellites.js): the app asks celestrak.org, the page can't. what: "amateur" or a satellite's
// catalog number. Resolves like fetch(); null in an app that can't
export const appOrbits = bridge?.orbits ? (what) => new Promise((resolve, reject) => {
	const late = setTimeout(() => answer(0), 60000);
	const answer = (status, text = "") => {
		clearTimeout(late);
		delete globalThis.__orbitsAnswer;
		if (status) resolve({ ok: status === 200, status, text: async () => text });
		else reject(new Error("offline"));
	};
	globalThis.__orbitsAnswer = answer;
	bridge.orbits(String(what));
}) : null;

// The app's side of sm00Z Rescue's page: what its Windows program gives as window.rescue (rescue/preload.js). t: the page's texts
export const rescueHost = (t = null) => ({
	radios: async () => JSON.parse(bridge.radios()),
	saveRadios: async (r) => { bridge.saveRadios(JSON.stringify(r)); return r; },
	save: async (name, bytes) => (await appSave(name, bytes, "application/zip")).name,
	readBackup: async (name) => {
		const r = await fetch(`/saved/${encodeURIComponent(name)}`);
		return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
	},
	open: pickFile,
	// Android's own dialog, which opens the app's lock for one restore: true once it was confirmed. end closes it again
	allowRestore: (repair) => new Promise((resolve) => {
		globalThis.__restoreAnswer = (yes) => { delete globalThis.__restoreAnswer; resolve(yes); };
		bridge.allowRestore(!!repair);
	}),
	endRestore: () => bridge.endRestore(),
	openFolder: (name) => (name ? appShare(name) : appDownloads()),
	chooseFolder: async () => {},
	busy: (task) => appBusy(task && t(`app.busy.${task}`)),
});

// The phone's file chooser: {name, bytes}, null when nothing was chosen
export function pickFile() {
	return new Promise((resolve, reject) => {
		const input = document.createElement("input");
		input.type = "file";
		input.hidden = true;
		document.body.append(input);
		input.addEventListener("cancel", () => { input.remove(); resolve(null); });
		input.addEventListener("change", async () => {
			const f = input.files?.[0];
			input.remove();
			try {
				resolve(f ? { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } : null);
			} catch (e) { reject(e); }
		});
		input.click();
	});
}

// A codeplug file chosen on the start page, for the editor to open (kept for one use)
function handoff(mode, fn) {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open("sm00z-phone", 1);
		open.onupgradeneeded = () => open.result.createObjectStore("handoff");
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const t = open.result.transaction("handoff", mode), req = fn(t.objectStore("handoff"));
			t.oncomplete = () => { open.result.close(); resolve(req.result); };
			t.onerror = () => reject(t.error);
		};
	});
}
export const giveFile = (file) => handoff("readwrite", (s) => s.put(file, "file"));
export async function takeFile() {
	const f = await handoff("readonly", (s) => s.get("file"));
	await handoff("readwrite", (s) => s.delete("file"));
	return f || null;
}
