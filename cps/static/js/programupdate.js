// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// A newer sm00Z CPS, in the program only (electron/updates.js does the asking): one question the first time, a notice on
// top of the page when a newer version is out, a red one when this version was withdrawn, and the choice at the bottom
// of every page. Nothing shows in a browser, or in a program without an address to ask.
import TEXTS from "./programupdate-texts.js?v=8eac7a3f72";
import { inCps } from "./program.js?v=e6fda6b9c6";

const lang = document.documentElement.lang.split("-")[0], EN = TEXTS.en, T = TEXTS[lang] ?? EN;
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const ask = async (what) => (await fetch(`/sm00z-update${what ? `?do=${what}` : ""}`, { method: what ? "POST" : "GET", cache: "no-store" })).json();

async function start() {
	const main = document.querySelector("main"), foot = document.querySelector(".site-footer .footer-row");
	let s = await ask();
	if (!s.ready || !main) return;
	const box = el("div", { className: "wrap program-news" }), line = el("p", { className: "program-updates" });
	if (T === EN && lang !== "en") box.lang = line.lang = "en";
	line.setAttribute("aria-live", "polite");
	main.prepend(box);
	foot?.append(line);
	const say = (t) => t.replace("{v}", s.newer).replace("{h}", s.version);
	const does = (text, what, main_) => el("button", { type: "button", className: main_ ? "btn btn-primary" : "btn", onclick: () => run(what) }, text);
	const page = () => el("a", { className: "btn btn-primary", href: s.page, target: "_blank", rel: "noopener" }, T.get);
	const notice = (kind, title, text, ...row) => el("section", { className: `notice ${kind} action` }, el("p", {}, el("strong", {}, title)), el("p", {}, text), row.some(Boolean) && el("div", { className: "actions" }, ...row));
	function draw(checked) {
		box.replaceChildren(...[
			s.practice && el("p", { className: "muted" }, T.practice),
			s.withdrawn ? notice("bad", T.bad, `${say(T.badText)} ${say(s.newer ? T.badNew : T.badWait)}`, s.newer && page())
				: s.newer && !s.hidden ? notice("info", say(T.newer), say(T.newerText), page(), does(T.later, "skip"))
					: s.ask && notice("info", T.ask, T.askText, does(T.yes, "on", true), does(T.no, "off")),
		].filter(Boolean));
		const now = s.error ? T.fail : s.newer ? say(T.newer) : checked ? T.newest : s.on ? T.on : T.off;
		const small = (text, what) => el("button", { type: "button", className: "link-btn", onclick: () => run(what) }, text);
		line.replaceChildren(`${now}. `, small(T.check, "check"), " · ", s.on ? small(T.turnOff, "off") : small(T.turnOn, "on"));
	}
	async function run(what) {
		const inLine = line.contains(document.activeElement);
		line.textContent = T.busy;
		if (what === "check" && s.hidden) s.hidden = false;
		const shown = what === "check";
		s = await ask(what).catch(() => ({ ...s, error: true }));
		if (shown && s.newer) s.hidden = false;	// asked for: shown again
		draw(shown || what === "on");
		if (inLine) line.querySelector("button")?.focus();
	}
	draw();
	const next = await ask("daily").catch(() => s);
	// what came meanwhile is shown now, but never moves the flasher's page under somebody's hand: there at its next opening
	if (JSON.stringify(next) !== JSON.stringify(s) && !(/\/flash\//.test(location.pathname) && !next.withdrawn)) { s = next; draw(); }
}
if (inCps && !location.pathname.startsWith("/rescue/")) start().catch(() => {});	// never in the way of the page
