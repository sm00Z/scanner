// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The What to record page: the radio's Record calls setting, the talk groups it records when that is Manual, and the FM and AM
// channels with the part of the space they have. Part of the
// codeplug (contactrecord.js), unlike the recordings themselves (callspart.js)
import { recordable } from "../codeplug/records.js?v=006aa153a2";
import { mhz } from "../codeplug/fields.js?v=33f6aa5be1";

const CODE = 48, SPACE = 49, MODES = { any: "", dmr: "DMR", nxdn: "NXDN", p25: "P25" };
const S = { filter: "", only: false, top: 0, fmFilter: "", fmOnly: false, fmTop: 0 };
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function recordTab(ctx) {
	const { model: m, h, t, change, button } = ctx;
	const edit = (fn) => change(t("editor.undo.edit"), fn);
	const mode = m.general?.radioSettings?.[CODE] ?? "";
	const sel = h("select", { id: "rec-mode" }, ...[["", t("editor.record.as_on_radio")], [0, t("editor.rset.opt.all")], [1, t("editor.rset.opt.priority_only")], [3, t("editor.rset.opt.manual")], [2, t("editor.rset.opt.off")]].map(([v, l]) => h("option", { value: String(v) }, l)));
	sel.value = String(mode);
	const put = (code, value) => edit(() => {
		const next = { ...(m.general.radioSettings ?? {}) };
		if (value === "") delete next[code];
		else next[code] = Number(value);
		m.general = { ...m.general, radioSettings: next };
	});
	sel.addEventListener("change", () => put(CODE, sel.value));
	const set = (c, on) => { if (on) c.rec = true; else delete c.rec; };
	const tgs = m.contacts.filter((c) => c.type !== "private" && c.mode !== "nxdn").sort((a, b) => byName.compare(a.name, b.name));
	const f = S.filter.toLowerCase(), chosen = tgs.filter((c) => c.rec).length;
	const list = tgs.filter((c) => (!S.only || c.rec) && (!f || c.name.toLowerCase().includes(f) || String(c.id).includes(f) || (MODES[c.mode ?? "any"] ?? "").toLowerCase() === f));
	const box = h("div", { class: "ed-scanner-pick rec-pick" }, ...list.map((c) => h("label", { class: "ed-scanner-item" },
		h("input", { type: "checkbox", checked: !!c.rec, onchange: (e) => { S.top = box.scrollTop; edit(() => set(c, e.target.checked)); } }),
		` ${c.name} (${c.id}${MODES[c.mode ?? "any"] ? `, ${MODES[c.mode]}` : ""})`)));
	box.addEventListener("scroll", () => { S.top = box.scrollTop; });
	requestAnimationFrame(() => { box.scrollTop = S.top; });
	const find = h("input", { type: "search", class: "ed-filter", placeholder: t("editor.record.find"), "aria-label": t("editor.record.find_label"), value: S.filter,
		onchange: (e) => { S.filter = e.target.value.trim(); S.top = 0; ctx.refresh(); } });
	const only = h("label", {}, h("input", { type: "checkbox", checked: S.only, onchange: (e) => { S.only = e.target.checked; S.top = 0; ctx.refresh(); } }), " " + t("editor.record.only"));
	return h("div", { class: "ed-scanner" }, h("h2", {}, t("editor.tab.record")),
		h("p", { class: "small muted" }, t("editor.record.intro")),
		h("div", { class: "form-row" }, h("label", { for: "rec-mode" }, t("editor.rset.48")), sel,
			h("span", { class: "small muted" }, t("editor.record.modes_help"))),
		h("h3", {}, t("editor.record.for_manual")),
		chosen && mode !== 3 ? h("div", { class: "notice" }, h("p", {}, mode === "" ? t("editor.record.when_manual") : t("editor.record.not_manual"))) : null,
		mode === 3 && !chosen ? h("div", { class: "notice warn" }, h("p", {}, t("editor.record.none_chosen"))) : null,
		h("p", { class: "small muted" }, t("editor.record.everywhere")),
		h("div", { class: "w2-btns" }, find, only, h("span", { class: "small" }, t("editor.record.chosen", { n: chosen, total: tgs.length })),
			button(t("editor.record.choose_shown", { n: list.length }), () => edit(() => list.forEach((c) => set(c, true))), { quiet: true }),
			button(t("editor.record.clear_shown", { n: list.length }), () => edit(() => list.forEach((c) => set(c, false))), { quiet: true })),
		list.length ? box : h("p", {}, tgs.length ? t("editor.calls.no_match") : t("editor.record.no_groups")),
		...fmPart(ctx, { edit, put, mode }));
}

// FM and AM channels (firmware feature FM_RECORD). With a radio whose firmware lacks it, shown only where something was chosen
function fmPart(ctx, { edit, put, mode }) {
	const { model: m, h, t, button } = ctx, feats = ctx.api?.features;
	const share = m.general?.radioSettings?.[SPACE], all = m.channels.filter(recordable);
	const chosen = all.filter((c) => c.record).length;
	if (feats != null && !String(feats).split(/[,\s]+/).includes("FM_RECORD") && !chosen && share == null) return [];
	const space = h("select", { id: "rec-space" }, h("option", { value: "" }, t("editor.record.as_on_radio")),
		...Array.from({ length: 21 }, (_, i) => h("option", { value: String(i * 5) }, `${i * 5}%`)));
	if (share != null && share % 5) space.append(h("option", { value: String(share) }, `${share}%`));
	space.value = share == null ? "" : String(share);
	space.addEventListener("change", () => put(SPACE, space.value));
	const q = S.fmFilter.toLowerCase();
	const list = all.filter((c) => (!S.fmOnly || c.record) && (!q || `${c.name} ${mhz(c.rxHz)}`.toLowerCase().includes(q)));
	const box = h("div", { class: "ed-scanner-pick rec-pick", id: "rec-fm" }, ...list.map((c) => h("label", { class: "ed-scanner-item" },
		h("input", { type: "checkbox", checked: !!c.record, onchange: (e) => { S.fmTop = box.scrollTop; edit(() => { c.record = e.target.checked; }); } }),
		` ${c.name} (${mhz(c.rxHz)}${c.kind ? ", AM" : ""})`)));
	box.addEventListener("scroll", () => { S.fmTop = box.scrollTop; });
	requestAnimationFrame(() => { box.scrollTop = S.fmTop; });
	const find = h("input", { type: "search", class: "ed-filter", placeholder: t("editor.record.fm_find"), "aria-label": t("editor.record.fm_find"), value: S.fmFilter,
		onchange: (e) => { S.fmFilter = e.target.value.trim(); S.fmTop = 0; ctx.refresh(); } });
	const only = h("label", {}, h("input", { type: "checkbox", checked: S.fmOnly, onchange: (e) => { S.fmOnly = e.target.checked; S.fmTop = 0; ctx.refresh(); } }), " " + t("editor.record.only"));
	const told = (key, warn = false) => h("div", { class: warn ? "notice warn" : "notice" }, h("p", {}, t(key)));
	return [h("h3", {}, t("editor.record.fm")), h("p", { class: "small muted" }, t("editor.record.fm_help")),
		h("div", { class: "form-row" }, h("label", { for: "rec-space" }, t("editor.rset.49")), space, h("span", { class: "small muted" }, t("editor.record.fm_space_help"))),
		chosen && share === 0 ? told("editor.record.fm_no_space", true) : null,
		chosen && share == null ? told("editor.record.fm_space_unknown") : null,
		share > 0 && !chosen ? told("editor.record.fm_none") : null,
		share === 100 ? told("editor.record.fm_all", true) : null,
		chosen && mode === 2 ? told("editor.record.fm_off", true) : null,
		h("div", { class: "w2-btns" }, find, only, h("span", { class: "small" }, t("editor.record.chosen", { n: chosen, total: all.length })),
			button(t("editor.record.choose_shown", { n: list.length }), () => edit(() => list.forEach((c) => { c.record = true; })), { quiet: true }),
			button(t("editor.record.clear_shown", { n: list.length }), () => edit(() => list.forEach((c) => { c.record = false; })), { quiet: true })),
		list.length ? box : h("p", {}, all.length ? t("editor.calls.no_match") : t("editor.record.fm_no_channels"))];
}
