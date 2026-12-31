// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: Radio > Sound > the owner's own alert sounds (alertsounds.js): each a short list of tones and pauses, made from
// nothing or from a built-in one, heard here before it goes to the radio
import { OWN_SOUNDS, OWN_STEPS, OWN_HZ_MIN, OWN_HZ_MAX, OWN_MS_MIN, OWN_MS_MAX, OWN_TOTAL_MS, BUILT_IN, hasTone, totalMs, playSteps } from "../codeplug/alertsounds.js?v=990a69d3a1";

const NAMES = { 2: "chime", 3: "warble", 4: "double_ring", 5: "three_beeps", 6: "long_tone", 7: "urgent" };

export function alertSoundsPart({ g, S, h, t, change }) {
	const sounds = Array.from({ length: OWN_SOUNDS }, (_, i) => g.alertSounds?.[i] ?? []);
	const put = (i, steps) => change(t("editor.undo.edit"), () => {
		const next = sounds.map((x, k) => (k === i ? steps : x));
		S.model.general = { ...S.model.general, alertSounds: next.some((x) => x.length) ? next : null };
	});
	const btn = (text, on, attrs = {}) => h("button", { type: "button", class: "btn quiet", onclick: on, ...attrs }, text);
	const one = (steps, i) => {
		const err = h("p", { class: "small ed-err", role: "alert" });
		// A step's number: refused with the reason, and the old one put back
		const field = (k, col, min, max, zero) => {
			const label = t(col ? "editor.asnd.ms" : "editor.asnd.hz"), was = steps[k][col];
			const input = h("input", { type: "number", min: zero ? 0 : min, max, step: col ? 10 : 1, value: String(was), "aria-label": `${label} ${k + 1}` });
			input.addEventListener("change", () => {
				let n = Math.round(Number(input.value));
				if (col) n = 10 * Math.round(n / 10);
				const next = steps.map((s, x) => (x === k ? s.map((v, c) => (c === col ? n : v)) : s));
				const bad = input.value.trim() === "" || !Number.isFinite(n) || n > max || (n < min && !(zero && n === 0));
				err.textContent = bad ? t(col ? "editor.asnd.err_ms" : "editor.asnd.err_hz", { min, max }) :
					totalMs(next) > OWN_TOTAL_MS ? t("editor.asnd.err_total", { s: OWN_TOTAL_MS / 1000 }) : "";
				if (err.textContent) input.value = String(was);
				else put(i, next);
			});
			return h("td", {}, input);
		};
		const from = h("select", { "aria-label": t("editor.asnd.from") }, h("option", { value: "" }, t("editor.asnd.from")),
			...Object.keys(BUILT_IN).map((k) => h("option", { value: k }, t(`editor.rset.opt.${NAMES[k]}`))));
		from.addEventListener("change", () => from.value && put(i, BUILT_IN[from.value].map((s) => [...s])));
		const room = steps.length < OWN_STEPS && totalMs(steps) + 100 <= OWN_TOTAL_MS;
		return h("div", { class: "asnd", "data-sound": String(i + 1) },
			h("strong", {}, t(`editor.rset.opt.my_sound_${i + 1}`)),
			steps.length ? h("table", { class: "asnd-steps" },
				h("thead", {}, h("tr", {}, h("th", {}, t("editor.asnd.hz")), h("th", {}, t("editor.asnd.ms")), h("th", {}))),
				h("tbody", {}, ...steps.map((s, k) => h("tr", {}, field(k, 0, OWN_HZ_MIN, OWN_HZ_MAX, true), field(k, 1, OWN_MS_MIN, OWN_MS_MAX, false),
					h("td", {}, btn("\u00D7", () => put(i, steps.filter((_, x) => x !== k)), { "aria-label": t("editor.asnd.remove", { n: k + 1 }), title: t("editor.asnd.remove", { n: k + 1 }) })))))) :
				h("p", { class: "small muted" }, t("editor.asnd.none")),
			err,
			steps.length && !hasTone(steps) ? h("p", { class: "small muted" }, t("editor.asnd.silent")) : null,
			h("div", { class: "asnd-tools" },
				btn(t("editor.asnd.play"), () => playSteps(steps), hasTone(steps) ? {} : { disabled: true }),
				btn(t("editor.asnd.add"), () => put(i, [...steps, [1000, 100]]), room ? {} : { disabled: true }),
				btn(t("editor.asnd.add_pause"), () => put(i, [...steps, [0, 100]]), room ? {} : { disabled: true }),
				from,
				steps.length ? btn(t("editor.asnd.clear"), () => put(i, [])) : null));
	};
	return h("section", { id: "g-alertSounds" },
		h("h3", {}, t("editor.asnd.title")),
		h("p", { class: "small muted" }, t("editor.asnd.intro", { n: OWN_STEPS, s: OWN_TOTAL_MS / 1000 })),
		h("div", { class: "form-grid" }, ...sounds.map(one)));
}
