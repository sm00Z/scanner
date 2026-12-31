// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: Radio > Scanning > Zones to scan (scansets.js): what a scan covers, and the zones of each named set
import { SCAN_SET_NAME_LEN, SCAN_SET_ZONES, emptySets } from "../codeplug/scansets.js?v=b661d84632";

const P25_TRUNK = 3;	// modes.js KINDS
let shown = { model: null, n: 0 };	// the set being edited, kept over the redraw a change makes

export function scanSetsPart({ S, h, t, change }) {
	const m = S.model, zones = m.zones, now = m.general.scanSets ?? emptySets();
	if (shown.model !== m) shown = { model: m, n: now.used ? now.used - 1 : 0 };
	const n = shown.n, set = now.sets[n], mine = zones.filter((z) => set.zones.includes(z));
	const put = (used, s) => change(t("editor.undo.edit"), () => {
		const v = { used, sets: now.sets.map((x, i) => (i === n && s ? { ...x, ...s } : x)) };
		m.general = { ...m.general, scanSets: v.used || v.sets.some((x) => x.name || x.zones.length) ? v : null };
	});
	const title = (i) => now.sets[i].name || t("editor.scanset.unnamed", { n: i + 1 });
	const count = (i) => zones.filter((z) => now.sets[i].zones.includes(z)).length;
	const used = h("select", { id: "scan-set-used", onchange: () => put(Number(used.value)) },
		h("option", { value: "0" }, t("editor.scanset.this_zone")),
		...now.sets.flatMap((s, i) => (count(i) || now.used === i + 1 ? [h("option", { value: String(i + 1) }, title(i))] : [])));
	used.value = String(now.used);
	const pick = h("select", { id: "scan-set-edit", onchange: () => { shown.n = Number(pick.value); again(); } },
		...now.sets.map((s, i) => h("option", { value: String(i) }, `${i + 1}: ${s.name || t("editor.scanset.no_name")} (${t("editor.scanset.zones_n", { n: count(i) })})`)));
	pick.value = String(n);
	const name = h("input", { id: "scan-set-name", type: "text", maxlength: SCAN_SET_NAME_LEN, value: set.name, onchange: () => put(now.used, { name: name.value.trim() }) });
	const full = mine.length >= SCAN_SET_ZONES;
	const box = (z) => {
		const on = set.zones.includes(z), c = h("input", { type: "checkbox", disabled: !on && full });
		c.checked = on;
		// The first zone picked while a scan is of one zone turns the set on: it is what picking is for
		c.addEventListener("change", () => put(c.checked && !now.used && !mine.length ? n + 1 : now.used, { zones: c.checked ? [...mine, z] : mine.filter((x) => x !== z) }));
		return h("label", { class: "check" }, c, " ", z.name || "—");
	};
	const groups = new Set(mine.flatMap((z) => z.channels).filter((c) => c?.kind === P25_TRUNK && !c.zoneSkip).map((c) => `${c.system?.number}/${c.contact?.id}`));
	const part = h("section", { id: "g-scansets" },
		h("h3", {}, t("editor.scanset.title")),
		h("p", { class: "small muted" }, t("editor.scanset.intro")),
		h("div", { class: "form-grid" },
			h("div", { class: "form-row" }, h("label", { for: "scan-set-used" }, t("editor.scanset.used")), used),
			h("div", { class: "form-row" }, h("label", { for: "scan-set-edit" }, t("editor.scanset.edit")), pick),
			h("div", { class: "form-row" }, h("label", { for: "scan-set-name" }, t("editor.scanset.name")), name)),
		zones.length ? h("div", { class: "scan-set-zones" }, ...zones.map(box)) : h("p", { class: "muted" }, t("editor.scanset.no_zones")),
		h("p", { class: "small muted" }, t("editor.scanset.count", { n: mine.length, max: SCAN_SET_ZONES })),
		groups.size > 128 ? h("p", { class: "small ed-err" }, t("editor.scanset.groups", { n: groups.size })) : null);
	const again = () => part.replaceWith(scanSetsPart({ S, h, t, change }));
	return part;
}

