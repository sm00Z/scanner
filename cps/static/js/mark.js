// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The sm00Z mark for what a script draws, in the theme's colors. The pages hold the same drawing; the icons are
// made by sm00z/make-icons.mjs
const DRAWING = '<path class="bm-band" d="M20 64V56a40 40 0 0 1 80 0v8"/><path class="bm-aerial" d="M80 34V17" transform="rotate(14 80 34)"/><rect class="bm-body" x="27" y="30" width="66" height="84" rx="16"/><rect class="bm-face" x="35" y="38" width="50" height="34" rx="9"/><circle class="bm-ink" cx="50" cy="51" r="5"/><circle class="bm-ink" cx="70" cy="51" r="5"/><path class="bm-smile" d="M51 60q9 8 18 0"/><path class="bm-lines" d="M44 79H76M47 84.5H73"/><path class="bm-face" d="M38 90h12v6H38zM54 90h12v6H54zM70 90h12v6H70zM38 99h12v6H38zM54 99h12v6H54z"/><path class="bm-hi" d="M70 99h12v6H70z"/><rect class="bm-ink" x="11" y="54" width="18" height="30" rx="9"/><rect class="bm-ink" x="91" y="54" width="18" height="30" rx="9"/>';
export function mark(cls = "brand-mark") {
	const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	s.setAttribute("viewBox", "0 0 120 120");
	s.setAttribute("class", cls);
	s.setAttribute("aria-hidden", "true");
	s.innerHTML = DRAWING;
	return s;
}
