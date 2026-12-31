// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// Before the page is drawn: marks it as shown in the sm00Z Android app (phone.css) and sets light or dark, as
// theme.js does later. Not a module, so it runs at once
if (window.AndroidApp) {
	let chosen = "";
	try { chosen = localStorage.getItem("rfoundry-theme") || ""; } catch { /* as the phone */ }
	const theme = chosen || ((AndroidApp.night ? AndroidApp.night() : matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light");
	document.documentElement.classList.add("in-app");
	document.documentElement.dataset.theme = theme;
	AndroidApp.bars?.(theme === "light");
}
