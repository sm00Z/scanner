// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: Radio > Listening > Your own radio codes (tencodes.js): the 10-codes, and what "Code 1, 2, 3" are here (response
// codes or places). Typed or pasted, one a line, or as a spreadsheet saved from here, filled in and opened again
import { LOCAL, LOCAL_CODES_MAX, TEN_CODES_MAX, TEN_NAME_LEN, KINDS, codesText, parseLines, readSheet, sheetRows } from "../codeplug/tencodes.js?v=5a152bf1d3";
import { isXlsx, readXlsx, writeXlsx } from "../codeplug/xlsx.js?v=312bdd22f5";
import { parse } from "../codeplug/csv.js?v=04d767acd6";

let told = { model: null };	// what the last text of each box and the last file gave, kept over the redraw a change makes

export function tenCodesPart({ g, S, h, t, change, button, download }) {
	const local = g.localCodes ?? { kind: LOCAL.response, list: [] };
	const put = (next) => change(t("editor.undo.edit"), () => (S.model.general = { ...S.model.general, ...next }));
	const list = (l) => (l.length ? l : null);
	const keep = (kind, l) => (l.length || kind !== LOCAL.response ? { kind, list: l } : null);

	if (told.model !== S.model) told = { model: S.model };
	const problems = (r) => [
		...r.problems.slice(0, 6).map((p) => h("p", {}, t(`editor.ten.err_${p.kind}`, { line: p.line, code: p.code, n: p.n }))),
		...(r.problems.length > 6 ? [h("p", {}, t("editor.ten.err_more", { n: r.problems.length - 6 }))] : []),
		...(r.cut ? [h("p", {}, t("editor.ten.cut", { n: r.cut, max: TEN_NAME_LEN }))] : [])];
	const note = (where) => h("div", { class: "small ed-err", role: "alert" }, ...(told[where] ? problems(told[where]) : []));
	const tell = (where, r) => (told[where] = r);

	const box = (id, title, codes, to, save) => {
		const text = codesText(codes), err = note(id);
		const area = h("textarea", { id, class: "code-list", rows: 7, spellcheck: "false", placeholder: to === "ten" ? "10-50 = Accident\nSignal 5 = Fire" : local.kind === LOCAL.places ? "Code 1 = Station One\nCode 2 = Harbor Hospital" : "Code 3 = Lights and siren", "aria-label": title });
		area.value = text;
		area.addEventListener("change", () => {
			const r = parseLines(area.value, to), l = r[to];
			tell(id, r);
			if (codesText(l) === text) { area.value = text; err.replaceChildren(...problems(r)); }
			else save(l);
		});
		return [area, h("p", { class: "small muted" }, t("editor.ten.count", { n: (codes ?? []).length, max: to === "ten" ? TEN_CODES_MAX : LOCAL_CODES_MAX })), err];
	};

	const kind = h("select", { id: "local-kind" }, ...[["response", LOCAL.response], ["places", LOCAL.places], ["none", LOCAL.none]].map(([k, v]) => h("option", { value: String(v) }, t(`editor.ten.kind_${k}`))));
	kind.value = String(local.kind);
	kind.addEventListener("change", () => put({ localCodes: keep(Number(kind.value), local.list) }));

	const save = async () => download("Radio codes.xlsx", await writeXlsx([
		{ name: "Codes", rows: sheetRows(g.tenCodes, g.localCodes), widths: [16, 14, 34], choices: { 0: KINDS } },
		{ name: "How to", widths: [16, 14, 34, 70], rows: [["Kind", "Code", "Meaning", t("editor.ten.how_title")],
			["10-code", "10-50", "Accident", t("editor.ten.how_1")], ["10-code", "Signal 5", "Fire", t("editor.ten.how_2")],
			["Location code", "Code 1", "Station One", t("editor.ten.how_3", { n: LOCAL_CODES_MAX })], ["Response code", "Code 3", "Lights and siren", t("editor.ten.how_4")],
			["", "", "", t("editor.ten.how_5", { n: TEN_NAME_LEN, max: TEN_CODES_MAX })]] }]));
	const done = h("div", { class: "small", role: "status" }, ...(told.file ? [h("p", {}, told.file.said), ...problems(told.file)] : []));
	const file = h("input", { id: "codes-file", type: "file", accept: ".xlsx,.csv,.txt,.tsv", hidden: true, onchange: async () => {
		const f = file.files[0];
		file.value = "";
		if (!f) return;
		let r;
		try {
			const b = new Uint8Array(await f.arrayBuffer());
			r = readSheet(isXlsx(b) ? await readXlsx(b) : parse(new TextDecoder().decode(b)));
		} catch {
			done.replaceChildren(h("p", { class: "ed-err" }, t("editor.ten.err_file", { name: f.name })));
			return;
		}
		// Only the lists the file has are replaced
		const next = { ...(r.ten.length ? { tenCodes: r.ten } : {}), ...(r.local.length ? { localCodes: keep(r.kind ?? local.kind, r.local) } : {}) };
		told = { model: S.model };	// the boxes hold the file's lists now
		tell("file", { ...r, said: t("editor.ten.opened", { name: f.name, ten: r.ten.length, local: r.local.length }) });
		if (Object.keys(next).length) put(next);
		else done.replaceChildren(h("p", {}, told.file.said), ...problems(told.file));
	} });

	return h("section", { id: "g-tenCodes" },
		h("h3", {}, t("editor.ten.title")),
		h("p", { class: "small muted" }, t("editor.ten.intro")),
		h("div", { class: "asnd-tools" }, button(t("editor.ten.save"), save), button(t("editor.ten.open"), () => file.click()), file), done,
		h("h4", {}, t("editor.ten.ten")), ...box("ten-codes", t("editor.ten.ten"), g.tenCodes, "ten", (l) => put({ tenCodes: list(l) })),
		h("h4", {}, h("label", { for: "local-kind" }, t("editor.ten.local"))), kind,
		h("p", { class: "small muted" }, t(`editor.ten.note_${["response", "places", "none"][local.kind]}`)),
		...(local.kind === LOCAL.none ? [] : box("local-codes", t("editor.ten.local"), local.list, "local", (l) => put({ localCodes: keep(local.kind, l) }))));
}
