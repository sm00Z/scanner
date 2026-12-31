// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The step after an update from sm00Z v1.2 or older: the radio's codeplug moved to its new, larger place on the data
// chip (the codeplug store; the firmware's docs/spec/codeplug-store.md), with one button. The codeplug is read, saved on
// the computer, written to the new place and read back; until every part of it is there the radio goes on using the
// old one, so a pulled cable or an empty battery loses nothing. moveCodeplug() is the work, offerMove() the buttons.

import { CodeplugImage } from "../codeplug/image.js?v=366cf1638f";
import { decode } from "../codeplug/model.js?v=0f65274942";
import { h, t, notice, button, progressBar, download } from "./dom.js?v=cf4334354d";
import { inApp, appBusy } from "./phoneapp.js?v=fe2058ac57";
import { errorNotice, reportLine } from "../report.js?v=192a66285b";
import * as diag from "../diag.js?v=6bc65dfa33";

const KINDS = ["channels", "zones", "contacts", "rxLists", "systems"];
export const countsOf = (img) => {
	const m = decode(img);
	return Object.fromEntries(KINDS.map((k) => [k, m[k]?.length ?? 0]));
};
export const countsText = (c) => t("flash.move.counts", c);
// Everything of a codeplug but the image it came from and the live VFOs, for a comparison
const content = (img) => {
	const { base, vfos, ...m } = decode(img);
	return JSON.stringify(m, (k, v) => (k === "vfo" ? undefined : v));
};

// tr: an identified CpsSerial. null when there is nothing to move (no store in this firmware, or it is in use already),
// else the codeplug in the old place and what it holds
export async function readOld(tr, progress = () => {}) {
	if (!tr.store || tr.store.active) return null;
	await tr.fl.abort();	// a transfer an earlier try left open: the radio is busy with it until it's called off
	const image = await tr.read({ iddb: false, progress: (d, n) => progress(t("flash.move.reading"), d, n) });
	return { image, counts: countsOf(image) };
}

// save(bytes): the copy on the computer, before anything is written
export async function moveCodeplug(tr, { save = () => {}, progress = () => {} } = {}) {
	const old = await readOld(tr, progress);
	if (!old) return null;
	if (!old.counts.channels) return { ...old, moved: false };
	save(old.image.bytes.slice());
	const want = CodeplugImage.from(old.image.bytes.slice());
	const res = await tr.write(want, old.image, { progress: (d, n) => progress(t("flash.move.writing"), d, n) });
	await tr.verify(want, res.plan, { progress: (d, n) => progress(t("flash.move.checking"), d, n) });
	await tr.finish();
	const back = await tr.read({ iddb: false, progress: (d, n) => progress(t("flash.move.reading_back"), d, n) });
	if (!tr.store.active || content(back) !== content(old.image)) throw new Error("the codeplug read back differs from the one moved");
	return { ...old, moved: true };
}

const day = () => {
	const d = new Date(), p = (n) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};

// The offer in the update's last step. tr: identified; forward: sets the step's buttons. Resolves when the step can go on
export async function offerMove(tr, { box, forward, left = () => false, save = download }) {
	if (!tr.store || tr.store.active) return;
	const said = h("div");
	box.append(h("h3", {}, t("flash.move.title")),
		h("p", {}, t("flash.move.text")),
		h("p", { class: "small muted" }, t(inApp ? "flash.move.copy_phone" : "flash.move.copy")), said);
	for (;;) {
		const go = await new Promise((done) => {
			forward([button(t("flash.move.not_now"), () => done(false), { quiet: true }), button(t("flash.move.go"), () => done(true), { primary: true })]);
		});
		forward(null);
		if (left()) return;
		if (!go) {
			said.replaceChildren(notice(t("flash.move.left"), "info"));
			return;
		}
		const prog = progressBar();
		said.replaceChildren(prog.el);
		let name = null;
		appBusy(t("app.busy.move"));
		try {
			const r = await moveCodeplug(tr, {
				save: (bytes) => {
					name = `dm32-codeplug-before-move-${day()}.bin`;
					save(name, bytes);
				},
				progress: (what, d, n) => prog.set(d, n, what) });
			diag.note("codeplug moved", r && { moved: r.moved, ...r.counts });
			if (!r || !r.moved) said.replaceChildren(notice(t("flash.move.nothing"), "info"));
			else said.replaceChildren(notice(t("flash.move.done", { counts: countsText(r.counts) }), "ok"),
				h("p", { class: "small muted" }, t("flash.move.saved", { name })));
			return;
		} catch (e) {
			diag.error("flash/codeplug move", e);
			if (left()) return;
			said.replaceChildren(errorNotice([t("flash.move.failed", { error: e.message }), name ? t("flash.move.saved", { name }) : "", t("flash.move.retry")].filter(Boolean).join(" ")), reportLine());
			await tr.identify(tr.knownRadios ?? []).catch(() => {});
		} finally {
			appBusy(null);
		}
	}
}
