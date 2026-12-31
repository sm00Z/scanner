// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The Android app's frame around the firmware flasher, and its words (flashtexts.js, which must come first). Runs before
// the flasher's own scripts, which read their texts from the page. Nothing outside the app.
import "./flashtexts.js?v=a75653515d";
import { inApp } from "../flasher/phoneapp.js?v=fe2058ac57";
import { page } from "../i18n.js?v=c0ea2b4cfd";
import { shell } from "./shell.js?v=93d54ecfee";

if (inApp) {
	shell("radio", "app.radio_firmware", "phone/radio.html");
	// the notice before the first installation: without the website's report and chat links
	const links = document.querySelector("#beta-notice .beta-links"), before = links?.previousElementSibling;
	links?.remove();
	if (before) before.textContent = page.t("app.start_notice");
}
