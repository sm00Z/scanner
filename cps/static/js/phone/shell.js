// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The sm00Z Android app's frame around a page: the title bar with its Back arrow and the navigation (at the bottom on a
// phone, down the side on a tablet). Outside the app nothing here runs.
import { apply } from "../theme.js?v=de3569290d";
import { mark } from "../mark.js?v=69a9f06cdc";
import { page } from "../i18n.js?v=c0ea2b4cfd";
import { inApp, appInfo } from "../flasher/phoneapp.js?v=fe2058ac57";

const ICONS = {
	home: "M3 11 12 4l9 7v9h-6v-6H9v6H3z", radio: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z", codeplug: "M4 6h16M4 12h16M4 18h16",
	calls: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4",
	more: "M5 12h.01M12 12h.01M19 12h.01", back: "M15 5l-7 7 7 7",
};
export function icon(path) {
	const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path");
	s.setAttribute("viewBox", "0 0 24 24");
	s.setAttribute("aria-hidden", "true");
	p.setAttribute("d", ICONS[path] || path);
	s.append(p);
	return s;
}

// The pages, from the folder of the page's language
const PLACES = [["home", "phone/index.html"], ["radio", "phone/radio.html"], ["codeplug", "codeplug/index.html"], ["calls", "codeplug/index.html#calls"], ["more", "phone/more.html"]];
const root = new URL("../../../", import.meta.url);
// A page's address in a language: English at the root, the others in a folder of their own
export const inLanguage = (href, lang = document.documentElement.lang.split("-")[0] || "en") => new URL(`${lang === "en" ? "" : `${lang}/`}${href}`, root).href;

// title: a key; up: the page Back goes to, for a page below one of the places; t: the texts, where the page has none of its own
export function shell(here, title, up = null, t = page.t) {
	if (!inApp) return;
	// a page made for the computer (sm00Z Rescue) gets the app's styles here, before its own
	const own = document.querySelector('link[rel="stylesheet"][href*="ui.css"]');
	if (own) {
		for (const file of ["static/css/station.css", "static/css/phone.css"]) {
			const css = Object.assign(document.createElement("link"), { rel: "stylesheet", href: new URL(file, root).href });
			own.before(css);
		}
		apply();
	}
	const practice = location.hash.startsWith("#sim");
	const el = (tag, cls, ...kids) => { const e = document.createElement(tag); e.className = cls; e.append(...kids); return e; };
	const link = (href, cls, ...kids) => { const a = el("a", cls, ...kids); a.href = inLanguage(href); return a; };
	const logo = mark("app-logo");
	const lead = here === "home" ? logo : link(up || "phone/index.html", "app-back", icon("back"));
	if (here !== "home") lead.setAttribute("aria-label", t(up ? "app.back" : "app.nav.home"));
	if (up) window.__appBack = () => { location.href = inLanguage(up); return true; };	// the phone's own Back too
	const bar = el("header", "app-bar", lead, el("strong", "app-title", title === "app.nav.home" ? "sm00Z" : t(title)));
	const name = bar.querySelector(".app-title"), long = () => name.classList.toggle("is-long", name.textContent.length > 13);	// smaller, on two lines (the editor changes it)
	new MutationObserver(long).observe(name, { childList: true, characterData: true, subtree: true });
	long();
	if (practice) bar.append(el("span", "app-practice", t("app.practice")));
	const nav = el("nav", "app-nav", ...PLACES.map(([id, href]) => {
		const a = link(href, id === here ? "is-here" : "", icon(id), el("span", "", t(`app.nav.${id}`)));
		a.dataset.place = id;
		if (id === here) a.setAttribute("aria-current", "page");
		return a;
	}));
	nav.setAttribute("aria-label", "App");
	document.body.prepend(bar);
	document.body.append(nav);
	document.documentElement.classList.add("in-app");
	document.documentElement.dataset.version = appInfo().version;
}
