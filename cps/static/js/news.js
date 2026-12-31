// SPDX-License-Identifier: MIT
// Copyright (c) 2026 N2UGS
// Copyright (c) 2026 The sm00Z Authors
// What's new (data/changes.json) as sections of a page: for the window (whatsnew.js) and the Android app's page (phone/new.js)
const lang = (document.documentElement.lang || "en").split("-")[0];
const UI = {
	en: { heading: "What's new", fw: "Firmware", cps: "CPS", radio: "On the radio", editor: "In the CPS",
		how: "How to update", flash: "Update the Radio", close: "Got It", dismiss: "Close",
		all: "Here is everything it can do. It changes often, so come back and look.",
		newcomer: "New to sm00Z? See everything it can do" },
	es: { heading: "Novedades", fw: "Firmware", cps: "CPS", radio: "En la radio", editor: "En el CPS",
		how: "Cómo actualizar", flash: "Actualizar la radio", close: "Entendido", dismiss: "Cerrar",
		all: "Aquí está todo lo que puede hacer. Cambia a menudo, así que vuelva a mirar.",
		newcomer: "¿Es nuevo en sm00Z? Vea todo lo que puede hacer" },
	pl: { heading: "Co nowego", fw: "Oprogramowanie", cps: "CPS", radio: "W radiu", editor: "W CPS",
		how: "Jak zaktualizować", flash: "Zaktualizuj radio", close: "Rozumiem", dismiss: "Zamknij",
		all: "Oto wszystko, co potrafi. Często się zmienia, więc warto tu wracać.",
		newcomer: "Pierwszy raz w sm00Z? Zobacz wszystko, co potrafi" },
	fr: { heading: "Nouveautés", fw: "Firmware", cps: "CPS", radio: "Sur la radio", editor: "Dans le CPS",
		how: "Comment mettre à jour", flash: "Mettre à jour la radio", close: "Compris", dismiss: "Fermer",
		all: "Voici tout ce qu'il sait faire. Il change souvent : revenez voir.",
		newcomer: "Vous découvrez sm00Z ? Voyez tout ce qu'il sait faire" },
	ru: { heading: "Что нового", fw: "Прошивка", cps: "CPS", radio: "На рации", editor: "В CPS",
		how: "Как обновиться", flash: "Обновить рацию", close: "Понятно", dismiss: "Закрыть",
		all: "Здесь всё, что она умеет. Изменения выходят часто, заглядывайте снова.",
		newcomer: "Впервые в sm00Z? Посмотрите всё, что она умеет" },
	de: { heading: "Neuigkeiten", fw: "Firmware", cps: "CPS", radio: "Am Funkgerät", editor: "In der CPS",
		how: "So aktualisieren Sie", flash: "Funkgerät aktualisieren", close: "Verstanden", dismiss: "Schließen",
		all: "Hier steht alles, was es kann. Es ändert sich oft, schauen Sie also wieder vorbei.",
		newcomer: "Neu bei sm00Z? Sehen Sie alles, was es kann" },
	it: { heading: "Novità", fw: "Firmware", cps: "CPS", radio: "Sulla radio", editor: "Nel CPS",
		how: "Come aggiornare", flash: "Aggiorna la radio", close: "Ho capito", dismiss: "Chiudi",
		all: "Ecco tutto quello che sa fare. Cambia spesso, quindi torni a dare un'occhiata.",
		newcomer: "È la prima volta con sm00Z? Veda tutto quello che sa fare" },
	pt: { heading: "Novidades", fw: "Firmware", cps: "CPS", radio: "No rádio", editor: "No CPS",
		how: "Como atualizar", flash: "Atualizar o rádio", close: "Entendi", dismiss: "Fechar",
		all: "Aqui está tudo o que ele faz. Ele muda com frequência, então volte para ver.",
		newcomer: "É novo no sm00Z? Veja tudo o que ele faz" },
	sr: { heading: "Šta je novo", fw: "Firmver", cps: "CPS", radio: "Na radiju", editor: "U CPS-u",
		how: "Kako ažurirati", flash: "Ažuriraj radio", close: "Razumem", dismiss: "Zatvori",
		all: "Ovde je sve što može. Često se menja, pa navratite ponovo.",
		newcomer: "Prvi put koristite sm00Z? Pogledajte sve što može" },
	el: { heading: "Τι νέο υπάρχει", fw: "Firmware", cps: "CPS", radio: "Στον ασύρματο", editor: "Στο CPS",
		how: "Πώς γίνεται η ενημέρωση", flash: "Ενημέρωση ασυρμάτου", close: "Εντάξει", dismiss: "Κλείσιμο",
		all: "Εδώ θα δείτε όλα όσα μπορεί να κάνει. Αλλάζει συχνά, οπότε ξαναδείτε το.",
		newcomer: "Πρώτη φορά με το sm00Z; Δείτε όλα όσα μπορεί να κάνει" },
	fil: { heading: "Ano ang bago", fw: "Firmware", cps: "CPS", radio: "Sa radyo", editor: "Sa CPS",
		how: "Paano mag-update", flash: "I-update ang Radyo", close: "Sige", dismiss: "Isara",
		all: "Narito ang lahat ng kaya nitong gawin. Madalas itong magbago, kaya bumalik para tumingin.",
		newcomer: "Bago sa sm00Z? Tingnan ang lahat ng kaya nitong gawin" },
	ms: { heading: "Apa yang baharu", fw: "Firmware", cps: "CPS", radio: "Pada radio", editor: "Dalam CPS",
		how: "Cara mengemas kini", flash: "Kemas Kini Radio", close: "Faham", dismiss: "Tutup",
		all: "Inilah semua perkara yang boleh dilakukannya. Ia kerap berubah, jadi datanglah lagi untuk melihatnya.",
		newcomer: "Baru dengan sm00Z? Lihat semua perkara yang boleh dilakukannya" },
};
export const words = UI[lang] || UI.en;

export function el(tag, attrs = {}, ...kids) {
	const n = document.createElement(tag);
	for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
	n.append(...kids.filter((k) => k != null));
	return n;
}
const list = (items) => el("ul", {}, ...items.map((t) => el("li", {}, t)));

export const entry = (rel) => rel[lang] || rel.en;
// What to show: the newest release's changes, or, for a newcomer, everything sm00Z can do (the entry marked "tour", under
// the newest release's name). swap: the label of the button to the other one
export function view(releases, welcome) {
	const rel = releases[0], tour = releases.find((r) => r.tour), txt = entry(rel);
	if (!tour || tour === rel) return txt;
	const all = entry(tour);
	return welcome
		? { ...all, title: all.title.replace(tour.firmware, rel.firmware), lead: words.all, swap: txt.title }
		: { ...txt, swap: words.newcomer };
}
export const sections = (txt) => (txt.groups ?? [{ title: words.radio, items: txt.firmware }, { title: words.editor, items: txt.cps }])
	.map((g) => el("section", {}, el("h3", {}, g.title), list(g.items)));
