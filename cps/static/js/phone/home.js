// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The sm00Z Android app's start page: whether the cable is plugged in, when the radio was last backed up, and the
// jobs as large buttons.
import { inApp, appInfo, pickFile, giveFile } from "../flasher/phoneapp.js?v=fe2058ac57";
import { lastBackup, firmware } from "./jobs.js?v=5ecbe8ef87";
import { updateLine } from "./updates.js?v=834139ea0d";
import { page } from "../i18n.js?v=c0ea2b4cfd";
import { newest, isNew } from "./news.js?v=98138ef44e";
import { shell, inLanguage } from "./shell.js?v=93d54ecfee";

shell("home", "app.nav.home");
const { t } = page, $ = (id) => document.getElementById(id);

function cable() {
	const { cable: name, battery, charging } = appInfo();
	$("cable").textContent = t(name ? "app.home.cable" : "app.home.no_cable");
	$("cable-state").textContent = t(name ? "app.home.ready" : "app.home.not_connected");
	$("cable-card").classList.toggle("is-ready", !!name);
	$("cable-help").textContent = t(name ? "app.home.radio_on" : "app.home.plug_in");
	$("battery").hidden = !(battery !== null && battery < 30 && !charging);
	$("battery").textContent = t("app.home.battery", { battery });
}

if (inApp) {
	cable();
	firmware($("firmware"));
	addEventListener("cable", cable);	// plugged in or out (SerialBridge.kt)
	document.addEventListener("visibilitychange", () => { if (!document.hidden) cable(); });
	lastBackup($("last"));
	updateLine($("update"), $("ask"));
	$("open").addEventListener("click", async () => {
		const file = await pickFile();
		if (!file) return;
		await giveFile(file);
		location.href = "../codeplug/index.html#open";
	});
	// once for each version, what it can do or what changed. Without it the app works as well
	newest().then((rel) => { if (isNew(rel)) location.replace(inLanguage("phone/new.html#first")); }).catch(() => {});
}
