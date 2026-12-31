// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// Updates of the sm00Z Android app (sm00z/android, Updates.kt, as window.AndroidUpdate): the More page's part, and the
// lines on the start page: the question whether it may look for new versions (asked once), a newer version, and a version
// that was withdrawn. The app does the work and says "appupdate" when something changed.
import { page } from "../i18n.js?v=c0ea2b4cfd";

const { t } = page;
const bridge = globalThis.AndroidUpdate;
const state = () => JSON.parse(bridge.state());

const PROBLEMS = ["network", "allow", "busy", "file", "install", "answer"];

function el(tag, props, ...kids) {
	const e = Object.assign(document.createElement(tag), props);
	e.append(...kids.filter((k) => k !== null));
	return e;
}
const button = (text, fn, main = false) => el("button", { type: "button", className: main ? "btn btn-primary" : "btn", onclick: fn }, text);
const p = (text, className = "") => el("p", { className }, text);

export function updates(box) {
	if (!bridge) return;
	const draw = () => {
		const s = state(), body = [], row = [];
		if (!s.ready) body.push(p(t("app.upd.not_yet")));
		else if (s.step === "checking") body.push(p(t("app.upd.looking")));
		else if (s.step === "downloading") {
			body.push(p(t("app.upd.downloading", { percent: s.percent })), el("progress", { max: 100, value: s.percent, ariaLabel: t("app.upd.download") }));
			row.push(button(t("app.cancel"), () => bridge.cancel()));
		} else if (s.step === "installing") body.push(p(t("app.upd.installing")));
		else {
			if (s.withdrawn) body.push(p(`${t("app.upd.bad")}${s.newer ? "" : ` ${t("app.upd.no_fix")}`}`, "app-warn"));
			if (s.newer) {
				body.push(el("p", {}, el("strong", {}, t("app.upd.out", { version: s.newer })), s.size ? ` (${page.num(Math.round(s.size / 1e6))} MB)` : ""));
				if (s.notes) body.push(p(s.notes, "app-news"));
				row.push(button(t("app.upd.install", { version: s.newer }), () => bridge.install(), true));
			} else if (s.checked) body.push(p(t("app.upd.newest")));
			body.push(p(t("app.upd.promise"), "app-note"));
			row.push(button(t("app.upd.check"), () => bridge.check(), !s.newer && !s.ask), s.on ? button(t("app.upd.stop"), () => bridge.allow(false)) : button(t("app.upd.daily"), () => bridge.allow(true), s.ask && !s.newer));
			if (s.checked) body.push(p(t("app.upd.checked", { date: page.date(new Date(s.checked), { dateStyle: "medium", timeStyle: "short" }) }), "app-note"));
		}
		if (s.error) body.unshift(p(t(`app.upd.err.${PROBLEMS.includes(s.error) ? s.error : "answer"}`), "app-warn"));
		box.replaceChildren(...body, ...(row.length ? [el("div", { className: "app-row" }, ...row)] : []));
	};
	addEventListener("appupdate", draw);
	document.addEventListener("visibilitychange", () => { if (!document.hidden) draw(); });
	draw();
}

// The start page: looks once a day when that was allowed, and shows its line when there is something new. ask: where the
// question goes
export function updateLine(link, ask) {
	if (!bridge) return;
	const draw = () => {
		const s = state();
		link.hidden = !s.newer && !s.withdrawn;
		link.querySelector("strong").textContent = s.withdrawn ? t("app.upd.dont_use") : t("app.upd.app_out", { version: s.newer });
		link.querySelector("small").textContent = t(s.withdrawn ? "app.upd.see_do" : "app.home.see_new");
		ask.hidden = !(s.ready && s.ask);
		if (!ask.hidden && !ask.childElementCount) ask.append(el("strong", {}, t("app.upd.may")), p(t("app.upd.promise")),
			el("div", { className: "app-row" }, button(t("app.yes"), () => bridge.allow(true), true), button(t("app.no"), () => bridge.allow(false))));
	};
	addEventListener("appupdate", draw);
	draw();
	bridge.daily();
}
