// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// Scanner fork: the Radio tab's "Radio settings": the radio's own Settings menu, set from the editor (radiosettings.js,
// key 0x8101), grouped as the radio groups them. "Radio's own" leaves a setting as the radio has it. A receive-only
// radio's transmit settings are hidden; a setting the connected radio's firmware lacks is hidden too.
import { runs } from "../codeplug/radiofeatures.js?v=781ddbee54";
import { RADIO_SETTINGS, optionKey, wideOf, wideParts, wideText, wideParse } from "../codeplug/radiosettings.js?v=075c620c87";
import { soundSteps, playSteps } from "../codeplug/alertsounds.js?v=990a69d3a1";

export function radioSettingsPart({ g, S, h, t, change, rxOnly, feats }) {
	const set = g.radioSettings ?? {};
	const put = (code, v) => change(t("editor.undo.edit"), () => {
		const next = { ...(S.model.general.radioSettings ?? {}) };
		if (v == null) delete next[code];
		else next[code] = v;
		S.model.general = { ...S.model.general, radioSettings: next };
	});
	const has = (f) => runs(feats, f);
	const groups = new Map(), own = t("editor.rset.own");
	for (const s of RADIO_SETTINGS) {
		if ((s.tx && rxOnly) || !has(s.feature)) continue;
		const id = `rs-${s.code}`;
		let control, sound = null;
		const v = set[s.code];
		const err = s.wide ? h("span", { class: "small ed-err" }) : null;
		if (s.wide) {
			control = h("input", { id, type: "text", inputmode: "decimal", placeholder: own, value: wideText(s, wideOf(set, s.code)) });
			control.addEventListener("change", () => {
				const r = wideParse(s, control.value);
				err.textContent = r.error ? t(`editor.rset.err.${r.error}`, { max: s.max }) : "";
				if (r.error) return;
				change(t("editor.undo.edit"), () => {
					const next = { ...(S.model.general.radioSettings ?? {}) };
					delete next[s.code], delete next[s.code + 1];
					S.model.general = { ...S.model.general, radioSettings: r.value == null ? next : { ...next, ...wideParts(s.code, r.value) } };
				});
			});
		} else if (s.options) {
			control = h("select", { id }, h("option", { value: "" }, own), ...s.options.filter(([val, , f]) => has(f) || v === val).map(([val, label]) => h("option", { value: String(val) }, optionKey(label) ? t(optionKey(label)) : label)));
			control.value = v == null ? "" : String(v);
			if (v != null && control.value !== String(v)) control.append(h("option", { value: String(v) }, String(v))), (control.value = String(v));
			control.addEventListener("change", () => put(s.code, control.value === "" ? null : Number(control.value)));
			if ((s.code >= 12 && s.code <= 14) || s.code === 37) {	// sm00Z: an alert's sound, heard here
				const listen = h("button", { type: "button", class: "btn quiet", onclick: () => playSteps(soundSteps(s.code, Number(control.value), g.alertSounds)) }, t("editor.asnd.play"));
				if (v === 1) listen.disabled = true;
				sound = listen;
			}
		} else {
			const r = s.range;
			control = h("select", { id }, h("option", { value: "" }, own));
			for (let x = r.min; x <= r.max; x += r.step) control.append(h("option", { value: String(x) }, `${x}${r.unit ?? ""}`));
			control.value = v == null ? "" : String(v);
			control.addEventListener("change", () => put(s.code, control.value === "" ? null : Number(control.value)));
		}
		const row = h("div", { class: "form-row" + (v != null ? " rs-set" : ""), "data-search": `${s.group} ${t(`editor.rset.${s.text ?? s.code}`)} ${s.help ? t(`editor.rset.${s.text ?? s.code}_help`) : ""}`.toLowerCase() },
			h("label", { for: id }, t(`editor.rset.${s.text ?? s.code}`)), control, sound, s.help ? h("span", { class: "small muted" }, t(`editor.rset.${s.text ?? s.code}_help`)) : null, err);
		if (!groups.has(s.group)) groups.set(s.group, []);
		groups.get(s.group).push(row);
	}
	const nSet = Object.keys(set).length;
	return h("div", { class: "ed-radio-form rs-part" },
		h("h3", {}, "Radio settings"),
		h("p", { class: "small muted" }, "The radio\u2019s own Settings menu, from here. \u201cRadio\u2019s own\u201d leaves a setting as it is on the radio. " +
			"The radio takes these when you write a codeplug that changes them; a change you make on the radio afterwards stays until you write a different value. " +
			(nSet ? `${nSet} set.` : "")),
		nSet ? h("p", {}, h("button", { type: "button", class: "btn quiet", onclick: () => change(t("editor.undo.edit"), () => (S.model.general = { ...S.model.general, radioSettings: {} })) },
			"Clear all (leave the radio\u2019s own)")) : null,
		...[...groups].map(([name, rows]) => h("details", { open: true, class: "rs-group", "data-group": name }, h("summary", {}, h("strong", {}, name)), h("div", { class: "form-grid" }, ...rows))));
}
