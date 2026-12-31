// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// "Build your own firmware": a check box for each feature, bars that show what fits, and the firmware made from it.
// The choices themselves are choices.js, the building the program's (electron/builder); in a browser, GitHub does it.

import { Choices, buildKey } from "./choices.js?v=a28eb30b3e";
import { t, num, ROOT, h, button, notice, panel, download, progressBar, stopBars } from "./dom.js?v=cf4334354d";
import { inCps } from "../program.js?v=e6fda6b9c6";
import { forDevBuild } from "./manifest.js?v=b77fcbe9b8";
import * as diag from "../diag.js?v=6bc65dfa33";

const STORE = "sm00z-own-firmware";	// { code, known: the features this browser has shown }
const kb = (n) => num(Math.max(1, Math.round(n / 1024)));
const kbUp = (n) => num(Math.max(1, Math.ceil(n / 1024)));
const name = (id) => t(`builder.c.${id}.title`);
const names = (ids) => { const n = [...ids].map(name); return n.length > 1 ? t("builder.list_and", { a: n.slice(0, -1).join(", "), b: n.at(-1) }) : n[0] ?? ""; };
const bold = (text) => text.split("**").map((x, i) => (i % 2 ? h("strong", {}, x) : x));

let loaded = null;
const load = async () => (loaded ??= await (async () => {
	const r = await fetch(`${ROOT}data/picker.json`);
	if (!r.ok) throw new Error(`picker.json: HTTP ${r.status}`);
	const kit = await r.json();
	const can = inCps && await fetch("/sm00z-builder/about").then((x) => x.json()).then((x) => !!x.can, () => false);
	return { kit, can };
})());

const stored = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
const store = (v) => { try { localStorage.setItem(STORE, JSON.stringify({ ...stored(), ...v })); } catch { /* blocked: chosen anew next time */ } };

// S: the page's state, kept while the page is open (own: this view's); board: the radio's; release(): the firmware this
// site has, { manifest, image }; onWrite(firmware): on to the radio with it
export function ownBuildView(S, { board, release, onWrite }) {
	const out = h("div", { class: "flasher own-build" });
	load().then(({ kit, can }) => {
		S.own ||= begin(kit);
		choose(out, S.own, { kit, can, board, release, onWrite });
	}, (e) => { diag.error("own firmware", e); loaded = null; out.replaceChildren(notice(t("builder.load_failed"), "bad")); });
	return out;
}

function begin(kit) {
	const c = new Choices(kit.table), was = stored(), all = c.items.map((i) => i.id);
	let fresh = [];
	if (was.code && c.read(was.code)) fresh = Array.isArray(was.known) ? all.filter((id) => !was.known.includes(id)) : [];
	else c.preset("all");
	return { c, fresh, parts: false, open: new Set(["voice"]), tip: null, said: null, before: null };
}

let tipsOff = null;
function choose(out, own, ctx) {
	const { c } = own, { kit, can } = ctx;
	const list = h("div", { class: "own-list" }), side = h("div", { class: "own-side" });
	const draw = (focus = null) => {
		store({ code: c.code(), ...(own.fresh.length ? {} : { known: c.items.map((i) => i.id) }) });
		const now = c.presetNow();
		list.replaceChildren(...[own.fresh.length ? news() : null, presets(now), ...c.table.groups.map(group),
			h("label", { class: "toggle own-parts" }, h("input", { type: "checkbox", id: "own-parts", checked: own.parts, onchange: (e) => { own.parts = e.target.checked; draw("own-parts"); } }), h("span", {}, t("builder.advanced")), h("span"))].filter(Boolean));
		side.replaceChildren(...sideOf().filter(Boolean));
		if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
	};
	// what a click did beyond itself, with the way back
	const change = (id, act, focus) => {
		const before = c.copy(), was = new Set(c.on), told = act();
		const on = told.on.filter((x) => x !== id), off = told.off.filter((x) => x !== id);
		const stood = off.filter((x) => c.byId.get(x).main.concat(c.byId.get(id).main).some((s) => c.table.instead[s] && (c.owner.get(c.table.instead[s])?.id === id || c.owner.get(c.table.instead[s])?.id === x)));
		const gone = off.filter((x) => !stood.includes(x));
		own.said = [on.length ? t("builder.also_on", { name: name(id), others: names(on) }) : null, gone.length ? t("builder.also_off", { name: name(id), others: names(gone) }) : null,
			stood.length ? t("builder.instead", { name: name(id), others: names(stood) }) : null].filter(Boolean);
		own.before = own.said.length ? before : null;
		for (const x of [...on, ...off]) own.open.add(c.table.groups.find((g) => g.items.some((i) => i.id === x)).id);
		draw(focus);
		return was;
	};

	const news = () => h("div", { class: "notice info own-news", role: "note" }, h("p", {}, h("strong", {}, `${t("builder.new_title")}. `), t("builder.new_text")),
		h("ul", {}, own.fresh.map((id) => h("li", {}, h("strong", {}, name(id)), ": ", t(`builder.c.${id}.text`)))),
		button(t("builder.new_ok"), () => { own.fresh = []; draw(); }, { quiet: true }));

	const presets = (now) => h("div", { class: "own-presets", role: "group", "aria-label": t("builder.presets") }, h("span", { class: "small muted" }, t("builder.presets")),
		[...c.table.presets, "none"].map((p) => h("button", { class: "btn", type: "button", id: `own-preset-${p}`, "aria-pressed": String(p === now || (p === "none" && !c.on.size)), onclick: () => {
			const before = c.copy();
			if (p === "none") c.take({ on: [], off: [] }); else c.preset(p);
			own.before = c.code() === before.code() ? null : before;
			own.said = own.before ? [t(`builder.preset.${p}`)] : null;
			draw(`own-preset-${p}`);
		} }, t(`builder.preset.${p}`))));

	const group = (g) => {
		const n = g.items.filter((i) => c.on.has(i.id)).length;
		return h("details", { class: "feature-group", open: own.open.has(g.id), ontoggle: (e) => { if (e.target.open) own.open.add(g.id); else own.open.delete(g.id); } },
			h("summary", {}, t(`builder.g.${g.id}`), h("span", { class: "group-count small muted" }, t("builder.count", { n, all: g.items.length }))), g.items.map(row));
	};

	const row = (i) => {
		const on = c.on.has(i.id), no = on ? null : c.tooBig(i.id), id = `own-${i.id}`, tight = !on && !no && c.mayNotFit(i.id);
		return h("div", { class: `own-row${no ? " own-no" : ""}` },
			h("div", { class: "toggle" }, h("input", { type: "checkbox", id, checked: on, disabled: !!no, "aria-describedby": `${id}-text`, onchange: (e) => change(i.id, () => c.set(i.id, e.target.checked), id) }),
				h("div", { class: "feature" }, h("label", { for: id }, name(i.id)), i.experimental ? h("span", { class: "own-tag" }, t("builder.experimental")) : null, own.fresh.includes(i.id) ? h("span", { class: "own-tag own-new" }, t("builder.new_badge")) : null,
					info(i), h("span", { class: "why", id: `${id}-text` }, t(`builder.c.${i.id}.text`)),
					no ? h("span", { class: "why own-why" }, t("builder.no_room", { kb: kbUp(no.by) }), " ", h("button", { class: "btn btn-quiet btn-small", type: "button", onclick: () => makeRoom(i.id) }, t("builder.make_room"))) : null,
					tight ? h("span", { class: "why own-tight" }, t("builder.may_not_fit")) : null), h("span")),
			own.parts && on && i.parts.length ? h("div", { class: "own-sub" }, i.parts.map((p) => part(i, p))) : null);
	};
	const part = (i, p) => {
		const id = `own-p-${p}`, sw = c.switches(), unmet = c.unmet(p, sw), want = !c.off.has(p);
		return h("div", { class: "toggle" }, h("input", { type: "checkbox", id, checked: sw.has(p), onchange: (e) => change(i.id, () => c.setSwitch(p, e.target.checked), id) }),
			h("div", { class: "feature" }, h("label", { for: id }, t(`builder.p.${p}`)), want && unmet.length ? h("span", { class: "why" }, `${t("builder.tip_needs")} ${needNames(unmet)}`) : null), h("span"));
	};
	const needNames = (list) => names(new Set(list.map((n) => [n].flat()[0]).map((s) => c.owner.get(s)?.id).filter(Boolean)));

	// The (i): opens on hover, and on a click or tap stays open until the next one
	const info = (i) => {
		const id = `own-tip-${i.id}`;
		const tip = h("div", { class: "tip", id, role: "note", hidden: own.tip !== i.id }, h("p", {}, t(`builder.c.${i.id}.more`)), i.experimental ? h("p", { class: "tip-na" }, t("builder.tip_experimental")) : null, facts(i));
		const b = h("button", { class: "info", type: "button", "aria-expanded": String(own.tip === i.id), "aria-controls": id, "aria-label": t("builder.more", { name: name(i.id) }) }, "i");
		const show = (yes) => { tip.hidden = !yes; b.setAttribute("aria-expanded", String(yes)); if (yes) place(tip); };
		b.addEventListener("click", () => { const open = own.tip !== i.id; closeTips(); own.tip = open ? i.id : null; show(open); });
		const box = h("span", { class: "own-info" }, b, tip);
		box.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && !own.tip) show(true); });
		box.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && own.tip !== i.id) show(false); });
		return box;
	};
	const place = (tip) => { tip.style.transform = ""; const r = tip.getBoundingClientRect(), over = r.right - document.documentElement.clientWidth + 12; if (over > 0) tip.style.transform = `translateX(${-Math.min(over, r.left - 8)}px)`; };
	const closeTips = () => { own.tip = null; for (const x of list.querySelectorAll(".own-info")) { x.lastChild.hidden = true; x.firstChild.setAttribute("aria-expanded", "false"); } };
	tipsOff?.abort();	// the view drawn before
	tipsOff = new AbortController();
	document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeTips(); }, { signal: tipsOff.signal });
	document.addEventListener("click", (e) => { if (own.tip && !e.target.closest(".own-info")) closeTips(); }, { signal: tipsOff.signal });
	const facts = (i) => {
		const need = new Set(i.main.flatMap((s) => c.table.needs[s] ?? []).map((n) => [n].flat()[0]).map((s) => c.owner.get(s)?.id).filter((x) => x && x !== i.id));
		const size = [0, 1].map((k) => [...i.main, ...i.parts].reduce((n, s) => n + Math.max(0, c.table.sizes.sizes[s]?.[k] ?? 0), 0));
		return h("dl", { class: "kv-list small" }, i.parts.length ? [h("dt", {}, t("builder.tip_parts")), h("dd", {}, i.parts.map((p) => t(`builder.p.${p}`)).join(", "))] : null,
			need.size ? [h("dt", {}, t("builder.tip_needs")), h("dd", {}, names(need))] : null,
			h("dt", {}, t("builder.tip_size")), h("dd", {}, t("builder.tip_sizes", { flash: kb(size[0]), ram: num(Math.max(0.1, Math.round(size[1] / 102.4) / 10)) })));
	};

	const sideOf = () => {
		const exact = c.exact(), now = exact ?? c.size(), most = c.most(), err = exact ? [0, 0] : c.table.sizes.error, near = [0, 1].some((k) => now[k] + err[k] > most[k]), past = [0, 1].some((k) => now[k] > most[k]);
		const meter = (k, label) => h("div", { class: "own-meter" }, h("div", { class: "own-meter-top" }, h("strong", {}, t(label)), h("span", { class: "small" }, t(exact ? "builder.bar_exact" : "builder.bar", { used: kb(now[k]), all: num(Math.floor(most[k] / 1024)) }))),
			h("div", { class: "own-bar", role: "meter", "aria-label": t(label), "aria-valuemin": 0, "aria-valuemax": Math.floor(most[k] / 1024), "aria-valuenow": Math.min(Math.floor(most[k] / 1024), Math.round(now[k] / 1024)) }, h("span", { class: now[k] + err[k] > most[k] ? "near" : "", style: `width:${Math.min(100, now[k] / most[k] * 100).toFixed(1)}%` })));
		const code = h("input", { type: "text", class: "own-code", id: "own-code", value: c.code(), spellcheck: "false", autocomplete: "off", "aria-label": t("builder.code") }), told = h("p", { class: "small", role: "status" });
		return [meter(0, "builder.flash"), meter(1, "builder.ram"), exact ? null : h("p", { class: past ? "small own-tight" : "small muted" }, t(past ? "builder.bar_past" : near ? "builder.bar_near" : "builder.bar_note")),
			h("div", { class: "own-said", role: "status" }, own.said ? [...own.said.map((x) => h("p", {}, x)), own.before ? button(t("builder.undo"), () => { c.take(own.before); own.before = own.said = null; draw(); }, { quiet: true }) : null] : null),
			can ? button(t("builder.get"), () => make(out, own, ctx), { primary: true }) : null,
			h("details", { class: "small own-more" }, h("summary", {}, t("builder.code")), h("p", {}, t("builder.code_text")), code,
				h("div", { class: "own-buttons" }, copy(() => c.code(), told), button(t("builder.code_use"), () => {
					const before = c.copy(), left = c.read(code.value);
					if (!left) { c.take(before); told.textContent = t("builder.code_bad"); return; }
					own.before = before; own.said = [left.length ? t("builder.code_unknown", { words: left.join(", ") }) : t("builder.code")];
					draw();
				}, { quiet: true })), told),
			github(own, can)];
	};
	const makeRoom = (id) => {
		const body = h("div", { class: "own-room" }), title = h("h2", { id: "own-room-title" }, t("builder.room_title", { name: name(id) }));
		const dlg = h("dialog", { class: "confirm", "aria-labelledby": "own-room-title" }, title, h("p", {}, t("builder.room_text", { name: name(id) })), body, h("div", { class: "confirm-actions" }, button(t("builder.close"), () => dlg.close(), { quiet: true })));
		const before = c.copy(), gone = [];
		const fill = () => {
			const no = c.tooBig(id);
			if (!no) return dlg.close();
			body.replaceChildren(h("p", { role: "status" }, t("builder.no_room", { kb: kbUp(no.by) })), ...c.roomFrom(no.memory, id).slice(0, 12).map((r) => h("button", { class: "btn btn-quiet", type: "button", onclick: () => { gone.push(...c.set(r.id, false).off); fill(); } }, name(r.id), " ", h("span", { class: "small muted" }, t("builder.room_frees", { kb: kbUp(r.frees) })))));
		};
		dlg.addEventListener("close", () => {
			dlg.remove();
			if (gone.length && !c.tooBig(id)) { c.set(id, true); own.before = before; own.said = [`${name(id)} ✓`]; } else if (gone.length) c.take(before);	// closed halfway: as it was
			draw(`own-${id}`);
		});
		document.body.append(dlg);
		fill();
		dlg.showModal();
	};
	out.replaceChildren(panel(t("builder.card"), h("p", {}, t("builder.lead")), h("details", { class: "own-basics", open: true }, h("summary", {}, t("builder.basics")), h("p", { class: "small" }, t("builder.basics_text")),
			h("ul", { class: "small" }, ["listen", "scan", "edit", "look", "care", "system"].map((x) => h("li", {}, bold(t(`builder.basics.${x}`))))), h("p", { class: "small" }, t("builder.basics.tx"))),
		h("div", { class: "own-cols" }, list, side)));
	draw();
}

const copy = (text, told) => button(t("builder.code_copy"), async () => { try { await navigator.clipboard.writeText(text()); told.textContent = t("builder.code_copied"); } catch { document.getElementById("own-code")?.select(); } }, { quiet: true });

function github(own, can) {
	const told = h("p", { class: "small", role: "status" }), where = loaded && own.c.table.github;
	return h("details", { class: "small own-more", id: "own-github", open: !can }, h("summary", {}, t("builder.github.title")), h("p", {}, t("builder.github.why")), where ? null : h("p", {}, h("strong", {}, t("builder.github.later"))),
		h("ol", {}, h("li", {}, t("builder.github.1"), h("code", { class: "own-code-text" }, own.c.code()), copy(() => own.c.code(), told), told), [2, 3, 4, 5, 6].map((n) => h("li", {}, bold(t(`builder.github.${n}`))))),
		where ? h("a", { href: where, target: "_blank", rel: "noopener" }, t("builder.github.open")) : null);
}

// The same features as the firmware this site has: that one
async function released(on, release) {
	try {
		const r = await release(), has = String(r.manifest.features).split(",").filter((x) => !["PAGERS_OWN", "PAGER_SOUND", "KEY_QUIET", "ALERT_SCREENS", "REPLY_WAIT"].includes(x)).sort().join();
		return has === [...on].sort().join() ? r : null;
	} catch { return null; }
}

async function make(out, own, { kit, can, board, release, onWrite }) {
	const { c } = own, sw = c.switches(), back = () => choose(out, own, { kit, can, board, release, onWrite });
	const all = c.whole(sw);
	const bar = progressBar({ stay: false }), again = h("p", { class: "small" });
	let stopped = false;
	const quit = button(t("builder.stop"), () => { stopped = true; quit.disabled = true; fetch("/sm00z-builder/stop", { method: "POST" }).catch(() => {}); });
	out.replaceChildren(panel(t("builder.work.title"), h("div", { role: "status" }, bar.el), again, h("p", { class: "small muted" }, t("builder.work.time")), quit));
	out.scrollIntoView({ block: "start" });
	const part = { find: 0, download: .3, prepare: .02, compile: .05, link: .75, check: .92 };
	const show = (m) => {
		if (m.again) again.textContent = t("builder.work.again");
		const at = m.what === "compile" ? .05 + .7 * (m.part || 0) : part[m.what] ?? 0;
		bar.set(Math.round(at * 100), 100, t(`builder.work.${m.what}`));
	};
	show({ what: "find" });
	let done = null, failed = null, image = null;
	try {
		const ready = await released(all, release);
		if (ready) { done = { from: "release" }; image = ready; } else {
			const key = await buildKey(kit.id, sw), r = await fetch(`/sm00z-builder/build?key=${key}`, { method: "POST", body: JSON.stringify({ on: [...sw] }) });
			if (!r.ok) throw Object.assign(new Error(`builder: ${r.status}`), { why: r.status === 409 ? "busy" : "other" });
			const from = r.body.pipeThrough(new TextDecoderStream()).getReader();
			for (let rest = "", x; !(x = await from.read()).done;) {
				const lines = (rest + x.value).split("\n");
				rest = lines.pop();
				for (const m of lines.map((l) => JSON.parse(l))) if (m.done) done = m.done; else if (m.error) failed = m; else show(m);
			}
			if (done) {
				const bytes = new Uint8Array(await fetch(`/sm00z-builder/image?key=${key}`).then((x) => { if (!x.ok) throw new Error(`image: ${x.status}`); return x.arrayBuffer(); }));
				image = { image: bytes, manifest: await describe(board, bytes, done, all, kit) };
				if (image.manifest.image.sha256 !== done.sha256) throw new Error("the image isn't the one that was built");
			}
		}
	} catch (e) { failed = { error: e.why || "other", detail: String(e.message || e) }; }
	stopBars();
	if (stopped && !done) failed = { error: "stopped" };
	if (!out.isConnected) return;
	if (!done || !image) {
		failed ||= { error: "other", detail: "no answer" };
		diag.note("own firmware", `${failed.error} ${c.code()}`);
		const over = failed.over || {}, big = failed.error === "too_big", known = ["stopped", "disk_full", "no_access", "no_compiler", "busy"].includes(failed.error);
		const text = big ? t("builder.fail.too_big") : t(`builder.fail.${known ? failed.error : "other"}`);
		const off = big ? c.enough({ flash: over.FLASH || 0, ram: over.RAM || 0 }) : null, listed = off?.one.length ? off.one.slice(0, 8) : off?.all ?? [];
		const missing = big ? [["FLASH", "flash"], ["RAM", "ram"]].map(([m, k]) => h("li", {}, over[m] ? t(`builder.fail.short_${k}`, { kb: kbUp(over[m]) }) : t(`builder.fail.fits_${k}`))) : [];
		out.replaceChildren(panel(t("builder.fail.title"), notice(text, failed.error === "stopped" ? "info" : "bad"),
			big ? h("ul", { class: "own-short" }, missing) : null,
			listed.length ? [h("p", {}, t(off.one.length ? "builder.fail.any_of" : "builder.fail.all_of")), h("ul", { class: "own-off" }, listed.map((id) => h("li", {}, name(id))))] : null, known || big ? null : h("p", { class: "small" }, t("builder.code"), ": ", h("code", {}, c.code())),
			failed.detail && failed.error !== "stopped" && !big ? h("details", { class: "small" }, h("summary", {}, t("builder.fail.details")), h("pre", { class: "log" }, failed.detail)) : null,
			button(t("builder.fail.back"), back, { primary: true }), failed.error === "no_compiler" ? github(own, false) : null));
		return;
	}
	const firmware = { ...image, source: t("builder.source", { name: presetName(c) }), origin: "built", variant: "scanner" }, free = (m) => kb(m.size - m.used), file = `sm00z-${kit.label}-custom-${done.sha256?.slice(0, 8) ?? "release"}.bin`;
	out.replaceChildren(panel(t("builder.done.title"), notice(t(`builder.done.${done.from}`), "ok"),
		done.flash && done.ram ? h("p", {}, t("builder.done.free", { flash: free(done.flash), ram: free(done.ram) })) : null,
		done.flash && done.flash.size - done.flash.used < kit.table.room.flash_note ? h("p", { class: "small own-tight" }, t("builder.done.little")) : null,
		h("p", { class: "small muted" }, t("builder.done.codeplug")),
		h("div", { class: "own-buttons" }, button(t("builder.done.write"), () => onWrite(firmware), { primary: true }), button(t("builder.done.save"), () => { download(file, image.image); download(file.replace(/bin$/, "json"), JSON.stringify(image.manifest, null, 2), "application/json"); }, { quiet: true }), button(t("builder.done.change"), back, { quiet: true }))));
}
const presetName = (c) => t(`builder.preset.${c.presetNow() || "own"}`);

// The release manifest of a build made here (sm00z/firmware tools/release.py writes the same)
async function describe(board, image, done, all, kit) {
	const m = await forDevBuild(board, image), day = new Date(kit.git_time * 1000).toISOString().slice(0, 10).replaceAll("-", ".");
	delete m.dev_build;
	return { ...m, version: `${day}-cp29-sm00Z-${kit.label}-custom`, git: kit.git, git_time: kit.git_time, variant: "scanner", features: all.join(",") };
}
