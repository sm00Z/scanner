// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// A click that leaves a field being edited: the field saves on the press, before the click. Redrawing the page in
// between takes away what was pressed, and the browser then drops the click. What would redraw waits here until the
// button is up and the click has been handled.

let held = false, waiting = null, limit = null;

export function flush() {
	clearTimeout(limit);
	const fn = waiting;
	waiting = null;
	fn?.();
}

// Run fn now, or once the press is over. One at a time: a later one does the earlier one's work too
export function afterPress(fn) {
	if (!held) {
		waiting = null;
		return fn();
	}
	waiting = fn;
	clearTimeout(limit);
	limit = setTimeout(() => { held = false; flush(); }, 1500);	// a release that never came (a list the system draws, another window)
}

export const pressed = () => held;

const release = () => {
	if (!held) return;
	held = false;
	setTimeout(flush, 0);	// after the click, which follows the release at once
};
if (typeof document !== "undefined") {
	document.addEventListener("mousedown", () => { held = true; }, true);
	for (const what of ["mouseup", "dragend", "keydown"]) document.addEventListener(what, release, true);
	document.addEventListener("mousemove", (e) => { if (!e.buttons) release(); }, true);
	window.addEventListener("blur", release);
}
