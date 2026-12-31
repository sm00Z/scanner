// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The flasher's words inside the Android app, where the page speaks of a computer or a browser: app.flash.* and app.report.*
// take the place of flash.* and report.*. Runs before anything reads the page's texts (../i18n.js), so it imports nothing that does.
import { inApp } from "../flasher/phoneapp.js?v=fe2058ac57";

if (inApp) {
	const el = document.getElementById("i18n"), texts = JSON.parse(el.textContent);
	for (const [key, text] of Object.entries(texts)) if (/^app\.(flash|report)\./.test(key)) texts[key.slice(4)] = text;
	el.textContent = JSON.stringify(texts);
}
