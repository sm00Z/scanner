// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The fixer (Flasher > Troubleshooting), for a radio that isn't right: what the person sees, the simple things first,
// then a look at the radio over the cable that writes nothing, and one recommended repair (fixrules.js). It remembers
// what was tried, also when the repair was made on another page, and goes on with the next one when it didn't help.
// The repairs themselves are the flasher's own tasks and Recovery; nothing is written to the radio from here.
import { t, h, button, panel, notice, progressBar, spinner } from "./dom.js?v=cf4334354d";
import { errorNotice, reportDialog } from "../report.js?v=192a66285b";
import * as diag from "../diag.js?v=6bc65dfa33";
import { inApp } from "./phoneapp.js?v=fe2058ac57";
import { inCps, recoveryHref } from "../program.js?v=e6fda6b9c6";
import { SEES, needsCheck, state, ways, recommend } from "./fixrules.js?v=1da04cde89";
import * as c7ui from "./c7000ui.js?v=a4e2162091";

export const FIX_STEPS = ["see", "look", "repair"];
const STORE = "sm00z-fixer";
let ctx = null;		// from app.js: {S, next, render, reset, errorText, image: () => this program's firmware}
export const init = (context) => { ctx = context; };
const S = () => ctx.S;

// {see, tried: [way], pending: the way whose result isn't known yet, found, reach: false when the radio didn't answer}
const fix = () => (S().fix ||= load());
function load() {
	try {
		const was = JSON.parse(sessionStorage.getItem(STORE));
		if (was?.see && Array.isArray(was.tried)) return { ...was, found: null };
	} catch { /* nothing kept */ }
	return { see: null, tried: [], pending: null, found: null };
}
function keep() {
	const { see, tried, pending } = fix();
	try { sessionStorage.setItem(STORE, JSON.stringify({ see, tried, pending })); } catch { /* only for this page then */ }
}
function forget() {
	S().fix = null;
	try { sessionStorage.removeItem(STORE); } catch { /* the same */ }
}

// From a failure or the start page: the first question again, or how the last repair went
export function begin() {
	S().fix = null;
}
// For the problem report
export const fixContext = () => {
	const f = S().fix;
	return f?.see ? { see: f.see, tried: f.tried, state: f.found || f.reach === false ? state(f.found) : null, found: f.found } : null;
};

const goTo = (step) => { S().step = step; ctx.render(); document.getElementById("flasher")?.scrollIntoView({ block: "start" }); };
const LOOK = 1, REPAIR = 2;
const cards = (items, pick) => h("div", { class: "choice-grid" }, items.map(([id, title, text]) =>
	h("button", { class: "choice", type: "button", "data-fix": id, onclick: () => pick(id) }, h("strong", {}, title), text ? h("span", { class: "small muted" }, text) : null)));
const list = (keys) => h("ol", { class: "steps" }, keys.map((k) => h("li", {}, t(k))));
const works = () => button(t("flash.fix.works"), () => { diag.note("fixer: works now"); forget(); goTo(0); showDone(); });
function showDone() {
	S().forward(button(t("flash.nav.finish"), () => ctx.reset(), { primary: true }));
	document.querySelector("#flasher .flasher")?.replaceChildren(panel(t("flash.fix.done_title"), h("p", { id: "fix-done" }, t("flash.fix.done"))));
}

// ── 1. What do you see? ──
export function seeView() {
	const f = fix();
	S().forward(null);
	if (f.pending) {
		const after = (helped) => {
			diag.note("fixer: result", { way: f.pending, helped });
			if (helped === false) f.tried.push(f.pending);
			f.pending = null;
			keep();
			goTo(needsCheck(f.see) ? LOOK : REPAIR);
		};
		return h("div", { class: "flasher" }, panel(t("flash.fix.last_title"),
			h("p", {}, t("flash.fix.last", { way: t(`flash.fix.w.${f.pending}`), see: t(`flash.fix.s.${f.see}`) })),
			h("div", { class: "actions", id: "fix-last" }, works(), button(t("flash.fix.last_no"), () => { f.simple = true; after(false); }, { primary: true }),
				button(t("flash.fix.last_unfinished"), () => { f.simple = true; after(null); }), button(t("flash.fix.last_other"), () => { forget(); ctx.render(); }, { quiet: true }))));
	}
	return h("div", { class: "flasher" }, notice(t("flash.fix.calm"), "info"),
		panel(t("flash.fix.see_title"), cards(SEES.map((id) => [id, t(`flash.fix.s.${id}`), t(`flash.fix.s.${id}_text`)]), (id) => {
			S().fix = { see: id, tried: [], pending: null, found: null };
			keep();
			diag.note("fixer", { see: id });
			goTo(needsCheck(id) ? LOOK : REPAIR);
		})));
}

// ── 2. The simple things, then the look at the radio ──
const SIMPLE = { dark: ["battery", "out", "knob"], light: ["keys", "out"], stopped: ["battery", "out", "keys"], partway: ["cable", "stay"],
	deaf: ["volume", "antenna", "channel"], novoice: ["channel_digital", "volume"] };

export function lookView() {
	const f = fix();
	// Back from a repair that needed no look, or the page was opened here: the first question
	if (!f.see || !needsCheck(f.see)) { queueMicrotask(() => goTo(0)); return h("div", { class: "flasher" }); }
	if (!f.simple) {
		S().forward([works(), button(t("flash.fix.to_look"), async () => {
			await c7ui.freshSession();
			f.simple = true;
			ctx.render();
		}, { primary: true })]);
		return h("div", { class: "flasher" }, panel(t("flash.fix.simple_title"), h("p", {}, t(f.see === "partway" ? "flash.fix.simple_partway" : "flash.fix.simple")),
			list(SIMPLE[f.see].map((k) => `flash.fix.try.${k}`)), h("p", { class: "small muted" }, t("flash.fix.look_writes_nothing"))));
	}
	const out = h("div", { class: "flasher" });
	const cant = h("p", { id: "fix-cant" }, t("flash.fix.cant_lead"), " ",
		h("a", { href: "#", onclick: async (e) => { e.preventDefault(); f.found = null; f.reach = false; diag.note("fixer: no connection"); await c7ui.freshSession(); goTo(REPAIR); } }, t("flash.fix.cant")));
	out.append(h("div", { class: "notice info" }, h("p", {}, t("flash.fix.look_writes_nothing")), cant), c7ui.lookPanel(() => read(out, f)));
	return out;
}

async function read(out, f) {
	const bar = progressBar(), here = () => S().fix === f && out.isConnected;
	S().forward(null);
	out.replaceChildren(panel(t("flash.fix.reading_title"), h("p", {}, t("flash.fix.reading")), h("p", { class: "muted", role: "status" }, spinner(), t("flash.fix.reading_wait")), bar.el));
	try {
		const found = await c7ui.inspect(await ctx.image(), (what, d, n) => bar.set(d, n, t(`flash.fix.r.${what}`)));
		if (!here()) return;
		f.found = found;
		f.reach = true;
		diag.note("fixer: found", { state: state(found), ...found });
		goTo(REPAIR);
	} catch (e) {
		diag.error("fixer look", e);
		if (!here()) return;
		out.replaceChildren(errorNotice(t("flash.fix.lost")), h("details", { class: "small" }, h("summary", {}, t("flash.fix.lost_more")), h("p", {}, ctx.errorText(e))));
		S().forward([button(t("flash.fix.cant"), async () => { f.found = null; f.reach = false; await c7ui.freshSession(); goTo(REPAIR); }, { quiet: true }),
			button(t("report.try_again"), async () => { await c7ui.freshSession(); ctx.render(); }, { primary: true })]);
	}
}

// ── 3. What was found, and the repair ──
const canRecover = () => inCps || inApp;

function foundList(f) {
	const x = f.found;
	if (!x) return null;
	const line = (ok, key, fmt) => h("li", { "data-state": ok === null ? "skip" : ok ? "ok" : "bad" }, h("span", {}, t(key, fmt)));
	const st = state(x);
	return h("ul", { class: "c7-checks", id: "fix-found" }, line(x.boot, x.boot ? "flash.fix.f.boot" : "flash.fix.f.boot_bad"),
		line(["whole", "nocodec", "nocal"].includes(st) ? true : ["stock", "open"].includes(st) || st === "other" ? null : st === "boot" ? null : false, `flash.fix.f.fw_${["nocodec", "nocal"].includes(st) ? "whole" : st}`,
			{ n: x.total ? Math.floor((x.same / x.total) * 100) : 0, version: x.version || "" }),
		x.codec === null ? null : line(x.codec, x.codec ? "flash.fix.f.codec" : "flash.fix.f.codec_bad"),
		line(x.cal, x.cal ? "flash.fix.f.cal" : x.cal === false ? "flash.fix.f.cal_bad" : "flash.fix.f.cal_unsure"));
}

export function repairView() {
	const f = fix();
	if (!f.see) { queueMicrotask(() => goTo(0)); return h("div", { class: "flasher" }); }
	const all = ways(f.see, f.found, { stock: !inApp, factory: c7ui.canFactory() });
	const best = recommend(all, f.tried);
	const checked = needsCheck(f.see), st = checked ? state(f.found) : null;
	diag.note("fixer: repairs", { state: st, best, tried: f.tried.join(",") });
	const text = (w) => t(w === "recovery" && !canRecover() ? "flash.fix.w.recovery_elsewhere" : w === "install" && st === "nocodec" ? "flash.fix.w.install_codec" : `flash.fix.w.${w}_text`);
	const out = h("div", { class: "flasher" });
	const start = (w) => run(w, f, out);
	const noButton = best === "recovery" && !canRecover();
	S().forward([f.reach && f.found ? button(t("flash.fix.leave"), async () => { await c7ui.restartRadio(); ctx.reset(); }, { quiet: true }) : null,
		noButton ? button(t("flash.fix.last_no"), () => { f.tried.push(best); keep(); ctx.render(); }) : button(t(`flash.fix.go.${best}`), () => start(best), { primary: true })]);
	const others = all.filter((w) => w !== best && !(w === "recovery" && !canRecover()));
	out.append(...[panel(t("flash.fix.found_title"), checked ? h("p", { id: "fix-state", "data-state": st }, h("b", {}, t(`flash.fix.st.${st}`))) : null, foundList(f),
		st === "noreach" ? list(["cable", "battery", "order", "other"].map((k) => `flash.fix.no.${k}`)) : null,
		st === "noreach" ? h("p", {}, button(t("flash.fix.again_look"), () => { f.reach = undefined; goTo(LOOK); }, { primary: true })) : null),
	panel(t(best === "report" ? "flash.fix.report_title" : "flash.fix.best_title"), h("div", { class: "notice action", id: "fix-best", "data-fix": best },
		h("p", {}, h("b", {}, t(`flash.fix.w.${best}`))), h("p", {}, text(best)))),
	others.length ? panel(t("flash.fix.others_title"), cards(others.map((w) => [w, `${t(`flash.fix.w.${w}`)}${f.tried.includes(w) ? ` (${t("flash.fix.tried")})` : ""}`, text(w)]), start)) : null].filter(Boolean));	// append() would write a null as "null"
	return out;
}

async function run(w, f, out) {
	diag.note("fixer: start", { way: w });
	if (w === "report") return reportDialog();
	f.pending = w;
	keep();
	const task = (name) => { S().task = name; S().step = 0; S().fix = null; ctx.render(); };
	if (w === "install" || w === "factory") {
		if (w === "factory") { await c7ui.freshSession(); c7ui.forceFactory(); }
		S().recovering = true;
		S().now = { kind: "unknown" };
		S().requested = null;
		S().c7want = null;
		return task("install");
	}
	if (w === "stock") {
		S().restoreHint = "stock";
		return task("restore");
	}
	if (w === "codeplug") return location.assign(`../codeplug/index.html${S().sim ? "#sim" : ""}`);
	if (w === "recovery") {
		// Recovery meets the loader that still runs on the radio; the cable must be free for it
		await c7ui.freshSession();
		return location.assign(`${recoveryHref}${S().sim ? "#sim" : ""}`);
	}
	// restart: out of loader mode, into whatever is on it
	await c7ui.restartRadio();
	S().forward([works(), button(t("flash.fix.last_no"), () => { f.pending = null; f.tried.push("restart"); keep(); ctx.render(); }, { primary: true })]);
	out.replaceChildren(panel(t("flash.fix.w.restart"), h("p", { id: "fix-restarted" }, t("flash.fix.restarted")), list(["out", "wait"].map((k) => `flash.fix.try.${k}`))));
}
