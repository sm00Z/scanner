// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: Radio > Listening > Your pagers (pagers.js): numbers and names, typed or pasted, one a line
import { PAGERS_MAX, PAGER_NAME_LEN, pagersText, parsePagers } from "../codeplug/pagers.js?v=8aedf120e1";

let told = { model: null };	// what the last text gave, kept over the redraw a change makes

export function pagersPart({ g, S, h, t, change }) {
	const now = g.pagers ?? { only: false, list: [] };
	const put = (p) => change(t("editor.undo.edit"), () => (S.model.general = { ...S.model.general, pagers: p.list.length ? p : null }));
	if (told.model !== S.model) told = { model: S.model };
	const problems = (r) => [...r.problems.slice(0, 6).map((p) => h("p", {}, t(`editor.pager.err_${p.kind}`, { line: p.line, text: p.text, n: PAGERS_MAX }))),
		...(r.problems.length > 6 ? [h("p", {}, t("editor.ten.err_more", { n: r.problems.length - 6 }))] : []),
		...(r.cut ? [h("p", {}, t("editor.ten.cut", { n: r.cut, max: PAGER_NAME_LEN }))] : [])];
	const err = h("div", { class: "small ed-err", role: "alert" }, ...(told.r ? problems(told.r) : []));
	const text = pagersText(now.list);
	const area = h("textarea", { id: "own-pagers", class: "code-list", rows: 6, spellcheck: "false", placeholder: "1234567 = Station 4\n98764 = Pine Office", "aria-label": t("editor.pager.title") });
	area.value = text;
	area.addEventListener("change", () => {
		told.r = parsePagers(area.value);
		if (pagersText(told.r.list) === text) { area.value = text; err.replaceChildren(...problems(told.r)); }
		else put({ only: now.only, list: told.r.list });
	});
	const only = h("input", { id: "own-pagers-only", type: "checkbox", disabled: !now.list.length, onchange: () => put({ ...now, only: only.checked }) });
	only.checked = now.only && now.list.length > 0;
	return h("section", { id: "g-pagers" },
		h("h3", {}, t("editor.pager.title")),
		h("p", { class: "small muted" }, t("editor.pager.intro")),
		area, h("p", { class: "small muted" }, t("editor.pager.count", { n: now.list.length, max: PAGERS_MAX })), err,
		h("label", { class: "check" }, only, " ", t("editor.pager.only")));
}
