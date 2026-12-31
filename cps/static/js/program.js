// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// What the pages show only inside the sm00Z CPS program (electron/main.js), which holds sm00Z Rescue too: the way to its
// page, Recovery. In a browser there is none: full backups need the program's files.

import { apply, toggle } from "./theme.js?v=de3569290d";

export const inCps = window.sm00zProgram === "cps";
const root = new URL("../../", import.meta.url);
export const recoveryHref = new URL("rescue/app/index.html", root).href;

// The menu's word, and the flasher's choice: [title, text]
const WORDS = {
	en: ["Recovery", "Recovery and full backup", "Save everything on the radio, or put it all back. It works even when the firmware won't start."],
	es: ["Recuperación", "Recuperación y copia completa", "Guarda todo lo que hay en la radio o lo restaura por completo. Funciona aunque el firmware no arranque."],
	pt: ["Recuperação", "Recuperação e backup completo", "Salva tudo o que está no rádio ou restaura tudo. Funciona mesmo quando o firmware não inicia."],
	fr: ["Récupération", "Récupération et sauvegarde complète", "Enregistre tout le contenu de la radio ou le restaure. Fonctionne même si le firmware ne démarre pas."],
	de: ["Wiederherstellung", "Wiederherstellung und Vollsicherung", "Sichert alles auf dem Funkgerät oder stellt es wieder her. Geht auch, wenn die Firmware nicht startet."],
	it: ["Ripristino", "Ripristino e backup completo", "Salva tutto il contenuto della radio o lo ripristina. Funziona anche se il firmware non si avvia."],
	pl: ["Odzyskiwanie", "Odzyskiwanie i pełna kopia", "Zapisuje całą zawartość radia albo ją przywraca. Działa nawet, gdy firmware się nie uruchamia."],
	el: ["Ανάκτηση", "Ανάκτηση και πλήρες αντίγραφο", "Αποθηκεύει όλο το περιεχόμενο του πομποδέκτη ή το επαναφέρει. Λειτουργεί ακόμη κι αν το firmware δεν ξεκινά."],
	ru: ["Восстановление", "Восстановление и полная копия", "Сохраняет всё содержимое рации или возвращает его. Работает, даже если прошивка не запускается."],
	sr: ["Oporavak", "Oporavak i potpuna kopija", "Čuva sve sa radija ili sve vraća. Radi i kada firmver ne može da se pokrene."],
	ms: ["Pemulihan", "Pemulihan dan sandaran penuh", "Simpan semua kandungan radio atau pulihkan semuanya. Berfungsi walaupun perisian tegar tidak bermula."],
	fil: ["Pag-recover", "Pag-recover at buong backup", "Ini-save ang lahat ng nasa radyo o ibinabalik ang lahat. Gumagana kahit ayaw mag-start ng firmware."],
};
export const recoveryWords = () => { const [menu, title, text] = WORDS[document.documentElement.lang.split("-")[0]] || WORDS.en; return { menu, title, text }; };

function link() {
	const a = Object.assign(document.createElement("a"), { href: recoveryHref, textContent: recoveryWords().menu });
	a.className = "nav-recovery";
	return a;
}
if (inCps && !location.href.startsWith(new URL("rescue/", root).href)) document.querySelector("#site-nav .nav-guides")?.before(link());

// The Recovery page's own top: the site's in the page's language (rescue/app/words.js)
export async function siteTop(lang) {
	const from = new URL(`${lang === "en" ? "" : `${lang}/`}flash/index.html`, root).href;	// a page without inline styles: Recovery allows none
	const page = new DOMParser().parseFromString(await fetch(from).then((r) => r.text()), "text/html"), head = page.querySelector(".site-header");
	if (!head) return;
	for (const a of head.querySelectorAll("a[href]")) { a.href = new URL(a.getAttribute("href"), from).href; a.removeAttribute("aria-current"); }
	head.querySelector(".lang-switch")?.remove();	// this page has its own choice
	const here = link();
	here.setAttribute("aria-current", "page");
	const nav = head.querySelector(".site-nav"), menu = head.querySelector(".nav-toggle");
	nav.querySelector(".nav-guides")?.before(here);
	menu?.addEventListener("click", () => menu.setAttribute("aria-expanded", String(nav.classList.toggle("open"))));
	apply();
	head.querySelector(".theme-toggle")?.addEventListener("click", toggle);
	const own = document.querySelector('link[rel="stylesheet"][href*="ui.css"]');
	for (const file of ["site.css", "station.css"]) own.before(Object.assign(document.createElement("link"), { rel: "stylesheet", href: new URL(`static/css/${file}`, root).href }));
	document.body.classList.add("in-cps");
	document.body.prepend(document.adoptNode(head));
}
