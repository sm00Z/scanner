// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The sm00Z Android app's More page: updates of the app, practice, light or dark, the language, files, about.
import { chosen, choose } from "../theme.js?v=de3569290d";
import { page } from "../i18n.js?v=c0ea2b4cfd";
import { LANGS } from "../langs.js?v=55311868cd";
import { inApp, appInfo, appDownloads, appLanguage, chooseLanguage } from "../flasher/phoneapp.js?v=fe2058ac57";
import { updates } from "./updates.js?v=834139ea0d";
import { shell, inLanguage } from "./shell.js?v=93d54ecfee";

shell("more", "app.nav.more");
if (inApp) {
	document.getElementById("version").textContent = appInfo().version;
	updates(document.getElementById("update"));
	document.getElementById("files").addEventListener("click", appDownloads);
	// the language: the phone's, or one chosen here. The pages of the others are in folders of their own
	const box = document.getElementById("language"), { chosen: own, phone } = appLanguage();
	box.append(...[["", page.t("app.more.as_phone_language", { language: LANGS[phone] })], ...Object.entries(LANGS)].map(([value, name]) => Object.assign(document.createElement("option"), { value, textContent: name, lang: value || document.documentElement.lang })));
	box.value = own;
	box.addEventListener("change", () => location.replace(inLanguage("phone/more.html", chooseLanguage(box.value))));
	document.getElementById("unchecked").hidden = document.documentElement.lang.startsWith("en");
}

const themes = [...document.querySelectorAll("[data-theme-choice]")];
const showTheme = () => themes.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.themeChoice === chosen())));
for (const b of themes) b.addEventListener("click", () => { choose(b.dataset.themeChoice); showTheme(); });
showTheme();
