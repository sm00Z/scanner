// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// Bug reports for the web tools. Every failure message offers "Report a Problem": a text file with the session's steps
// and errors (diag.js) and the device's details, to save on this computer. sm00Z: the page shows the whole text before it
// is saved, and the saved file is that text. It never holds a codeplug, a backup or a firmware, and channels, names, IDs,
// positions, serial numbers and file paths are taken out. Nothing is sent from here

import * as diag from "./diag.js?v=6bc65dfa33";
import { h, t, ROOT, button, download, stopBars } from "./flasher/dom.js?v=cf4334354d";
import { inApp } from "./flasher/phoneapp.js?v=fe2058ac57";

let namesFn = () => [];
let site = {};

// tool: "editor" or "flasher". context: () => the tool's state for a report (no personal data). names: () => the names in
// the codeplug, which a report must not hold
export async function initReporting({ tool, context, names }) {
	if (names) namesFn = names;
	diag.configure({ tool, context });
	addEventListener("error", (ev) => diag.error("uncaught", ev.error || new Error(ev.message || "script error")));
	addEventListener("unhandledrejection", (ev) => diag.error("unhandled", ev.reason));
	try {
		site = await (await fetch(`${ROOT}data/site.json`)).json();
	} catch (e) {
		diag.note("site.json not loaded", String(e?.message || e));
	}
	try {	// "3.7 build 1" (sm00z/set_build.py)
		const b = await (await fetch(`${ROOT}data/build.json`)).json();
		site.version = `${b.version}${b.build ? ` build ${b.build}` : ""}`;
	} catch { /* the site's own */ }
	diag.configure({ version: site.version || site.git || "" });
	diag.note(`${tool} opened`, { version: site.version, git: site.git });
}

const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");

// "Report a Problem": opens the dialog
export function reportButton({ quiet = true } = {}) {
	return button(t("report.button"), () => reportDialog(), { quiet });
}

// Where to get help after a failure: the troubleshooting guide of this site. The Android app comes without the guides
export function helpLinks() {
	return inApp ? null : h("span", { class: "help-links" }, t("report.help_lead"), " ", guideLink());
}
export const guideLink = () => h("a", { href: `${ROOT}guides/dm-32uv-troubleshooting/`, target: "_blank", rel: "noopener", class: "help-link" }, t("report.guide"));

// A line under a failure message: the report button with a word on what it's for, and where to ask
export function reportLine() {
	return h("p", { class: "report-line small" }, t("report.lead"), " ", reportButton(), helpLinks());
}

// Under a failure message: the report line; nothing for an error the user caused
// rec: the record of the error shown (diag.error's return); by default the error handled last
export function reportedLine(rec = diag.currentError()) {
	return rec?.expected ? null : reportLine();
}

// A failure shown to the user: the message (what happened and the likely cause, from the tool's error text), what to
// do now, and under it the report line (reportedLine). next: the way on, when the message doesn't say it.
// retry: what Try Again does; the notice goes first, so a second failure replaces it rather than piling up under it.
// rec: the record of the error shown (diag.error's return); by default the error handled last
export function errorNotice(text, { next = null, retry = null, rec = diag.currentError() } = {}) {
	stopBars();
	const el = h("div", { class: "notice bad" }, h("p", {}, text), next ? h("p", {}, next) : null,
		retry ? h("p", { class: "actions" }, button(t("report.try_again"), () => { el.remove(); retry(); }, { primary: true })) : null,
		reportedLine(rec));
	return el;
}

export function reportDialog() {
	const text = h("textarea", { rows: 3, class: "report-text", placeholder: t("report.describe_hint") });
	const shown = h("pre", { class: "report-preview", tabindex: "0" });
	const names = (() => { try { return namesFn(); } catch { return []; } })();
	// made once: only the person's own words change while the dialog is open
	const [before, after] = diag.reportText("\u0001", names).split("\u0001");
	const draw = () => { shown.textContent = before + (text.value.trim() || t("report.nothing")) + after; };
	text.addEventListener("input", draw);
	const result = h("div", { "aria-live": "polite" });
	const d = h("dialog", { class: "confirm report-dialog", "aria-labelledby": "report-title" });
	const save = button(t("report.download"), async () => {
		// exactly what stands in the preview, not a newer one
		await download(`sm00z-report-${stamp()}.txt`, shown.textContent, "text/plain");
		result.replaceChildren(h("p", { class: "notice ok" }, t("report.downloaded")));
	}, { primary: true });
	draw();
	d.append(h("h2", { id: "report-title" }, t("report.title")), h("p", {}, t("report.text")),
		h("label", { class: "report-label" }, t("report.describe"), text),
		h("p", { class: "report-label" }, t("report.preview")), shown, h("p", { class: "small muted" }, t("report.preview_note")), result,
		h("div", { class: "confirm-actions" }, button(t("report.close"), () => d.close()), save));
	d.addEventListener("close", () => d.remove());
	document.body.append(d);
	d.showModal();
	text.focus();
	return d;
}
