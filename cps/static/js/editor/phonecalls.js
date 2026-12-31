// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The recordings inside the sm00Z Android app: the calls by day, a player that stays at the bottom, and the call log.
// What is asked of the radio is callspart.js's (api, S and the functions given here); this only shows it.
import { appSave, appShare, appToast } from "../flasher/phoneapp.js?v=fe2058ac57";
import { t } from "../flasher/dom.js?v=cf4334354d";
import { page } from "../i18n.js?v=c0ea2b4cfd";
import { zip } from "../flasher/zip.js?v=1a8b14e683";
import { fileName, kind, length, localTime, when } from "../codeplug/calls.js?v=ae74ebdaa4";
import { setBar, sheet, chip, searchBox } from "./phoneui.js?v=960ac1ecc3";
import { icon } from "../phone/shell.js?v=93d54ecfee";

const PLAY = "M8 5l11 7-11 7z", PAUSE = "M8 5v14M16 5v14", LOCK = "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3";
const V = { log: false, find: "", picking: false, audio: null, at: null, onEnd: null };
const kept = new Map();	// the recordings already saved for sharing: id => the file's name
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// The day a call was heard, by the radio's clock: Today, Yesterday, or the date
function day(c) {
	const d = localTime(c);
	if (!d) return t("editor.phone.no_date");
	const now = new Date(), days = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())) / 864e5);
	return days === 0 ? t("editor.phone.today") : days === 1 ? t("editor.phone.yesterday") : page.date(d, { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });
}
const time = (c) => { const d = localTime(c); return d ? page.date(d, { timeZone: "UTC", hour: "numeric", minute: "2-digit" }) : ""; };

// Playing: one sound at a time, going on while the page is drawn again
function player(url, title, id) {
	V.audio ??= new Audio();
	V.audio.src = url;
	V.at = { id, title };
	V.audio.play().catch(() => {});	// (Play is on the player)
}
export function stopPlaying() { V.audio?.pause(); }

export function phoneCalls(api, S, { names, chosen, load, getLog, soundOf, run, save, lock, remove, logCsv, clearLog, trace, storage }) {
	const { h, button } = api, redraw = () => api.refresh();
	const info = (c) => [time(c), c.rfss != null && c.site != null ? `${c.rfss}-${c.site}` : "", c.src ? (names.from(c) === String(c.src) ? `ID ${c.src}` : names.from(c)) : "", kind(c)].filter(Boolean).join(" \u00b7 ");
	const play = (c) => {
		if (V.at?.id === c.id && V.audio.src) return void (V.audio.paused ? V.audio.play().catch(() => {}) : V.audio.pause());
		return run(t("editor.calls.getting", { name: names.to(c) }), async (calls, bar, signal) => {
			const url = URL.createObjectURL(new Blob([await soundOf(calls, c, bar, signal)], { type: "audio/wav" }));
			if (V.url) URL.revokeObjectURL(V.url);
			player(V.url = url, names.to(c), c.id);
			redraw();
		});
	};
	// Saved in Downloads first, as Save does, then given to the app chosen; one file, a zip for several
	const share = async (list) => {
		const file = list.length === 1 && kept.get(list[0].id);
		if (file) return appShare(file);
		let made = null;
		await run(list.length > 1 ? t("editor.calls.getting_n", { n: list.length }) : t("editor.calls.getting", { name: names.to(list[0]) }), async (calls, bar, signal) => {
			const files = [], all = list.reduce((n, c) => n + c.frames, 0);
			let before = 0;
			for (const c of list) {
				const data = await soundOf(calls, c, { set: (n) => bar.set(before + n, all) }, signal);
				let name = fileName(c, names);
				for (let k = 2; files.some((f) => f.name === name); k++) name = fileName(c, names).replace(/\.wav$/, ` (${k}).wav`);
				files.push({ name, data });
				before += c.frames;
			}
			made = files.length === 1 ? files[0] : { name: `Recordings ${files.length} calls.zip`, data: await zip(files) };
		});
		if (!made) return;
		try {
			const { name } = await appSave(made.name, made.data, "audio/wav");
			if (list.length === 1) kept.set(list[0].id, name);
			appShare(name);
		} catch (e) {
			appToast(t("app.not_saved", { name: made.name, error: e.message }));
		}
	};

	const q = V.find.trim().toLowerCase();
	const match = (c) => !q || `${names.to(c)} ${names.from(c)} ${c.dst} ${c.src} ${when(c)} ${day(c)}`.toLowerCase().includes(q);
	const picks = chosen();
	const end = () => { V.picking = false; S.picked.clear(); redraw(); };
	const source = V.log ? S.log : S.calls;
	setBar({ title: V.picking ? t("editor.phone.chosen", { n: picks.length }) : t("editor.tab.calls"), here: "calls", back: V.picking ? end : V.log ? () => { V.log = false; redraw(); } : null,
		actions: V.picking ? [["on", t("editor.calls.choose_all"), () => { (S.calls ?? []).filter(match).forEach((c) => S.picked.add(c.id)); redraw(); }], ["close", t("editor.phone.done_choosing"), end]] : [["more", t("app.nav.more"), () => sheet(t("editor.tab.calls"), V.log ? [
			{ label: t("editor.calls.log_again"), fn: getLog }, { label: t("editor.calls.csv"), disabled: !S.log?.length, fn: logCsv }, { label: t("editor.calls.log_clear"), danger: true, disabled: !S.log?.length, fn: clearLog },
		] : [
			{ label: t(S.calls ? "editor.calls.list_again" : "editor.calls.list_get"), fn: () => load() },
			{ label: t("editor.phone.several"), note: t("editor.phone.several_calls"), disabled: !S.calls?.length, fn: () => { V.picking = true; redraw(); } },
			{ label: t("editor.tab.record"), note: t("editor.phone.in_codeplug"), fn: () => api.show("record") },
			...(trace ? [{ label: t("editor.trace.save"), fn: trace.save }, { label: t("editor.trace.clear"), danger: true, fn: trace.clear }] : []),
		])]] });

	const rows = [];
	let last = null;
	const line = (c, inLog) => {
		const d = day(c), on = S.picked.has(c.id), now = !inLog && V.at?.id === c.id;
		if (d !== last) rows.push(h("h3", { class: "calls-day" }, last = d));
		const text = h("span", { class: "row-text" }, h("strong", {}, c.emergency ? h("em", { class: "calls-sos" }, `${t("editor.calls.emergency")} `) : null, names.to(c)), h("small", {}, info(c)));
		const right = [c.locked ? h("span", { class: "calls-lock", role: "img", "aria-label": t("editor.calls.locked") }, icon(LOCK)) : null, h("span", { class: "calls-len" }, length(c))];
		if (inLog) return rows.push(h("div", { class: "row" }, h("div", { class: "row-main is-flat" }, text, ...right)));
		const b = V.picking ? h("span", { class: "row-tick" }, on ? icon("M5 12l5 5 9-10") : null) : h("span", { class: `calls-play${now ? " is-now" : ""}`, "data-id": c.id }, icon(now && !V.audio.paused ? PAUSE : PLAY));
		rows.push(h("div", { class: `row${on ? " is-on" : ""}` }, h("button", { type: "button", class: "row-main", "aria-label": V.picking ? names.to(c) : `${t("editor.calls.play")}: ${names.to(c)}, ${info(c)}`, "aria-pressed": V.picking ? String(on) : null,
			onclick: () => { if (!V.picking) return play(c); on ? S.picked.delete(c.id) : S.picked.add(c.id); redraw(); } }, b, text, ...right)));
	};
	const list = (source ?? []).filter(match);
	for (const c of V.log ? list.slice(0, 500) : list) line(c, V.log);

	const find = searchBox(V.find, () => {}, t("editor.phone.find_call"));
	find.addEventListener("change", () => { V.find = find.value; redraw(); });
	const switchTo = (log) => () => { V.log = log; V.picking = false; S.picked.clear(); redraw(); };
	const out = [h("div", { class: "app-chips" }, chip(t("editor.tab.calls"), !V.log, switchTo(false)), chip(t("editor.calls.log"), V.log, switchTo(true)))];
	if (!source) {
		out.push(h("div", { class: "calls-start" }, h("p", {}, t(V.log ? "editor.calls.log_help" : "editor.phone.calls_intro")),
		h("p", { class: "small muted" }, t("editor.phone.calls_how")),
		button(t(V.log ? "editor.calls.log_get" : "editor.calls.list_get"), () => (V.log ? getLog() : load()), { primary: true })));
	} else {
		out.push(find, h("p", { class: "small muted calls-sum" }, V.log ? list.length > 500 ? t("editor.calls.log_newest", { n: list.length }) : t("editor.phone.calls_n", { n: list.length })
			: [list.length < source.length ? t("editor.calls.count_of", { n: list.length, total: source.length }) : t("editor.calls.count", { n: list.length }), S.more ? t("editor.phone.more_on_radio") : "", t("editor.phone.locked_n", { n: source.filter((c) => c.locked).length })].filter(Boolean).join(" \u00b7 ")));
		if (list.length) out.push(...rows);
		else out.push(h("p", {}, t(source.length ? "editor.calls.no_match" : V.log ? "editor.calls.log_empty" : "editor.calls.empty")));
		if (!V.log && S.more) out.push(button(t("editor.calls.older"), () => load(S.calls.at(-1))));
		if (!V.log && S.info) out.push(h("details", { class: "calls-room" }, h("summary", {}, t("editor.phone.storage")), ...storage(h, S.info, api.t),
			h("p", { class: "small muted" }, t("editor.phone.dmr_slow"))));
	}
	const now = !V.log && !V.picking && V.at && (S.calls ?? []).find((c) => c.id === V.at.id);
	if (now) out.push(playerCard(h, button, now, { save, share, lock, remove }));
	else if (V.at && !(S.calls ?? []).some((c) => c.id === V.at.id)) stopPlaying();
	if (V.picking) out.push(h("div", { class: "rows-picks" }, button(t("editor.calls.save"), () => save(picks), { disabled: !picks.length }), button(t("editor.phone.share"), () => share(picks), { disabled: !picks.length }),
		button(t("editor.calls.delete"), () => remove(picks), { danger: true, disabled: !picks.length })));
	return h("div", { class: "phone-calls" }, ...out);
}

function playerCard(h, button, c, { save, share, lock, remove }) {
	const a = V.audio, at = h("span", { class: "small" }), go = h("button", { type: "button", class: "calls-play is-now", onclick: () => (a.paused ? a.play().catch(() => {}) : a.pause()) });
	const bar = h("input", { type: "range", min: 0, max: 1000, value: 0, "aria-label": t("editor.phone.place"), oninput: () => { if (a.duration) a.currentTime = bar.value / 1000 * a.duration; } });
	const card = h("section", { class: "calls-card", "aria-label": t("editor.phone.player") }, h("div", { class: "calls-card-top" }, go, h("strong", {}, V.at.title), at), bar,
		h("div", { class: "calls-card-acts" }, button(t("editor.calls.delete"), () => remove([c]), { danger: true }), button(t(c.locked ? "editor.calls.unlock" : "editor.calls.lock"), () => lock(c)), button(t("editor.calls.save"), () => save([c])), button(t("editor.phone.share"), () => share([c]), { primary: true })));
	const draw = () => {
		if (!card.isConnected && drawn) return off();
		const all = Number.isFinite(a.duration) ? a.duration : c.seconds;
		at.textContent = `${clock(a.currentTime)} / ${clock(Math.round(all))}`;
		if (document.activeElement !== bar || !a.paused) bar.value = String(Math.round(a.currentTime / (all || 1) * 1000));
		bar.style.setProperty("--done", `${bar.value / 10}%`);
		go.replaceChildren(icon(a.paused ? PLAY : PAUSE));
		go.setAttribute("aria-label", t(a.paused ? "editor.calls.play" : "editor.phone.pause"));
		for (const b of document.querySelectorAll(`.row .calls-play[data-id="${c.id}"]`)) b.replaceChildren(icon(a.paused ? PLAY : PAUSE));
	};
	const events = ["timeupdate", "play", "pause", "ended", "loadedmetadata"], off = () => events.forEach((e) => a.removeEventListener(e, draw));
	let drawn = false;
	V.onEnd?.();	// the last card's
	V.onEnd = off;
	events.forEach((e) => a.addEventListener(e, draw));
	draw();
	requestAnimationFrame(() => { drawn = true; });
	return card;
}
