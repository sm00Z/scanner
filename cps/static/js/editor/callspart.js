// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The Recordings page: the calls the radio recorded, played here, saved as WAV files, locked and deleted; the radio's call
// log; and how the radio's storage is shared out. Nothing here is part of the codeplug
import { Calls, CallsError, DMR, fileName, kind, length, namer, wav, when } from "../codeplug/calls.js?v=ae74ebdaa4";
import { zip } from "../flasher/zip.js?v=1a8b14e683";
import { traceText } from "../codeplug/tracelog.js?v=2cde8afc17";
import { stringify } from "../codeplug/csv.js?v=04d767acd6";

import { inApp } from "../flasher/phoneapp.js?v=fe2058ac57";
import { phoneCalls } from "./phonecalls.js?v=9e058270ee";

const PAGE = 200;
// What was listed, kept while the editor is open: a list of one radio at one moment
const S = { info: null, calls: null, more: false, picked: new Set(), log: null, filter: "", sound: new Map(), playing: null };

const mb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
// a radio's refusal, in the page's language
const errorText = (e, t) => (e.key ? t(`editor.calls.err.${e.key}`) : e.message);

export function callsTab(api) {
	const { h, t, button, say, download, confirmDialog } = api;
	const names = namer(api.model.contacts, api.model.channels);
	const redraw = () => api.refresh();
	const toTop = () => document.querySelector(".calls-table")?.scrollTo(0, 0);	// another list: from its start (a redraw keeps the place)
	const run = (title, fn) => api.withCalls(title, async (calls, bar, signal) => {
		try {
			return await fn(calls, bar, signal);
		} catch (e) {
			if (e?.name === "AbortError") return undefined;
			if (!(e instanceof CallsError)) throw e;
			say(errorText(e, t), "warn");
			return undefined;
		}
	});
	const got = (bar) => (n, of) => bar.set(n, of);

	const load = (after = null) => run(t("editor.calls.reading_list"), async (calls, bar, signal) => {
		const info = await calls.info();
		if (!info) return say(t("editor.calls.no_recording"), "warn");
		if (!info.ready) return say(t("editor.calls.busy"), "warn");
		const r = await calls.list({ after, max: PAGE, progress: got(bar), signal });
		S.info = info;
		S.calls = after ? [...S.calls, ...r.calls] : r.calls;
		S.more = r.more;
		if (!after) {
			S.picked.clear();
			toTop();
		}
		redraw();
	});

	async function soundOf(calls, c, bar, signal) {
		if (!S.sound.has(c.id)) {
			S.sound.set(c.id, wav(await calls.sound(c, { progress: got(bar), signal })));
			if (S.sound.size > 60) S.sound.delete(S.sound.keys().next().value);
		}
		return S.sound.get(c.id);
	}

	const play = (c) => run(t("editor.calls.getting", { name: names.to(c) }), async (calls, bar, signal) => {
		const b = await soundOf(calls, c, bar, signal);
		if (S.playing) URL.revokeObjectURL(S.playing.url);
		S.playing = { id: c.id, title: `${names.to(c)}, ${when(c)}`, url: URL.createObjectURL(new Blob([b], { type: "audio/wav" })), start: true };
		redraw();
	});

	const chosen = () => (S.calls ?? []).filter((c) => S.picked.has(c.id));
	const save = (list) => run(list.length > 1 ? t("editor.calls.getting_n", { n: list.length }) : t("editor.calls.getting", { name: names.to(list[0]) }), async (calls, bar, signal) => {
		const files = [], used = new Set(), missed = [];
		const all = list.reduce((n, c) => n + c.frames, 0);
		let before = 0;
		for (const c of list) {
			try {
				const part = { set: (n) => bar.set(before + n, all) };
				let name = fileName(c, names);
				for (let k = 2; used.has(name.toLowerCase()); k++) name = fileName(c, names).replace(/\.wav$/, ` (${k}).wav`);
				used.add(name.toLowerCase());
				files.push({ name, data: await soundOf(calls, c, part, signal) });
			} catch (e) {
				if (!(e instanceof CallsError)) throw e;
				missed.push(`${names.to(c)} ${when(c)}: ${errorText(e, t)}`);
			}
			before += c.frames;
		}
		if (files.length === 1) download(files[0].name, files[0].data);
		else if (files.length) download(`Recordings ${files.length} calls.zip`, await zip(files));
		if (missed.length) say(t("editor.calls.not_saved", { n: missed.length, list: missed.slice(0, 3).join("; ") }), "warn");
	});

	const lock = (c) => run(c.locked ? t("editor.calls.unlocking") : t("editor.calls.locking"), async (calls) => {
		await calls.set(c, c.locked ? "unlock" : "lock");
		c.locked = !c.locked;
		S.info = await calls.info();
		redraw();
	});
	const remove = (list) => confirmDialog(list.length === 1 ? t("editor.calls.delete_one", { name: names.to(list[0]), when: when(list[0]) })
		: t(list.some((c) => c.locked) ? "editor.calls.delete_locked" : "editor.calls.delete_many", { n: list.length }), t("editor.calls.delete"), () =>
		run(t("editor.calls.deleting"), async (calls, bar, signal) => {
			let n = 0;
			for (const c of list) {
				if (signal.aborted) break;
				await calls.set(c, "delete").catch((e) => { if (!(e instanceof CallsError)) throw e; });	// already gone: gone
				S.calls = S.calls.filter((x) => x !== c);
				S.picked.delete(c.id);
				bar.set(++n, list.length);
			}
			S.info = await calls.info();
			redraw();
		}));

	const getLog = () => run(t("editor.calls.reading_log"), async (calls, bar, signal) => {
		const info = await calls.info();
		if (!info) return say(t("editor.calls.no_log"), "warn");
		S.info = info;
		S.log = await calls.log({ max: Math.max(1, info.log), progress: got(bar), signal });
		redraw();
	});
	const logCsv = () => download("Call log.csv", stringify([["Time", "Talk group", "Talk group ID", "From", "From ID", "Seconds", "Kind", "RFSS", "Site", "Priority", "Emergency"],
		...S.log.map((c) => [when(c), c.unit ? "" : names.to(c), c.dst, names.from(c), c.src, c.seconds.toFixed(1), kind(c), c.rfss ?? "", c.site ?? "", c.prio || "", c.emergency ? "yes" : ""])]));
	const clear = () => confirmDialog(t("editor.calls.clear_ask"), t("editor.calls.clear"), () => run(t("editor.calls.clearing"), async (calls) => {
		await calls.clearLog();
		S.log = [];
		redraw();
	}));
	// The debugging log, where the radio's firmware has it: straight into a file, and cleared
	const trace = !api.hasTrace ? null : {
		save: () => run(t("editor.trace.reading"), async (calls, bar, signal) => {
			const entries = await calls.trace({ progress: got(bar), signal });
			if (signal.aborted) return;
			if (!entries.length) return say(t("editor.trace.empty"), "warn");
			const now = new Date(), two = (n) => String(n).padStart(2, "0"), radio = api.firmware();
			const name = `Debugging log ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}.${two(now.getMinutes())}.txt`;
			download(name, new TextEncoder().encode(traceText(entries, { about: [`sm00Z debugging log${radio ? `, firmware ${radio}` : ""}`] })));
		}),
		clear: () => confirmDialog(t("editor.trace.clear_ask"), t("editor.calls.clear"), () => run(t("editor.trace.clearing"), async (calls) => {
			await calls.clearTrace();
			say(t("editor.trace.cleared"));
		})),
	};
	if (inApp) return phoneCalls(api, S, { names, chosen, load, getLog, soundOf, run, save, lock, remove, logCsv, clearLog: clear, trace, storage });

	// --- The recordings ---
	const shown = (S.calls ?? []).filter((c) => !S.filter || `${names.to(c)} ${names.from(c)} ${c.dst} ${c.src} ${when(c)} ${kind(c)}`.toLowerCase().includes(S.filter.toLowerCase()));
	const picks = chosen();
	const tick = (on, change, label) => h("input", { type: "checkbox", checked: on, "aria-label": label, onchange: (e) => { change(e.target.checked); redraw(); } });
	const find = h("input", { type: "search", value: S.filter, placeholder: t("editor.calls.find"), "aria-label": t("editor.calls.find_label"),
		onchange: (e) => { S.filter = e.target.value.trim(); toTop(); redraw(); } });
	const row = (c) => h("tr", { class: S.playing?.id === c.id ? "is-playing" : "" },
		h("td", {}, tick(S.picked.has(c.id), (on) => (on ? S.picked.add(c.id) : S.picked.delete(c.id)), t("editor.calls.choose_one", { name: names.to(c) }))),
		h("td", { class: "num" }, when(c) || t("editor.calls.no_time")), h("td", {}, c.emergency ? h("strong", {}, t("editor.calls.emergency") + " ") : null, names.to(c), c.locked ? h("span", { class: "calls-locked" }, t("editor.calls.locked")) : null), h("td", {}, names.from(c)),
		h("td", { class: "num" }, length(c), c.gap ? " " + t("editor.calls.parts_missing") : ""), h("td", {}, kind(c)), h("td", {}, c.rfss != null && c.site != null ? `${c.rfss}-${c.site}` : ""),
		h("td", { class: "calls-acts" }, button(t("editor.calls.play"), () => play(c), { quiet: true }), button(t("editor.calls.save"), () => save([c]), { quiet: true }),
			button(c.locked ? t("editor.calls.unlock") : t("editor.calls.lock"), () => lock(c), { quiet: true }), button(t("editor.calls.delete"), () => remove([c]), { quiet: true })));
	const heads = (...list) => h("tr", {}, ...list.map((x) => h("th", {}, x)));
	const out = [h("h2", {}, t("editor.tab.calls")),
		h("p", { class: "small muted" }, t("editor.calls.intro")),
		h("div", { class: "w2-btns" }, button(S.calls ? t("editor.calls.list_again") : t("editor.calls.list_get"), () => load(), { primary: !S.calls }),
			picks.length ? button(t("editor.calls.save_n", { n: picks.length }), () => save(picks), { primary: true }) : null,
			picks.length ? button(t("editor.calls.delete_n", { n: picks.length }), () => remove(picks), { quiet: true }) : null)];
	if (S.playing) {
		const player = h("audio", { controls: true, src: S.playing.url });
		if (S.playing.start) player.autoplay = true;
		S.playing.start = false;
		out.push(h("div", { class: "calls-player" }, h("span", {}, S.playing.title), player));
	}
	if (S.info) out.push(...storage(h, S.info, t));
	if (S.calls) {
		out.push(h("div", { class: "form-row" }, find, h("span", { class: "small muted" }, t(`editor.calls.${shown.length === S.calls.length ? "count" : "count_of"}${S.more ? "_so_far" : ""}`, { n: shown.length, total: S.calls.length }))));
		if (shown.length) {
			const every = shown.every((c) => S.picked.has(c.id));
			const all = tick(every, (on) => shown.forEach((c) => (on ? S.picked.add(c.id) : S.picked.delete(c.id))), t("editor.calls.choose_all"));
			out.push(h("div", { class: "ed-scanner-table calls-table" }, h("table", {}, h("thead", {}, heads(all, t("editor.calls.col_when"), t("editor.prio.talk_group"), t("editor.calls.col_from"), t("editor.calls.col_length"), t("editor.calls.col_kind"), t("editor.calls.col_site"), "")), h("tbody", {}, ...shown.map(row)))));
		} else out.push(h("p", {}, S.calls.length ? t("editor.calls.no_match") : t("editor.calls.empty")));
		if (S.more) out.push(button(t("editor.calls.older"), () => load(S.calls.at(-1)), { quiet: true }));
		if (S.calls.some((c) => c.codec === DMR)) out.push(h("p", { class: "small muted" }, t("editor.calls.dmr_slow")));
	}

	// --- The call log ---
	out.push(h("h3", {}, t("editor.calls.log")), h("p", { class: "small muted" }, t("editor.calls.log_help")),
		h("div", { class: "w2-btns" }, button(S.log ? t("editor.calls.log_again") : t("editor.calls.log_get"), getLog, { quiet: true }), S.log?.length ? button(t("editor.calls.csv"), logCsv, { quiet: true }) : null,
			S.log?.length ? button(t("editor.calls.log_clear"), clear, { quiet: true }) : null));
	if (S.log) out.push(S.log.length ? h("div", { class: "ed-scanner-table" }, h("table", {}, h("thead", {}, heads(t("editor.calls.col_when"), t("editor.prio.talk_group"), t("editor.calls.col_from"), t("editor.calls.col_length"), t("editor.calls.col_kind"), t("editor.calls.col_site"))),
		h("tbody", {}, ...S.log.slice(0, 500).map((c) => h("tr", {}, h("td", { class: "num" }, when(c)), h("td", {}, c.emergency ? t("editor.calls.emergency") + " " : "", names.to(c)), h("td", {}, names.from(c)),
			h("td", { class: "num" }, length(c)), h("td", {}, kind(c)), h("td", {}, c.rfss != null && c.site != null ? `${c.rfss}-${c.site}` : "")))))) : h("p", {}, t("editor.calls.log_empty")));
	if (S.log?.length > 500) out.push(h("p", { class: "small muted" }, t("editor.calls.log_newest", { n: S.log.length })));
	if (trace) out.push(h("h3", {}, t("editor.trace.title")), h("p", { class: "small muted" }, t("editor.trace.help")),
		h("div", { class: "w2-btns" }, button(t("editor.trace.save"), trace.save, { quiet: true }), button(t("editor.trace.clear"), trace.clear, { quiet: true })));
	return h("div", { class: "ed-scanner calls" }, ...out);
}

// The radio's 16 MB as it is shared out, and how much of the recordings' part is locked
function storage(h, info, t) {
	const all = 16 * 1048576, hours = info.bytes / 4096 * 6.72 / 3600;	// 16 pages of 21 P25 frames each
	const part = (cls, bytes, label) => h("span", { class: cls, style: `width:${((bytes / all) * 100).toFixed(2)}%`, title: `${label}: ${mb(bytes)}` });
	const free = info.bytes - info.locked, rest = all - info.bytes;
	const full = info.rounds > 1 ? t("editor.calls.been_full") : t("editor.calls.not_full");
	return [h("div", { class: "calls-store", role: "img", "aria-label": t("editor.calls.store_label", { size: mb(info.bytes), locked: mb(info.locked) }) },
		part("is-other", rest, t("editor.calls.store_other")), part("is-locked", info.locked, t("editor.calls.store_locked")), part("is-calls", free, t("editor.tab.calls"))),
	h("p", { class: "small muted" }, t("editor.calls.store_text", { size: mb(info.bytes), hours: hours.toFixed(1), locked: mb(info.locked) }) + ` ${full}`,
		info.lost ? " " + t("editor.calls.store_lost", { n: info.lost }) : "", info.bad ? " " + t("editor.calls.store_bad", { size: mb(info.bad) }) : "",
		info.locked * 5 >= info.bytes * 2 ? " " + t("editor.calls.store_nearly") : "")];
}
