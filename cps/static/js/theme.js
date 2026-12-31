// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// Light or dark: what the person chose here before, else what the device is set to, also when that changes while a
// page is open. The pages' heads set it once before anything is drawn (the same rule, in one line; the app: phone/early.js)
const KEY = "rfoundry-theme", root = document.documentElement, dark = matchMedia("(prefers-color-scheme: dark)"), app = window.AndroidApp;
// "light", "dark" or "" (as the device)
export const chosen = () => { try { const t = localStorage.getItem(KEY); return t === "light" || t === "dark" ? t : ""; } catch { return ""; } };
const device = () => ((app?.night ? app.night() : dark.matches) ? "dark" : "light");
export function apply() {
	root.dataset.theme = chosen() || device();
	app?.bars?.(root.dataset.theme === "light");
}
export function choose(theme) {
	try { if (theme) localStorage.setItem(KEY, theme); else localStorage.removeItem(KEY); } catch { /* private mode: not remembered */ }
	apply();
	if (theme) root.dataset.theme = theme;
}
export const toggle = () => choose(root.dataset.theme === "dark" ? "light" : "dark");
dark.addEventListener("change", apply);
window.__themeChanged = apply;	// the app says so when the phone changes
