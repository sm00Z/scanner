// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: the window of a radio action: there from the click until the action ends, it says the step, shows how far it is,
// can be canceled at any step, and says what to check when the radio is quiet. A question to the person takes its place
// for as long as it is open (app.js dialog)
import { h, t, button, progressBar } from "../flasher/dom.js?v=cf4334354d";

const QUIET_S = 4, QUIET_BAR_S = 10;	// no step, or no progress, for so long: what to check

export function openWork(title) {
	const ctrl = new AbortController();
	const head = h("h2", {}, title), step = h("p", { role: "status" }, t("editor.work.start")), bar = progressBar();
	const quiet = h("div", { class: "notice warn", hidden: true }, h("p", {}, t("editor.work.quiet")),
		h("ul", {}, ...["on", "cable", "other", "again"].map((k) => h("li", {}, t(`editor.work.quiet_${k}`)))));
	const stop = button(t("editor.cancel"), () => cancel());
	const d = h("dialog", { class: "confirm editor-dialog work-window" }, head, step, bar.el, quiet, h("div", { class: "confirm-actions" }, stop));
	bar.el.hidden = true;
	let life = Date.now(), questions = 0, waits = false, over = false, breaks = null;
	const alive = () => { life = Date.now(); quiet.hidden = true; };
	const timer = setInterval(() => { quiet.hidden = waits || questions > 0 || Date.now() - life < (bar.el.hidden ? QUIET_S : QUIET_BAR_S) * 1000; }, 500);
	const show = () => { if (!over && !d.open) d.showModal(); };
	function cancel() {
		if (ctrl.signal.aborted) return;
		ctrl.abort();
		stop.disabled = true;
		step.textContent = t("editor.work.stopping");
		alive();
		// A transfer stops by itself between two blocks. A wait for an answer doesn't: the connection is let go
		const go = breaks;
		if (go) setTimeout(() => { if (!over) go(); }, waits || bar.el.hidden ? 0 : 4000);
	}
	d.addEventListener("cancel", (e) => { e.preventDefault(); cancel(); });	// the Esc key
	document.body.append(d);
	d.showModal();
	return {
		signal: ctrl.signal,
		get stopped() { return ctrl.signal.aborted; },
		// What happens now. person: it waits for the person, not for the radio
		step(text, { person = false } = {}) { if (ctrl.signal.aborted) return; waits = person; step.textContent = text; bar.el.hidden = true; alive(); },
		// How to end a wait for the radio
		breakWith(fn) { breaks = fn; },
		progress(text) {
			waits = false;
			step.textContent = text;
			bar.set(0, 1);
			bar.el.hidden = false;
			alive();
			return { el: bar.el, set: (...a) => { alive(); bar.set(...a); } };
		},
		ask() { questions++; if (d.open) d.close(); },
		asked() { questions--; alive(); if (!questions) show(); },
		close() { over = true; clearInterval(timer); if (d.open) d.close(); d.remove(); },
	};
}
