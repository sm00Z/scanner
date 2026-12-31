// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// W2WFP (docs/spec/w2wfp.md 17): the EZ Importer (Import from RadioReference) in the Codeplug Editor. The dialog takes a table pasted from
// a RadioReference page or a CSV file (RadioReference's download, or a spreadsheet), shows what it found, and adds it
// as one undoable change. Open File sends a CSV with RadioReference's columns here too. A whole P25 trunked system page
// pasted makes (or updates) that trunked system: its identity, sites, control channels and talkgroups. The choice of
// categories follows W2WFP's of 2026-12-06 (MIT); sm00Z: one site of a DMR trunked page the same way (dmrBox).

import { register } from "./extensions.js?v=f1b127df20";
import { parseRr, importRr, previewRr, parseRrSystem, previewRrSystem, importRrSystem, dmrRows, dmrProblem, importDmrSite, dmrSites, plainOnly, plainProblem, importDmrPlain, parseSheet, importSheet, RrError } from "../codeplug/rr.js?v=abd06c11ff";
import { TRUNK } from "../codeplug/kpg.js?v=00759328c9";

// A CSV that is a RadioReference table (and not one of the editor's own tables or a CHIRP file): RadioReference's
// "Alpha Tag" column, and a table parseRr reads
function looksRr(text) {
	if (!/alpha\s*tag/i.test(String(text).slice(0, 2000))) return false;
	try {
		parseRr(text);
		return true;
	} catch {
		return false;
	}
}

// Whether the connected radio's firmware (without one, this program's) has a part
const can = (api, id) => String(api.features ?? "").split(/[\s,]+/).includes(id);

register({
	async openText(f, name, api) {
		if (f.kind !== "csv" || !looksRr(f.text)) return false;
		openRrImport(api, f.text, name.replace(/\.[^.]*$/, ""));
		return true;
	},
});

export function openRrImport(api, text = "", zoneName = "RadioReference") {
	const { t, h, model: m } = api;
	const area = h("textarea", { rows: 10, class: "w2-rr-paste", spellcheck: "false", placeholder: t("editor.rr.paste_ph") });
	area.value = text;
	const file = h("input", { type: "file", accept: ".csv,.txt,.tsv,text/csv" });
	const zoneIn = h("input", { type: "text", value: zoneName.slice(0, 16), maxlength: 16 });
	const perSection = h("input", { type: "checkbox", id: "rr-zones", checked: true });
	const skipDep = h("input", { type: "checkbox", id: "rr-dep", checked: true });
	const trunks = (m.w2systems ?? []).map((s, i) => [s, i]).filter(([s]) => TRUNK[s.proto] && s.trunk);
	const trunkSel = h("select", {}, h("option", { value: "-1" }, t("editor.rr.tg_contacts_only")),
		...trunks.map(([s, i]) => h("option", { value: String(i) }, s.name)));
	const tgRow = h("div", { class: "form-row", hidden: true }, h("label", {}, t("editor.rr.tg_system")), trunkSel);
	// W2WFP (w2wfp.md 28): a system's talkgroups as its own contacts only, no channels
	const tgCh = h("input", { type: "checkbox", id: "rr-tgch", checked: true });
	const tgChRow = h("div", { class: "form-row", hidden: true }, h("label", { for: tgCh.id }, tgCh, " ", t("editor.rr.tg_channels")));
	const showTgCh = () => (tgChRow.hidden = tgRow.hidden || trunkSel.value === "-1");
	trunkSel.addEventListener("change", showTgCh);
	const skipEnc = h("input", { type: "checkbox", id: "rr-enc", checked: true });
	const encRow = h("div", { class: "form-row", hidden: true }, h("label", { for: skipEnc.id }, skipEnc, " ", t("editor.rr.skip_encrypted")));
	const zoneRow = h("div", { class: "form-row" }, h("label", {}, t("editor.rr.zone")), zoneIn);
	const preview = h("p", { class: "small" });
	const sysBox = h("div", { class: "w2-rr-sys", hidden: true });
	// The page's categories, a checkbox each, kept as long as the pasted text stays the same
	const catBox = h("div", { class: "w2-rr-cats", hidden: true });
	let cats = null, catsFor = null;
	// A DMR page's site, color code and frequencies
	const dmrBox = h("div", { class: "rr-dmr", hidden: true });
	let dmr = null, dmrFor = null;
	let parsed = null, system = null, sheet = null;
	const only = (p) => (p && cats ? { ...p, sections: p.sections.filter((s, i) => cats[i]?.checked !== false) } : p);
	const picked = (sp) => ({ ...sp, talkgroups: only(sp.talkgroups) });
	const skips = () => ({ skipDeprecated: skipDep.checked, skipEncrypted: skipEnc.checked });
	const showCats = (p) => {
		const secs = p?.sections ?? [];
		catBox.hidden = secs.length < 2;
		if (catBox.hidden) return void (cats = null);
		if (catsFor !== area.value || !cats) {
			catsFor = area.value;
			cats = secs.map((s, i) => h("input", { type: "checkbox", id: `rr-cat-${i}`, checked: true, onchange: update }));
		}
		const all = (on) => h("button", { type: "button", class: "linkish", onclick: () => { cats.forEach((c) => (c.checked = on)); update(); } }, t(`editor.rr.cats.${on ? "all" : "none"}`));
		catBox.replaceChildren(
			h("p", { class: "small" }, h("strong", {}, t(p.kind === "tg" ? "editor.rr.cats.title" : "editor.rr.cats.title_freq")), " ", all(true), " · ", all(false)),
			h("div", { class: "w2-rr-cat-list" }, ...secs.map((s, i) => h("label", { for: cats[i].id, class: "small" }, cats[i], " ",
				`${s.name || "—"} (${previewRr({ ...p, sections: [s] }, skips()).rows})`))));
	};
	// A DMR system the radio can't follow: plain channels, that hear every call or the page's talkgroups
	const showPlain = (sp) => {
		const every = can(api, "CHANNEL_HEAR_ALL"), sites = dmrSites(sp);
		if (dmrFor !== area.value || !dmr) {
			dmrFor = area.value;
			dmr = { site: null, cc: sp.colorCode, rows: [], hearAll: every };
		}
		const label = (s, i) => [t("editor.rr.dmr.site", { n: s.site ?? i + 1 }), s.name].filter(Boolean).join(" · ");
		const again = () => showPlain(sp);
		const siteSel = h("select", { id: "rr-site", onchange: () => { dmr.site = siteSel.value === "" ? null : Number(siteSel.value); again(); } },
			h("option", { value: "", selected: dmr.site == null }, t("editor.rr.plain.all_sites", { n: sites.length })),
			...sites.map(([s, i]) => h("option", { value: String(i), selected: i === dmr.site }, label(s, i))));
		const hearSel = h("select", { id: "rr-hear", disabled: !every, onchange: () => { dmr.hearAll = hearSel.value === "all"; again(); } },
			every ? h("option", { value: "all", selected: dmr.hearAll }, t("editor.rr.plain.hear_all")) : null,
			h("option", { value: "list", selected: !dmr.hearAll }, t("editor.rr.plain.hear_list")));
		const ccSel = h("select", { id: "rr-cc", onchange: () => { dmr.cc = ccSel.value === "" ? null : Number(ccSel.value); again(); } },
			h("option", { value: "", selected: dmr.cc == null }, t("editor.rr.plain.cc_unknown")),
			...[...Array(16).keys()].map((n) => h("option", { value: String(n), selected: dmr.cc === n }, String(n))));
		const bad = plainProblem(picked(sp), { ...skips(), site: dmr.site, hearAll: dmr.hearAll, colorCode: dmr.cc });
		const n = sites.filter(([, i]) => dmr.site == null || i === dmr.site).reduce((a, [s]) => a + new Set(s.freqs.map((f) => f.hz)).size, 0);
		const small = (key, params, cls = "small muted") => h("p", { class: cls }, t(key, params));
		dmrBox.replaceChildren(...[
			sites.length > 1 ? h("div", { class: "form-row" }, h("label", { for: "rr-site" }, t("editor.rr.dmr.choose_site")), siteSel) : null,
			h("div", { class: "form-row" }, h("label", { for: "rr-hear" }, t("editor.rr.plain.hear")), hearSel),
			small(dmr.hearAll ? "editor.rr.plain.hear_all_help" : "editor.rr.plain.hear_list_help"),
			!every ? small("editor.rr.plain.old_firmware", {}, "small notice") : null,
			!dmr.hearAll && sp.variant === "xpt" ? small("editor.rr.plain.xpt_list", {}, "small notice") : null,
			dmr.hearAll ? null : h("div", { class: "form-row" }, h("label", { for: "rr-cc" }, t("editor.col.cc")), ccSel),
			bad ? h("p", { class: "small ed-err", role: "status" }, t(`editor.rr.err.${bad}`)) : small("editor.rr.plain.makes", { n: dmr.hearAll ? n : 2 * n }, "small"),
		].filter(Boolean));
	};
	// A DMR page: one site, since each numbers its own channels. What the page lacks is filled in here
	const showDmr = (sp) => {
		const sites = sp.sites.map((s, i) => [s, i]).filter(([s]) => s.freqs.length);
		if (dmrFor !== area.value || !dmr) {
			dmrFor = area.value;
			dmr = { site: sites[0]?.[1] ?? -1, cc: sp.colorCode, rows: [] };
			dmr.rows = dmr.site >= 0 ? dmrRows(sp, sp.sites[dmr.site]).rows : [];
		}
		const here = sp.sites[dmr.site], cap = sp.variant === "capplus", facts = here ? dmrRows(sp, here) : null;
		const label = (s, i) => [t("editor.rr.dmr.site", { n: s.site ?? i + 1 }), s.name].filter(Boolean).join(" · ");
		const siteSel = h("select", { id: "rr-site", onchange: () => { dmr.site = Number(siteSel.value); dmr.rows = dmrRows(sp, sp.sites[dmr.site]).rows; showDmr(sp); } },
			...sites.map(([s, i]) => h("option", { value: String(i), selected: i === dmr.site }, label(s, i))));
		const ccSel = h("select", { id: "rr-cc", onchange: () => (dmr.cc = ccSel.value === "" ? null : Number(ccSel.value)) },
			h("option", { value: "", selected: dmr.cc == null }, t("editor.rr.dmr.cc_any")),
			...[...Array(16).keys()].map((n) => h("option", { value: String(n), selected: dmr.cc === n }, String(n))));
		const problem = h("p", { class: "small ed-err", role: "status" });
		const verdict = () => {
			const bad = dmrProblem(sp, dmr.rows);
			problem.textContent = bad ? t(`editor.rr.err.${bad}`) : "";
			problem.hidden = !bad;
		};
		const row = (r) => {
			const mhz = (r.hz / 1e6).toFixed(5).replace(/0{1,2}$/, "");
			const num = h("input", { type: "number", min: 1, max: cap ? 8 : 4094, value: r.lcn ?? "", "aria-label": `${t("editor.rr.dmr.number")}, ${mhz}`,
				oninput: () => { r.lcn = num.value.trim() === "" ? null : Number(num.value); verdict(); } });
			const ctl = h("input", { type: "checkbox", checked: r.ctl, "aria-label": `${t("editor.rr.dmr.control")}, ${mhz}`, onchange: () => { r.ctl = ctl.checked; verdict(); } });
			return h("tr", {}, h("td", {}, mhz), h("td", {}, num), cap ? null : h("td", {}, ctl));
		};
		const warn = (key) => h("p", { class: "small notice" }, t(key));
		dmrBox.replaceChildren(...[
			sites.length > 1 ? h("div", { class: "form-row" }, h("label", { for: "rr-site" }, t("editor.rr.dmr.choose_site")), siteSel) : null,
			sites.length > 1 ? h("p", { class: "small muted" }, t("editor.rr.dmr.one_site")) : null,
			h("div", { class: "form-row" }, h("label", { for: "rr-cc" }, t("editor.col.cc")), ccSel),
			dmr.rows.length ? h("div", { class: "table-wrap" }, h("table", { class: "rr-dmr-rows" },
				h("thead", {}, h("tr", {}, h("th", {}, t("editor.rr.dmr.freq")), h("th", {}, t("editor.rr.dmr.number")), cap ? null : h("th", {}, t("editor.rr.dmr.control")))),
				h("tbody", {}, ...dmr.rows.map(row)))) : null,
			facts && !facts.given ? warn(`editor.rr.dmr.no_numbers_${sp.variant}`) : null,
			facts && !facts.marked && !cap ? warn("editor.rr.dmr.no_control") : null,
			problem,
		].filter(Boolean));
		verdict();
	};
	const hex = (v, n) => (v == null ? t("editor.rr.sys.any") : v.toString(16).toUpperCase().padStart(n, "0"));
	// A system page: what it found, and what the radio can't do with it
	const showSystem = (whole) => {
		showCats(whole.talkgroups);
		const sp = picked(whole), isDmr = sp.proto === "dmr", plain = isDmr && plainOnly(sp.variant);
		const p = previewRrSystem(sp, skips());
		const line = (key, params, cls = "small") => h("p", { class: cls }, t(key, params));
		const warn = (key, params) => line(key, params, "small notice");
		const nac = sp.nacs > 1 ? t("editor.rr.sys.nac_sites", { n: sp.nacs }) : hex(sp.ccNac, 3);
		sysBox.replaceChildren(
			h("p", { class: "small" }, h("strong", {}, sp.name || "—"), sp.type ? ` · ${sp.type}` : ""),
			...(isDmr ? [line(`editor.rr.dmr.about_${sp.variant}`)] : [
				line("editor.rr.sys.identity", { wacn: hex(sp.wacn, 5), sysid: hex(sp.sysid, 3), nac }), line("editor.rr.sys.sites", p)]),
			line(plain ? "editor.rr.plain.talkgroups" : "editor.rr.sys.talkgroups", p),
			...(!isDmr && p.unmarked ? [warn("editor.rr.sys.unmarked", { n: p.unmarked })] : []),
			...(!isDmr && !p.sites ? [warn("editor.rr.sys.no_sites")] : []),
			...(!p.fits ? [warn(cats ? "editor.rr.sys.too_big_cats" : "editor.rr.sys.too_big")] : []),
			...(!isDmr && p.phase2 ? [warn("editor.rr.sys.phase2", { n: p.phase2 })] : []),
			...(p.encrypted ? [line(skipEnc.checked ? "editor.rr.sys.encrypted_skip" : "editor.rr.sys.encrypted", { n: p.encrypted })] : []),
			...(p.partial ? [line("editor.rr.sys.partial", { n: p.partial })] : []),
			line(plain ? "editor.rr.plain.listen" : "editor.rr.sys.listen", {}, "small muted"),
		);
		dmrBox.hidden = !isDmr;
		sectionRow.hidden = plain;	// its zones are the sites
		if (plain) showPlain(whole);
		else if (isDmr) showDmr(whole);
	};
	const sectionRow = h("div", { class: "form-row" }, h("label", { for: perSection.id }, perSection, " ", t("editor.rr.per_section")));
	const update = () => {
		parsed = system = sheet = null;
		sectionRow.hidden = false;
		tgRow.hidden = encRow.hidden = sysBox.hidden = catBox.hidden = dmrBox.hidden = true;
		zoneRow.hidden = false;
		if (!area.value.trim()) {
			preview.textContent = t("editor.rr.nothing");
			preview.className = "small muted";
			return;
		}
		// A spreadsheet with the editor's own channel or contact columns (w2wfp.md 17.2): first, since its Name and
		// Talkgroup columns would read as a RadioReference talkgroup table
		sheet = parseSheet(area.value);
		if (sheet) {
			preview.textContent = t(`editor.rr.found_sheet_${sheet.table}`, { n: sheet.rows });
			preview.className = "small";
			return;
		}
		const sp = parseRrSystem(area.value);
		if (sp) {
			zoneRow.hidden = true;
			// what the radio's firmware can't follow is refused here, by its name
			const refused = sp.proto === "other" ? "trunk_other" : sp.proto === "p25" ? null
				: sp.variant === "capplus" && !can(api, "DMR_CAPPLUS") ? "dmr_old_firmware" : null;
			if (refused) {
				preview.textContent = t(`editor.rr.err.${refused}`, { type: sp.type });
				preview.className = "small ed-err";
				return;
			}
			system = sp;
			preview.textContent = t(sp.proto !== "dmr" ? "editor.rr.sys.found" : plainOnly(sp.variant) ? "editor.rr.plain.found" : "editor.rr.dmr.found");
			preview.className = "small";
			encRow.hidden = sysBox.hidden = false;
			showSystem(sp);
			return;
		}
		try {
			parsed = parseRr(area.value);
			showCats(parsed);
			const p = previewRr(only(parsed), skips());
			tgRow.hidden = encRow.hidden = parsed.kind !== "tg";
			showTgCh();
			preview.textContent = t(parsed.kind === "tg" ? "editor.rr.found_tg" : "editor.rr.found", p) +
				(parsed.kind === "conv" ? " " + only(parsed).sections.map((s) => s.name || zoneIn.value).filter((x, i, a) => a.indexOf(x) === i).join(", ") : "");
			preview.className = "small";
		} catch (e) {
			if (!(e instanceof RrError)) throw e;
			preview.textContent = t("editor.rr.err.not_rr");
			preview.className = "small ed-err";
		}
	};
	area.addEventListener("input", update);
	skipDep.addEventListener("change", update);
	skipEnc.addEventListener("change", update);
	zoneIn.addEventListener("input", update);
	file.addEventListener("change", async () => {
		const f = file.files?.[0];
		if (!f) return;
		area.value = await f.text();
		if (zoneIn.value === "RadioReference") zoneIn.value = f.name.replace(/\.[^.]*$/, "").slice(0, 16);
		update();
	});
	update();
	const check = (el, key) => h("div", { class: "form-row" }, h("label", { for: el.id }, el, " ", t(key)));
	const body = [
		h("p", { class: "small muted" }, t("editor.rr.help")),
		area,
		h("div", { class: "form-row" }, h("label", {}, t("editor.rr.or_file")), file),
		preview,
		sysBox,
		dmrBox,
		catBox,
		h("div", { class: "form-grid" },
			zoneRow,
			sectionRow, check(skipDep, "editor.rr.skip_deprecated"), encRow,
			tgRow, tgChRow),
		h("p", { class: "small muted" }, t("editor.rr.tx_note")),
	];
	api.dialog(t("editor.rr.title"), body, t("editor.rr.import"), (close) => {
		update();
		if (!parsed && !system && !sheet) return;
		const plain = system?.proto === "dmr" && plainOnly(system.variant);
		if (system?.proto === "dmr" && (plain ? plainProblem(picked(system), { ...skips(), site: dmr.site, hearAll: dmr.hearAll, colorCode: dmr.cc }) : dmrProblem(system, dmr.rows))) {
			dmrBox.querySelector(".ed-err")?.scrollIntoView({ block: "nearest" });
			return;
		}
		let result = null, error = null;
		api.change(t("editor.rr.undo"), () => {
			try {
				result = sheet
					? importSheet(api.model, sheet, { zones: perSection.checked, zoneName: zoneIn.value.trim() || "Spreadsheet" })
					: plain
					? importDmrPlain(api.model, picked(system), { ...skips(), site: dmr.site, hearAll: dmr.hearAll, colorCode: dmr.cc })
					: system?.proto === "dmr"
					? importDmrSite(api.model, picked(system), { ...skips(), site: dmr.site, rows: dmr.rows, colorCode: dmr.cc, zones: perSection.checked })
					: system
					? importRrSystem(api.model, picked(system), { ...skips(), zones: perSection.checked })
					: importRr(api.model, only(parsed), {
						skipDeprecated: skipDep.checked, hamTx: false, zones: perSection.checked, skipEncrypted: skipEnc.checked,
						zoneName: zoneIn.value.trim() || "RadioReference", trunk: Number(trunkSel.value), tgChannels: tgCh.checked,
					});
			} catch (e) {
				if (!(e instanceof RrError)) throw e;
				error = e;
				return false;
			}
		});
		if (error) {
			preview.textContent = t(`editor.rr.err.${error.code}`, { type: system?.type ?? "" });
			preview.className = "small ed-err";
			return;
		}
		close();
		const notes = result.notes.map((x) => t(`editor.rr.note.${x.code}`, { n: x.n })).join(" ");
		const warn = result.notes.some((x) => x.code !== "updated");
		api.say(t(plain ? "editor.rr.plain.imported" : system?.proto === "dmr" ? "editor.rr.dmr.imported" : system ? "editor.rr.imported_sys" : "editor.rr.imported", result.counts) + (notes ? " " + notes : ""), warn ? "warn" : "ok");
	});
}
