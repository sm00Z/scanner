// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The app's licenses and credits: the files its build packs into licenses/ (sm00z/android: LICENSE, NOTICE, LICENSES/) and
// the firmware's in firmware/LICENSES/
import { shell } from "./shell.js?v=93d54ecfee";
import { page } from "../i18n.js?v=c0ea2b4cfd";

shell("more", "app.lic.title", "phone/more.html");

const TEXTS = [
	["GNU General Public License 3.0", "licenses/LICENSE"],
	["MIT License: the app", "licenses/LICENSES/MIT.txt"],
	["MIT License: usb-serial-for-android", "licenses/LICENSES/MIT-usb-serial-for-android.txt"],
	["Apache License 2.0: AndroidX, Kotlin", "licenses/LICENSES/Apache-2.0.txt"],
	...["P25-DERIVATIVE", "COPYING-P25", "MIT", "ISC", "mbelib-ISC", "BSD-2-Clause", "BSD-3-Clause-KISS-FFT", "LGPL-2.1-only", "FreeRTOS-MIT", "newlib", "OFL-1.1"]
		.map((n) => [`Firmware and fonts: ${n}`, `firmware/LICENSES/${n}${n === "COPYING-P25" ? "" : ".txt"}`]),
];
const read = async (url) => {
	try {
		const r = await fetch(new URL(url, new URL("../../../", import.meta.url)));
		if (r.ok) return await r.text();
	} catch { /* shown below */ }
	return page.t("app.lic.app_only");
};
document.getElementById("notice").textContent = await read("licenses/NOTICE");
const box = document.getElementById("texts");
for (const [name, url] of TEXTS) {
	const d = document.createElement("details"), s = document.createElement("summary"), t = document.createElement("pre");
	d.className = "app-card";
	t.className = "app-text";
	s.textContent = name;
	d.append(s, t);
	d.addEventListener("toggle", async () => { if (d.open && !t.textContent) t.textContent = await read(url); });
	box.append(d);
}
