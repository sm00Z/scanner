// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// What the app's start page and its Radio page say under the same jobs.
import { page } from "../i18n.js?v=c0ea2b4cfd";
import { rescueHost } from "../flasher/phoneapp.js?v=fe2058ac57";

export async function lastBackup(line) {
	const radios = Object.values(await rescueHost().radios());
	const last = radios.flatMap((r) => r.backups || []).sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).at(-1);
	if (last) line.textContent = page.t("app.home.last_backup", { date: page.date(new Date(last.date), { dateStyle: "medium", timeStyle: "short" }) });
}

export async function firmware(line) {
	const { releases } = await (await fetch(new URL("../../../data/releases.json", import.meta.url))).json();
	const own = releases.find((r) => r.board === "dm32" && r.variant === "scanner");
	if (own) line.textContent = page.t("app.radio.update_has", { version: /sm00Z-v[\d.]+/.exec(own.version)?.[0].replace("-", " ") || own.version });
}
