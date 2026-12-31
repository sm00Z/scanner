// SPDX-License-Identifier: MIT
// Copyright (c) 2026 N2UGS
// What's new: once per release, a window with what changed in the firmware and the CPS (data/changes.json, newest
// first), and again from any [data-whatsnew] button or link, the menu's among them. A page without this script reaches it as
// index.html#whats-new. A first visit opens it on everything sm00Z can do, a button leads to the other list. An entry has "groups" (everything there is, for a first version) or "firmware" and "cps" (what
// changed). Remembers the release seen in this browser only.
import { el, words as T, view, sections } from "./news.js?v=9e9f4c8833";
import { mark } from "./mark.js?v=69a9f06cdc";

const KEY = "sm00z-whatsnew";
const body = document.body;
const root = body.dataset.root ?? "";
const home = body.dataset.home ?? "";

let seen = null;
try {
	seen = localStorage.getItem(KEY);
} catch {
	// no storage: the window shows on each visit until closed, which is acceptable
}

function show(releases, welcome) {
	if (document.querySelector("dialog.whatsnew")) return;
	const rel = releases[0], txt = view(releases, welcome);
	const dlg = el("dialog", { class: "whatsnew", "aria-labelledby": "wn-title" });
	const done = () => {
		try {
			localStorage.setItem(KEY, rel.id);
		} catch {
			// not kept
		}
		dlg.close();
	};
	const close = el("button", { type: "button", class: "btn btn-primary" }, T.close);
	close.addEventListener("click", done);
	// a link is a way out too: without this the window opened again over the page it leads to
	const go = (attrs, label) => {
		const a = el("a", attrs, label);
		a.addEventListener("click", done);
		return a;
	};
	const x = el("button", { type: "button", class: "wn-x", "aria-label": T.dismiss }, "×");
	x.addEventListener("click", done);
	const swap = txt.swap && el("button", { type: "button", class: "btn wn-swap" }, txt.swap);
	swap?.addEventListener("click", () => { done(); dlg.remove(); show(releases, !welcome); });
	dlg.append(...[
		el("header", { class: "wn-head" },
			mark("wn-mark"),
			el("div", {},
				el("p", { class: "wn-kicker" }, T.heading),
				el("h2", { id: "wn-title" }, txt.title)),
			x),
		el("p", { class: "wn-chips" },
			el("span", { class: "wn-chip" }, `${T.fw} `, el("code", {}, rel.firmware)),
			el("span", { class: "wn-chip" }, `${T.cps} `, el("code", {}, rel.cps))),
		txt.lead ? el("p", { class: "wn-lead" }, txt.lead) : null,
		swap,
		el("div", { class: "wn-cols" }, ...sections(txt)),
		txt.note ? el("p", { class: "notice wn-note" }, txt.note) : null,
		el("footer", { class: "wn-foot" },
			go({ href: `${home}index.html#update-title` }, T.how),
			go({ class: "btn", href: `${home}flash/index.html` }, T.flash),
			close)].filter(Boolean));	// append() would write a missing note as "null"
	dlg.addEventListener("cancel", done);
	dlg.addEventListener("close", () => dlg.remove());
	body.append(dlg);
	dlg.showModal();
	close.focus({ preventScroll: true });	// the list starts at its top
}

// the sm00Z Android app has a page of its own for it (phone/new.html)
if (!window.AndroidApp) fetch(`${root}data/changes.json`, { cache: "no-cache" })
	.then((r) => (r.ok ? r.json() : null))
	.then((d) => {
		const rel = d?.releases?.[0];
		if (!rel) return;
		for (const b of document.querySelectorAll("[data-whatsnew]")) {
			b.hidden = false;
			b.addEventListener("click", (e) => { e.preventDefault(); show(d.releases, false); });	// in place: an open codeplug stays open
		}
		const asked = location.hash === "#whats-new";
		if (asked) history.replaceState(null, "", location.pathname + location.search);
		// never by itself in the flasher: it has a notice of its own to read first
		if (asked || seen !== rel.id && !/\/flash\/(index\.html)?$/.test(location.pathname)) show(d.releases, !asked && !seen);
	})
	.catch(() => {});	// offline with no cached copy: nothing to show
