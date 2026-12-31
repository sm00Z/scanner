// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// Copyright (c) 2026 lyra XE1POC (changes)
// The Codeplug Editor page: a codeplug from a file or a radio, edited in tables and forms, saved to a file or
// written back to the radio. Everything runs in the page; the codeplug never leaves it unless the user puts it in a
// bug report (report.js). The working codeplug is kept in this browser (IndexedDB) so a reload doesn't lose edits.

import { firstTab, firstBanner, lostChannels } from "./firstpart.js?v=712cf20446";	// sm00Z: a new listener's first channels
import { openRrImport } from "./rrpart.js?v=d75189c082";
import { w2RadioPart } from "./w2radio.js?v=10221e5e46";
import { personalityTab } from "./kpg.js?v=cbbbe18213";
import { scanTab, scanShowRow, showScanList } from "./scan.js?v=70bb9120e4";
import { talkgroupsTab, showTalkgroup } from "./talkgroups.js?v=8e2d3c0fdd";
import { listMax } from "../codeplug/longlists.js?v=08c3259911";	// scanner fork: how long an RX list may be
import { radioSettingsPart } from "./radiosetpart.js?v=d8071bf7e9";	// scanner fork: the radio's own settings
import { weatherPart } from "./weatherpart.js?v=a662e31deb";	// sm00Z
import { tenCodesPart } from "./tencodespart.js?v=b9d1a73f9c";	// sm00Z
import { learnedPart } from "./learnedpart.js?v=fb65236ae3";	// sm00Z
import { pagersPart } from "./pagerspart.js?v=8367797682";	// sm00Z
import { scanSetsPart } from "./scansetspart.js?v=5e34b7dff4";	// sm00Z
import { alertSoundsPart } from "./alertsoundpart.js?v=0175e2c0f2";	// sm00Z
import { prioritiesTab, followedTab, roomTab, vfoAutoRow, clockRow, sitesRows } from "./scannerpart.js?v=0edbeec564";	// scanner fork
import { mhz } from "../codeplug/fields.js?v=33f6aa5be1";
import { isTalkgroup } from "../codeplug/contactfolders.js?v=538c9c0172";
import { supportAfterSuccess } from "../support.js?v=10ba9525e4";
import { searchPart, rowsOf, point } from "./searchpart.js?v=b84ffbc92d";	// sm00Z
import { openWork } from "./workwindow.js?v=1591d98ec5";	// sm00Z
import { h, t, ROOT, HOME, button, notice, download, progressBar, num as fmtNum, date as fmtDate } from "../flasher/dom.js?v=cf4334354d";
import { CABLES } from "../flasher/adapter.js?v=d8f3b5cc29";
import { equal } from "../flasher/bytes.js?v=b13dcbcbc9";
import { SM00Z_FEATURES, SM00Z_RX_BANDS } from "./firmwarefeatures.js?v=0e1d570886";
import { afterPress } from "./press.js?v=a01ed26db0";
import { SerialStream, serialSupported, serialApi, N2UGS_USB, browserErrorKey, knownRadioPort } from "../flasher/link.js?v=20c2d8d6ad";
import { CodeplugImage, IDDB_HEADER, EDITOR_REGIONS } from "../codeplug/image.js?v=366cf1638f";
import { decode, encode, empty, remove, validate, newChannel, newContact, numberAll, assignNumbers } from "../codeplug/model.js?v=0f65274942";
import { LIMITS, decodeGeneral } from "../codeplug/records.js?v=006aa153a2";
import { BOOT_IMAGE_EDGE, packBootImage } from "../codeplug/bootimage.js?v=8bd06d98bd";
import { CpsSerial, TransportError, estimate, keepIdentity, IDENTITY, iddbRanges, idDbEnd } from "../codeplug/transport.js?v=74b53b7d6a";
import { FastError } from "../codeplug/fastlink.js?v=436ec02dd0";
import { areaForWrite, familyKey, KEYS, RECORD_KEYS, SIG_STEPS, SIG_HZ_MAX, SIG_HZ_UNIT, SIG_MS_MAX, recordValid, sameRecord } from "../codeplug/kv.js?v=c63016a2a8";
import { toSerial, CLICK_WAIT_MS } from "../flasher/netmode.js?v=54b8f23975";
import { convert as convertDb, readHeader as dbHeader } from "../codeplug/iddb.js?v=05d11c802c";
import { convertIddb, iddbEnd } from "../codeplug/sources/output.js?v=2887b99dd3";
import { FakeCpsRadio } from "../codeplug/fakecps.js?v=b33aa6e513";
import { Grid } from "./grid.js?v=691a12e7e9";
import { runs } from "../codeplug/radiofeatures.js?v=781ddbee54";	// sm00Z
import { missingParts, withoutMissing, missingChoice, MISSING_CHOICES } from "../codeplug/missing.js?v=4701d9c850";	// sm00Z
import { changedOnRadio, originOf, sameRadio } from "./origin.js?v=8daaa0f4f6";	// sm00Z
import { History } from "./undo.js?v=d7b99c8c6b";
import { unitHex, mdcIddbChanged } from "../codeplug/mdcunits.js?v=ea445fc777";
import { mdcHex, parseMdcId } from "../codeplug/mdctx.js?v=06f026cccc";
import { FIRE_MAX, QC2_GROUPS, newFireTone, playFire } from "../codeplug/firetones.js?v=b7bf0bf196";
import { ID_RANGE_MAX, newIdRange } from "../codeplug/idranges.js?v=a17e2a06ea";
import { bulkColumns, columns, channelForm, formDialog, kindShown, membersDialog, refLabel, parseAreaKey } from "./views.js?v=6aaeac0ab3";
import { systemsTab, systemsShown, modeSettingsPart, keyringPart } from "./modesview.js?v=f4c438d4d2";
import { drawBootPreview, BOOT_PREVIEW_WIDTH, BOOT_PREVIEW_HEIGHT } from "./bootpreview.js?v=0bf865b3c9";
import { syncModes, withoutSecrets } from "../codeplug/channelmodes.js?v=13b155988e";
import { openFile, saveBytes, secretFreeBytes, stockAesAreaForWrite, datedName, FileError, imageFrom, saveDraft, loadDraft, clearDraft } from "./files.js?v=726c845596";
import { extensions } from "./extensions.js?v=f1b127df20";
import "./parts.js?v=fd13e6434d";
import { aprsMapTab } from "./aprsmappart.js?v=6fa1033ca0";
import { recordTab } from "./recordpart.js?v=e3217b2a01";	// sm00Z
import { callsTab } from "./callspart.js?v=03384034c2";	// sm00Z
import { Calls, taken } from "../codeplug/calls.js?v=ae74ebdaa4";
import { satellitesTab } from "./satellitespart.js?v=0c29117395";	// sm00Z
import { sstvTab } from "./sstvpart.js?v=def130f647";	// sm00Z
import { Pics } from "../codeplug/sstvpics.js?v=0cc6ad2380";
import * as diag from "../diag.js?v=6bc65dfa33";
import { initReporting, reportedLine } from "../report.js?v=192a66285b";
import { updateFor } from "../flasher/version.js?v=978f1ddd1a";

// The rail's groups (sm00Z CPS); every tab in TABS sits in one
// sm00Z: Radio is a group of its own pages, as the radio's Settings menu groups them; what the Scanner tab held went
// where it belongs (Radio, Trunking, Check)
const RADIO_SUBS = ["rSound", "rDisplay", "rKeys", "rListen", "rAlerts", "rScan", "rPower", "rLocation", "rStart"];
const TAB_GROUPS = [
	["", ["first"]],
	["radio", RADIO_SUBS],
	["memory", ["channels", "zones", "w2scan", "w2pers"]],
	// scanner fork: no DTMF contacts (a listen-only radio sends none); what the radio holds of them is left as it is
	["talk", ["talkgroups", "contacts", "rxLists", "idRanges", "mdcUnits", "iddb", "fireTones"]],
	["trunking", ["systems", "followed", "priorities"]],
	["aprsGroup", ["aprs", "aprsMap"]],
	["calls", ["record", "calls", "satellites", "sstv"]],	// sm00Z: what the radio recorded and heard
	["check", ["problems", "room"]],
];
// 20 px line icons, drawn for this editor
const TAB_ICONS = {
	record: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
	calls: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6",
	satellites: "M9.5 9.5l5 5M8 14l-4 4M12 8l4 4-4 4-4-4zM5 7l3-3 4 4M17 19l3-3-4-4M4 14a6 6 0 0 0 6 6",
	sstv: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M15.5 9.5h.01",
	radio: "M8 7h8a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM14 7V2M9.5 11h5M9.5 14.5h1M13.5 14.5h1M9.5 17.5h1M13.5 17.5h1",
	rSound: "M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11",
	rDisplay: "M3 5h18v12H3zM8 21h8M12 17v4",
	rKeys: "M4 7h16v10H4zM7 10h.01M10 10h.01M13 10h.01M16 10h.01M7 13.5h10",
	rListen: "M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H4zM17 14h3v6h-3z",
	rAlerts: "M18 9a6 6 0 0 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 15 18 9M10 20a2.2 2.2 0 0 0 4 0",
	rScan: "M12 12l6.5-4.5M21 12a9 9 0 1 1-9-9M16.5 12A4.5 4.5 0 1 1 12 7.5",
	rPower: "M3 8h15v8H3zM18 10.5h2v3h-2M6 10.5v3M9 10.5v3",
	rLocation: "M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
	rStart: "M4 5h16v14H4zM8 15l3-3 2 2 3-4 2 5M8.5 9.5h.01",
	followed: "M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 20c.8-3.3 3.1-5 6-5s5.2 1.7 6 5M15 10l2 2 4-4",
	room: "M4 20V10M10 20V4M16 20v-7M22 20H2",
	channels: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
	zones: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5",
	w2scan: "M12 12l6.5-4.5M21 12a9 9 0 1 1-9-9M16.5 12A4.5 4.5 0 1 1 12 7.5",
	w2pers: "M4 5h16v14H4zM9 10.5a2 2 0 1 0 0-.01M6.5 16c.6-1.6 1.6-2.5 2.5-2.5s1.9.9 2.5 2.5M14 10h3.5M14 13.5h3.5",
	talkgroups: "M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 20c.8-3.3 3.1-5 6-5s5.2 1.7 6 5M16 11a2.5 2.5 0 1 0 0-5M18 15c1.8.6 3 2.2 3.5 4.5",
	contacts: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 17c.7-1.8 2-2.8 3.5-2.8s2.8 1 3.5 2.8M4 7h2M4 12h2M4 17h2",
	idRanges: "M4 6h16M4 18h16M7 6v12M17 6v12M10 12h4M10 10.5L8.5 12l1.5 1.5M14 10.5l1.5 1.5-1.5 1.5",
	rxLists: "M4 13h4l2 3h4l2-3h4M4 13l2.5-8h11L20 13v6H4zM9 9h6",
	dtmfContacts: "M6 4h.01M12 4h.01M18 4h.01M6 10h.01M12 10h.01M18 10h.01M6 16h.01M12 16h.01M18 16h.01M12 21h.01",
	mdcUnits: "M4 7h11v10H4zM15 10l5-3v10l-5-3M7 10h2M7 13h5",
	fireTones: "M12 3c1.5 3.2 5 5.4 5 10a5 5 0 0 1-10 0c0-2.2 1-3.8 2.2-5 .3 1.6 1 2.6 2 3 .1-3 .3-5.4.8-8zM10.5 17.5a1.5 1.5 0 0 0 3 0c0-1-.8-1.8-1.5-2.8-.7 1-1.5 1.8-1.5 2.8z",
	aprs: "M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
	aprsMap: "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14",
	systems: "M12 10v11M8.5 21h7M12 10a2 2 0 1 0 0-.01M7.8 5.8a6 6 0 0 0 0 8.4M16.2 5.8a6 6 0 0 1 0 8.4M5 3a10 10 0 0 0 0 14M19 3a10 10 0 0 1 0 14",
	iddb: "M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6",
	scanner: "M4 12a8 8 0 0 1 16 0M7.5 12a4.5 4.5 0 0 1 9 0M12 12v8M12 12h.01M9 20h6",
	priorities: "M5 4v16M5 5h10l-2 3.5 2 3.5H5M17 16l2 2 3-4",
	first: "M12 3v4M12 17v4M3 12h4M17 12h4M12 9v6M9 12h6",
	problems: "M12 3.5l9.5 16.5h-19zM12 10v4.5M12 17.5h.01",
};
function docIcon() {
	const NS = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(NS, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("class", "ed-doc-icon");
	svg.setAttribute("aria-hidden", "true");
	const path = document.createElementNS(NS, "path");
	path.setAttribute("d", "M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9.5 13h5M9.5 16.5h5");
	svg.append(path);
	return svg;
}
function tabIcon(k) {
	const NS = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(NS, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("class", "ed-tab-icon");
	svg.setAttribute("aria-hidden", "true");
	const path = document.createElementNS(NS, "path");
	path.setAttribute("d", TAB_ICONS[k] || TAB_ICONS.channels);
	svg.append(path);
	return svg;
}

// The map is built from the internet, which the app has no access to; callers' names (both kinds) the phone doesn't write to the radio
const NOT_IN_APP = ["aprsMap", "iddb", "mdcUnits"];
// sm00Z: the pages of parts a radio's owner can leave out of its firmware: gone with them, unless they hold something
const TAB_NEEDS = { w2scan: "SCAN", talkgroups: "DMR", contacts: "DMR", idRanges: "DMR", rxLists: "DMR", iddb: "DMR", mdcUnits: "MDC1200", fireTones: "FIRE_TONES",
	aprs: "APRS", aprsMap: "APRS_MAP", followed: "P25_TRUNK|DMR_TRUNK", priorities: "P25_TRUNK|DMR_TRUNK", record: "CALL_RECORD", calls: "CALL_RECORD", satellites: "SATELLITES", sstv: "SSTV" };
const TABS = ["first", ...RADIO_SUBS, "channels", "zones", "w2scan", "w2pers", "talkgroups", "contacts", "idRanges", "rxLists", "mdcUnits", "iddb", "fireTones", "aprs", "aprsMap", "systems", "followed", "priorities", "record", "calls", "satellites", "sstv", "problems", "room"];
const TABLE_MAX = { channels: LIMITS.channels, zones: LIMITS.zones, contacts: LIMITS.contacts, rxLists: LIMITS.rxLists, dtmfContacts: LIMITS.dtmfContacts, aprs: LIMITS.aprs, fireTones: FIRE_MAX, idRanges: ID_RANGE_MAX, mdcUnits: 65536 * 68 };	// MDC units: the ID database's, not contact slots

import { setBar, sheet, wide, RowList, channelChips, searchBox, phoneMembers, pickMany } from "./phoneui.js?v=960ac1ecc3";	// sm00Z: the Android app
import { phoneTalkgroups, leaveTalkgroups } from "./phonetg.js?v=229215b4de";
import { inApp, appInfo, appOrbits, mayWrite, appBusy, takeFile } from "../flasher/phoneapp.js?v=fe2058ac57";

const S = {
	model: null,
	history: new History(),
	fileName: "codeplug",
	dirty: false,
	tab: location.hash === "#startup-image" ? "rStart" : /^#(sim-)?first$/.test(location.hash) ? "first" : "channels",
	grid: null,
	radios: [],
	conn: null,		// {transport, radio, image: the radio's bytes as last read or written, cable}
	lastRadioImage: null,	// the last connection's image, for a bug report after it closed
	iddbChanged: false,
	sim: location.hash.startsWith("#sim"),		// #sim-foreign: a radio still holding stock data in its settings area
	filter: {},
};

const root = document.getElementById("editor");
const toolbar = h("div", { class: "ed-toolbar" });
const status = h("div", { class: "ed-status small muted", "aria-live": "polite" });
const tabs = h("nav", { class: "ed-tabs", role: "tablist", "aria-label": t("editor.tabs") });
const view = h("div", { class: "ed-view" });
const messages = h("div", { class: "ed-messages", "aria-live": "polite" });

// --- Model changes ---

function load(model, name, { fromRadio = false, stockAes = false, origin = null } = {}) {
	S.model = model;
	S.stockAes = stockAes;
	S.stockBase = stockAes ? model.base?.clone() ?? null : null;	// sm00Z: what an imported codeplug's own changes are told by, on any radio
	S.fromRadio = fromRadio;
	S.origin = origin;	// sm00Z: the radio it came from (origin.js)
	S.fileName = name;
	S.history.reset();
	S.dirty = false;
	S.iddbChanged = false;
	S.iddbSkipped = null;
	if (!fromRadio && S.conn) S.conn.dbKnown = false;
	refresh();
	draftSoon();
}

// Run fn as one undoable change
// back (sm00Z): fn may have changed something before it returned false: that is taken back
function change(label, fn, { back = false } = {}) {
	messages.querySelector(".app-undo")?.remove();	// (its Undo would take back this change instead)
	S.history.record(S.model, label);
	const r = fn();
	if (r === false) {
		if (back) S.history.rollback(S.model);
		else S.history.cancel();
		return false;
	}
	S.dirty = true;
	S.edits = (S.edits || 0) + 1;
	refresh();
	draftSoon();
	return true;
}

let draftTimer = null;
function draftSoon() {
	clearTimeout(draftTimer);
	draftTimer = setTimeout(draftNow, 800);
}
function draftNow() {
	clearTimeout(draftTimer);
	draftTimer = null;
	try {
		saveDraft({ bytes: secretFreeBytes(encode(S.model)), name: S.fileName, dirty: S.dirty, at: new Date().toISOString() });
	} catch {
		// an invalid model can't be encoded yet; the next change saves it
	}
}

// report: a failure worth a bug report gets the way to make one
// report: the record of the error shown (diag.error's return): under the message, that it was sent automatically, or
// how to report it
function say(text, kind = "info", { report = null, offerSupport = false } = {}) {
	if (kind === "bad") diag.note(`shown: ${text}`);
	const n = h("div", { class: `notice ${kind}` }, h("p", {}, text));
	const line = report ? reportedLine(report) : null;
	if (line) n.append(line);
	if (offerSupport) supportAfterSuccess(n);
	const close = button("×", () => n.remove(), { quiet: true });
	close.setAttribute("aria-label", t("editor.dismiss"));
	n.prepend(close);
	close.classList.add("ed-dismiss");
	messages.replaceChildren(n);
}

// --- Rendering ---

function problems() {
	return validate(S.model, { bands: S.conn?.radio?.bands_hz || SM00Z_RX_BANDS, features: features(), large: !S.conn?.radio || !!S.conn.transport?.store?.limits })
		.filter((x) => x.code !== "mode_not_in_radio");	// sm00Z: told together (missingBox), not once for each channel
}

// --- The search (sm00Z, searchpart.js) ---

// The pages whose settings and sections are searched by what they draw; the tables' records are searched themselves
const FORM_PAGES = [...RADIO_SUBS, "followed", "priorities", "record"];
let onPages = ["channels"];	// the pages the rail shows now
function searchSources() {
	const m = S.model, pages = onPages, title = (k) => t(`editor.tab.${k}`), groupOf = (k) => TAB_GROUPS.find(([, ks]) => ks.includes(k))?.[0];
	const zonesOf = new Map();
	for (const z of m.zones) for (const c of z.channels) zonesOf.has(c) ? zonesOf.get(c).push(z.name) : zonesOf.set(c, [z.name]);
	const page = (k, then = null) => () => { show(k); if (then) setTimeout(() => then(view), 0); };
	const row = (k, r) => page(k, () => {
		const g = S.grid?.table === k ? S.grid.g : null;
		if (!g) return;
		if (!g.view.includes(r)) {	// the page's own filter hides it
			S.filter[k] = "";
			view.querySelector(".ed-filter").value = "";
			g.setFilter("");
		}
		g.focusRow(r);
		point(document.activeElement?.closest("tr"));
	});
	const table = (k, note, more) => ({ kind: k, items: () => (pages.includes(k) ? m[k].map((r) => ({ name: r.name || String(r.id ?? r.number ?? ""), note: note(r), more: more?.(r), open: row(k, r) })) : []) });
	const tone = (x) => (x == null || x === "" ? "" : typeof x === "object" ? Object.values(x).join(" ") : String(x));
	return [
		{ kind: "pages", items: () => pages.map((k) => ({ name: title(k), note: groupOf(k) ? t(`editor.group.${groupOf(k)}`) : "", open: page(k) })) },
		{ kind: "settings", items: () => [
			...FORM_PAGES.filter((k) => pages.includes(k)).flatMap((k) => {
				const at = RADIO_SUBS.includes(k) ? radioSubTab(k) : (k === "followed" ? followedTab : k === "priorities" ? prioritiesTab : recordTab)(kpgCtx());
				return rowsOf(at, title(k)).map((x) => ({ ...x, open: page(k, (v) => {
					const el = x.find(v);
					point(el, el?.querySelector("input, select, textarea, button"));
				}) }));
			}),
			...["channels", "zones", "contacts", "rxLists"].filter((k) => pages.includes(k)).flatMap((k) => columns(k, m, t, { features: features() }).filter((c) => c.key !== "number" && c.key !== "name")
				.map((c) => ({ name: c.label, note: title(k), open: page(k, (v) => point([...v.querySelectorAll("thead th")].find((x) => x.textContent.trim().startsWith(c.label)))) }))),
		] },
		table("channels", (r) => [mhz(r.rxHz), r.system?.name, ...(zonesOf.get(r) ?? []).slice(0, 2)].filter(Boolean).join(" · "), (r) => `${r.number} ${tone(r.rxTone)} ${(zonesOf.get(r) ?? []).join(" ")} ${r.mode}`),
		table("zones", (r) => t("editor.search.channels_n", { n: r.channels.length })),
		{ kind: "talkgroups", items: () => m.contacts.filter(isTalkgroup).map((c) => ({ name: c.name, note: [c.id, c.folder?.name, c.trunk?.name].filter(Boolean).join(" · "), open: () => {
			showTalkgroup(c);
			page("talkgroups", (v) => point(v.querySelector(".w2-tree-row.w2-sel")))();
		} })) },
		{ kind: "contacts", items: () => m.contacts.filter((c) => !isTalkgroup(c)).map((c) => ({ name: c.name, note: String(c.id ?? ""), open: row("contacts", c) })) },
		{ kind: "systems", items: () => (pages.includes("systems") ? m.systems ?? [] : []).map((s) => ({ name: s.name, note: t("editor.search.system_n", { n: m.channels.filter((c) => c.system === s).length }),
			open: page("systems", (v) => point(v.querySelector(`[data-system="${s.number}"]`))) })) },
		{ kind: "scan", items: () => (m.scanLists ?? []).map((l, i) => ({ name: l.name, note: "", open: () => { showScanList(i); show("w2scan"); } })) },
		table("rxLists", () => ""), table("fireTones", (r) => r.dtmf || [r.a, r.b].filter(Boolean).join(" / ")),
		table("mdcUnits", (r) => String(r.id ?? "")), table("idRanges", (r) => ""),
	];
}

// The connected radio's firmware features (its probe), which say the channel modes it runs; null without a radio
function features() {
	return S.conn ? S.conn.probe?.features ?? "" : SM00Z_FEATURES;
}

// sm00Z: what the codeplug holds that the radio's firmware can't use (missing.js)
const missing = () => missingParts(S.model, features());
const missingWhat = (p) => t(`editor.missing.what_${p.id}`, { n: p.n, mode: kindShown(p.kind, t) });
// A page's part is shown where the firmware has it, and while the codeplug holds something for it
const partShown = (feature, ...keys) => !features() || runs(features(), feature) || keys.some((k) => S.model.general[k]);
// Under the Pages table: the pager tones the radio learned. It holds typed names, so it is drawn again only when they change
function learnedBox(tab) {
	if (tab !== "fireTones") return null;
	const el = h("div", {});
	let drawn = "";
	const redraw = () => {
		const l = S.model.learnedTones ?? [], now = JSON.stringify(l.map((x) => ({ ...x, channel: S.model.channels.includes(x.channel) ? x.channel.name : "" })));
		if (now === drawn) return;
		drawn = now;
		el.replaceChildren(...(l.length || partShown("TONE_LEARN") ? [learnedPart({ S, h, t, change, button, say })] : []));
	};
	redraw();
	return { el, redraw };
}
// ... and says so when the firmware doesn't
function markMissing(tab) {
	const here = missing().filter((p) => p.tab === tab);
	view.querySelector(".missing-note")?.remove();
	if (!here.length) return;
	view.prepend(h("div", { class: "notice warn missing-note" }, h("p", {}, t("editor.missing.here", { what: here.map(missingWhat).join(", ") })),
		h("p", {}, button(t("editor.missing.more"), () => show("problems"), { quiet: true }))));
}

function refresh() {
	afterPress(redrawAll);	// sm00Z: not between a press and its click, which would lose the click
}

function redrawAll() {
	const p = problems();
	const errors = p.filter((x) => x.level === "error").length;
	renderToolbar(errors);
	const counts = {
		channels: S.model.channels.length, zones: S.model.zones.length, contacts: S.model.contacts.length,
		rxLists: S.model.rxLists.length, dtmfContacts: S.model.dtmfContacts.length, aprs: S.model.aprs.length,
		fireTones: (S.model.fireTones ??= []).length,
		idRanges: (S.model.idRanges ??= []).length,
		mdcUnits: (S.model.mdcUnits ??= []).length,
		systems: S.model.systems?.length || 0, w2scan: S.model.scanLists?.length || 0, w2pers: S.model.w2systems?.length || 0,
		satellites: S.model.satellites?.length || 0, talkgroups: S.model.contacts.filter(isTalkgroup).length, iddb: S.model.iddb?.count || 0, problems: p.length + missing().length,
	};
	// the Systems tab only where a mode that has systems is offered, or the codeplug has systems
	// The rail (sm00Z CPS): the tabs in groups, each with its icon and count
	// Personalities only when the codeplug has some (a transmitting radio's); the trunking pages where there are systems
	const shown = TABS.filter((k) => ((k !== "systems" && k !== "followed" && k !== "priorities") || systemsShown(S.model, features())) &&
		(k !== "first" || S.tab === "first" || !counts.channels) && (k !== "w2pers" || counts.w2pers > 0) && (S.tab === k || counts[k] > 0 || !TAB_NEEDS[k] || !features() || runs(features(), TAB_NEEDS[k])) && !(k === "calls" && !mayWrite("recordings")) && !(inApp && NOT_IN_APP.includes(k)));
	onPages = shown;	// the search
	const items = [];
	for (const [group, keys] of TAB_GROUPS) {
		const here = keys.filter((k) => shown.includes(k));
		if (!here.length) continue;
		if (group) items.push(h("div", { class: "ed-rail-label", "aria-hidden": "true" }, t(`editor.group.${group}`)));
		for (const k of here) {
			const tab = h("button", { type: "button", role: "tab", "aria-selected": String(S.tab === k), "data-tab": k,
				class: k === "problems" && errors ? "has-errors" : "", onclick: () => show(k) },
				tabIcon(k), h("span", { class: "ed-tab-name" }, t(`editor.tab.${k}`)),
				k in counts ? h("span", { class: "ed-count" }, String(counts[k])) : null);
			items.push(tab);
		}
	}
	tabs.replaceChildren(...items);
	const conn = S.conn ? t("editor.status.connected", { radio: S.conn.radio.name }) : "";
	// The document line: the file, saved or not (a dot that is a word too), the radio when connected
	status.replaceChildren(
		h("span", { class: "ed-file" }, S.fileName || t("editor.tab.channels")),
		h("span", { class: `ed-state ${S.dirty ? "is-dirty" : "is-saved"}` }, S.dirty ? t("editor.status.unsaved") : t("editor.status.saved")),
		conn ? h("span", { class: "ed-conn" }, conn) : "");
	if (inApp) phoneBar();
	const back = S.tab === drawnTab ? listPlaces() : null;
	drawnTab = S.tab;
	renderView(p);
	back?.();
}

// sm00Z: the lists of a page that scroll by themselves stay where they were when the page is drawn again: a box checked far
// down a list doesn't bring its top back. Told apart by their classes, and their order among the same ones
let drawnTab = null;
function listPlaces() {
	const lists = () => {
		const n = {};
		return [...view.querySelectorAll(".ed-scanner-table, .ed-scanner-pick, .table-wrap")].map((el) => [`${el.className} ${n[el.className] = (n[el.className] ?? 0) + 1}`, el]);
	};
	const was = new Map(lists().filter(([, el]) => el.scrollTop || el.scrollLeft).map(([k, el]) => [k, [el.scrollLeft, el.scrollTop]]));
	return () => { if (was.size) for (const [k, el] of lists()) if (was.has(k)) [el.scrollLeft, el.scrollTop] = was.get(k); };
}

function show(tab) {
	if (inApp) phoneShow(tab);
	S.tab = TABS.includes(tab) ? tab : "problems";
	S.grid = null;
	refresh();
}

function renderToolbar(errors) {
	const save = h("details", { class: "ed-menu" }, h("summary", { class: "btn" }, t("editor.save")),
		h("div", { class: "ed-menu-list" },
			button(t("editor.save.bin"), () => saveFile()),
			...extensions.saveItems(api()).map(([label, fn]) => button(label, fn))));
	save.addEventListener("click", (e) => {
		if (e.target.closest(".ed-menu-list button")) save.open = false;
	});
	const input = h("input", { type: "file", accept: ".bin,.data,.zip,.yaml,.yml,.csv,.txt,.img", hidden: true, onchange: async () => {
		const f = input.files?.[0];
		input.value = "";
		if (f) await openPicked(f.name, new Uint8Array(await f.arrayBuffer()));
	} });
	toolbar.replaceChildren(
		h("div", { class: "ed-group" },
			button(t("editor.new"), newCodeplug),
			button(t("editor.open"), () => input.click()), input,
			save),
		h("div", { class: "ed-group" },
			button(t("editor.read"), readRadio),
			!mayWrite("codeplug") ? null : button(t("editor.write"), writeRadio, { primary: true })),
		h("div", { class: "ed-group" },
			button(t("editor.undo"), undo, { disabled: !S.history.canUndo, quiet: true }),
			button(t("editor.redo"), redo, { disabled: !S.history.canRedo, quiet: true })),
	);
}

function renderView(p) {
	drawView(p);
	if (S.tab !== "problems") markMissing(S.tab);	// sm00Z
}

function drawView(p) {
	const tab = S.tab;
	if (RADIO_SUBS.includes(tab)) return view.replaceChildren(radioSubTab(tab));
	// RadioWorks (W2WFP) screens: scan lists, KPG-style personalities, talkgroups with folders and RadioReference import
	if (tab === "first") return view.replaceChildren(firstTab({ api: api(), read: readRadio, write: mayWrite("codeplug") ? writeRadio : null, openFile: openPicked, fromRadio: S.fromRadio }));	// sm00Z
	if (tab === "w2scan") return view.replaceChildren(scanTab(kpgCtx()));
	if (tab === "w2pers") return view.replaceChildren(personalityTab(kpgCtx()));
	const importer = () => h("div", { class: "w2-btns" }, button(t("editor.w2c.import_tg"), () => openRrImport(api()), { quiet: true }));
	const talkgroups = () => [
		importer(),
		talkgroupsTab(kpgCtx(), "tg")];
	if (tab === "talkgroups") return view.replaceChildren(...(inApp ? [phoneTalkgroups({ ...kpgCtx(), removed }, { bar: phoneBar(), undoItems, tree: () => h("div", {}, ...talkgroups()) })] : talkgroups()));
	if (tab === "iddb") return view.replaceChildren(extensions.iddbTab(api()));
	if (tab === "aprsMap") return view.replaceChildren(aprsMapTab(api()));	// N2UGS
	if (tab === "systems") return view.replaceChildren(importer(), systemsTab(api(), features()));
	if (tab === "followed") return view.replaceChildren(followedTab(kpgCtx()));	// sm00Z
	if (tab === "record") return view.replaceChildren(recordTab(kpgCtx()));	// sm00Z
	if (tab === "calls") return view.replaceChildren(callsTab(api()));	// sm00Z
	if (tab === "satellites") return view.replaceChildren(satellitesTab({ S, ...api(), getOrbits: appOrbits }));	// sm00Z
	if (tab === "sstv") return view.replaceChildren(sstvTab(api()));	// sm00Z
	if (tab === "room") return view.replaceChildren(roomTab(kpgCtx()));	// sm00Z
	if (tab === "priorities") return view.replaceChildren(prioritiesTab(kpgCtx()));	// scanner fork
	if (tab === "problems") return view.replaceChildren(missingBox(), ...(p.length || !missing().length ? [problemsTab(p)] : []));
	if (inApp) return phoneTable(tab);
	const banner = tab === "channels" && !S.model.channels.length;
	// a table: keep the grid (focus, sort, selection) when only its rows changed
	if (S.grid && S.grid.table === tab && !view.querySelector(".first-banner") === !banner) {
		S.grid.g.setRows(S.model[tab]);
		S.grid.update();
		return;
	}
	const g = new Grid({
		columns: columns(tab, S.model, t, { features: features() }), rows: S.model[tab], t, empty: t(`editor.empty.${tab}`),
		onChange: (row, col, value) => {
			let err = null;
			change(t("editor.undo.edit"), () => {
				err = col.set(row, value);
				return err ? false : undefined;
			});
			return err;
		},
		onSelect: () => S.grid?.update(),
		onOpen: tab === "channels" || tab === "zones" || tab === "rxLists" ? (r) => openRecord(tab, r) : null,
		onNote: (text, bad = false) => {	// why a cell can't be changed, or what was wrong with a value
			hint.textContent = text;
			hint.classList.toggle("ed-err", bad);
			clearTimeout(hintTimer);
			hintTimer = setTimeout(() => { hint.textContent = t("editor.grid.hint"); hint.classList.remove("ed-err"); }, 7000);
		},
		rowMenu: (r) => {
			const rows = g.selected.has(r) ? g.selection() : [r], n = rows.length, full = S.model[tab].length >= TABLE_MAX[tab];
			return [
				g.onOpen ? [t("editor.grid.edit_row"), () => openRecord(tab, r)] : null,
				[n > 1 ? `${t("editor.duplicate")} (${n})` : t("editor.duplicate"), () => duplicate(tab, g, rows), full],
				[n > 1 ? `${t("editor.delete")} (${n})` : t("editor.delete"), () => del(tab, g, rows)],
			].filter(Boolean);
		},
	});
	const hint = h("p", { class: "small muted grid-hint", "aria-live": "polite" }, t("editor.grid.hint"));
	let hintTimer = null;
	g.redraw = () => refresh();	// (what waits for a click to end draws the whole page)
	g.filter = S.filter[tab] || "";
	g.render();
	const filter = h("input", { type: "search", class: "ed-filter", placeholder: t("editor.filter"), "aria-label": t("editor.filter"), value: g.filter,
		oninput: (e) => {
			S.filter[tab] = e.target.value;
			g.setFilter(e.target.value);
		} });
	const actions = h("div", { class: "ed-actions" });
	const learned = learnedBox(tab);
	const update = () => { actions.replaceChildren(...tableActions(tab, g)); learned?.redraw(); };
	S.grid = { table: tab, g, update };
	update();
	view.replaceChildren(...(banner ? [firstBanner(api())] : []), h("div", { class: "ed-bar" }, actions, filter), hint, g.el, ...(learned ? [learned.el] : []));
}

function tableActions(tab, g) {
	const sel = g.selection();
	const full = S.model[tab].length >= TABLE_MAX[tab];
	const numbered = tab !== "zones";
	const out = [
		// first, so it sits above the row checkboxes it acts on; not on a table with nothing it can set (zones, RX lists)
		bulkColumns(tab, S.model, t, { features: features() }).length ? button(sel.length ? t("editor.bulk_edit_n", { n: sel.length }) : t("editor.bulk_edit"), () => bulkSet(tab, g), { disabled: sel.length < 2 }) : null,
		button(t("editor.add"), () => addRecord(tab, g), { disabled: full }),
		button(t("editor.duplicate"), () => duplicate(tab, g), { disabled: full || !g.targets().length }),
		button(t("editor.delete"), () => del(tab, g), { disabled: !g.targets().length, danger: true }),
		button(t("editor.move_up"), () => move(tab, g, -1), { disabled: !g.targets().length, quiet: true }),
		button(t("editor.move_down"), () => move(tab, g, 1), { disabled: !g.targets().length, quiet: true }),
	].filter(Boolean);
	if (tab === "mdcUnits") return out;	// no renumbering: a unit is known by its ID
	if (tab === "fireTones") {
		const one = g.targets().length === 1 ? g.targets()[0] : null;
		out.push(button(t("editor.fire.play"), () => playFire(one), { disabled: !one || !(one.a > 0 || one.dtmf), quiet: true }),
			button(t("editor.fire.chart"), () => toneChart(g), { disabled: !one || !!one.dtmf, quiet: true }));
		return out;
	}
	if (numbered) out.push(button(t("editor.renumber"), () => renumber(tab), { quiet: true }));
	out.push(...extensions.tableActions(tab, api()));
	return out;
}

// --- Fire tones (N2UGS) ---

// "DEPT 1", "DEPT 2", ...: a name of at most 10 characters not in use
function fireName(list) {
	const names = new Set(list.map((d) => d.name));
	let i = list.length + 1;
	while (names.has(`DEPT ${i}`)) i++;
	return `DEPT ${i}`;
}

// The Motorola Quick Call II chart: a tone sets the selected department's tone A or B
function toneChart(g) {
	const d = g.targets()[0];
	if (!d) return;
	let which = "a";
	const pickA = h("button", { type: "button", class: "btn fire-which is-on", onclick: () => setWhich("a") }, t("editor.fire.set_a"));
	const pickB = h("button", { type: "button", class: "btn fire-which", onclick: () => setWhich("b") }, t("editor.fire.set_b"));
	const now = h("p", { class: "fire-now" });
	const said = () => now.replaceChildren(h("strong", {}, d.name), ` ${d.a ? d.a.toFixed(1) : "–"} Hz` +
		(d.b ? ` → ${d.b.toFixed(1)} Hz` : ` (${t("editor.fire.long")})`));
	const setWhich = (w) => {
		which = w;
		pickA.classList.toggle("is-on", w === "a");
		pickB.classList.toggle("is-on", w === "b");
	};
	const rows = QC2_GROUPS.map(([grp, tones]) => h("div", { class: "fire-group" },
		h("span", { class: "fire-group-name" }, t("editor.fire.group", { n: grp })),
		...tones.map((hz) => h("button", { type: "button", class: "fire-tone", title: `${hz.toFixed(1)} Hz`, onclick: () => {
			change(t("editor.undo.edit"), () => { d[which] = hz; if (which === "b" && !d.bS) d.bS = 3; });
			said();
			if (which === "a") setWhich("b");
		} }, hz.toFixed(1)))));
	said();
	const dlg = h("dialog", { class: "confirm editor-dialog fire-chart" },
		h("h2", {}, t("editor.fire.chart_title")),
		h("p", { class: "small muted" }, t("editor.fire.chart_help")),
		h("div", { class: "fire-which-row" }, pickA, pickB),
		now,
		h("div", { class: "fire-groups" }, ...rows),
		h("div", { class: "confirm-actions" },
			button(t("editor.fire.play"), () => playFire(d), { quiet: true }),
			button(t("editor.close"), () => dlg.close(), { primary: true })));
	dlg.addEventListener("close", () => dlg.remove());
	document.body.append(dlg);
	dlg.showModal();
}

// --- Table actions ---

function blank(tab) {
	const n = (base) => {
		const names = new Set(S.model[tab].map((x) => x.name));
		let i = S.model[tab].length + 1;
		while (names.has(`${base} ${i}`)) i++;
		return `${base} ${i}`;
	};
	switch (tab) {
	case "channels": return newChannel({ name: n(t("editor.new.channel")), rxOnly: true });
	case "contacts": return newContact({ name: n(t("editor.new.contact")), id: 9 });
	case "zones": return { name: n(t("editor.new.zone")), channels: [] };
	case "rxLists": return { number: null, name: n(t("editor.new.rx_list")), contacts: [] };
	case "dtmfContacts": return { number: null, name: n(t("editor.new.dtmf")), code: "0" };
	case "mdcUnits": {
		// the next unit ID free in the shared list
		const used = new Set(S.model.mdcUnits.filter((u) => u.zone == null).map((u) => u.unit));
		let unit = 1;
		while (used.has(unit) && unit < 0xFFFE) unit++;
		return { number: null, zone: null, unit, name: `UNIT ${unitHex(unit)}` };
	}
	case "fireTones": return newFireTone(fireName(S.model.fireTones));
	case "idRanges": return newIdRange(S.model.idRanges);
	case "aprs": return { number: null, name: "APRS", ssid: 7, lat: 0, lon: 0, path1: "WIDE1-1", path2: "", symTable: "/", symCode: ">", comment: "", txHz: 0, baud300: false, useFixed: false, qsy: false, silent: false, ambiguity: 0 };
	}
}

function addRecord(tab, g) {
	const r = blank(tab);
	change(t("editor.undo.add"), () => {
		S.model[tab].push(r);
		if (tab !== "zones" && tab !== "mdcUnits") assignNumbers(S.model[tab], TABLE_MAX[tab]);
	});
	g.focusRow(r);
	if (inApp) openRecord(tab, r, true);
	else if (tab === "zones" || tab === "rxLists") openRecord(tab, r);
}

function duplicate(tab, g, src = g.targets()) {
	const room = TABLE_MAX[tab] - S.model[tab].length;
	change(t("editor.undo.duplicate"), () => {
		for (const r of src.slice(0, room)) {
			const c = { ...r, number: null, name: (r.name + " +").slice(0, tab === "aprs" ? LIMITS.aprsName : LIMITS.name) };
			for (const k of Object.keys(c)) if (Array.isArray(c[k])) c[k] = c[k].slice();
			S.model[tab].push(c);
		}
		if (tab !== "zones" && tab !== "mdcUnits") assignNumbers(S.model[tab], TABLE_MAX[tab]);
	});
}

function del(tab, g, items = g.targets()) {
	if (!items.length) return;
	const go = () => change(t("editor.undo.delete"), () => remove(S.model, tab, items));
	if (items.length === 1) return go();
	confirmDialog(t("editor.delete_confirm", { n: items.length }), t("editor.delete"), go);
}

function move(tab, g, d) {
	const items = g.targets();
	change(t("editor.undo.move"), () => {
		if (tab === "zones") {
			const list = S.model.zones;
			const idx = items.map((x) => list.indexOf(x)).sort((a, b) => (d < 0 ? a - b : b - a));
			for (const i of idx) {
				const j = i + d;
				if (j < 0 || j >= list.length || items.includes(list[j])) continue;
				[list[i], list[j]] = [list[j], list[i]];
			}
			return;
		}
		// numbered records swap numbers with their neighbor in number order
		const list = [...S.model[tab]].sort((a, b) => a.number - b.number);
		const idx = items.map((x) => list.indexOf(x)).sort((a, b) => (d < 0 ? a - b : b - a));
		for (const i of idx) {
			const j = i + d;
			if (j < 0 || j >= list.length || items.includes(list[j])) continue;
			[list[i].number, list[j].number] = [list[j].number, list[i].number];
			[list[i], list[j]] = [list[j], list[i]];
		}
		S.model[tab].sort((a, b) => a.number - b.number);
	});
	g.sort = null;
	g.render();
}

function renumber(tab) {
	change(t("editor.undo.renumber"), () => {
		const list = [...S.model[tab]].sort((a, b) => a.number - b.number);
		list.forEach((r, i) => (r.number = i + 1));
		S.model[tab] = list;
	});
}

function bulkSet(tab, g) {
	const rows = g.selection();
	const cols = bulkColumns(tab, S.model, t, { features: features(), rows });
	if (!cols.length) return;
	const pickCol = h("select", { id: "bulk-field" }, ...cols.map((c, i) => h("option", { value: String(i) }, c.label)));
	const slot = h("div", { class: "form-row" });
	const errs = h("p", { class: "notice bad", hidden: true });
	let input;
	const fill = () => {
		const c = cols[pickCol.selectedIndex];
		if (c.type === "select") {
			const opts = c.options(rows[0]);
			input = h("select", {}, ...opts.map(([, label], i) => h("option", { value: String(i) }, label)));
			input._opts = opts;
		} else if (c.type === "bool") {
			input = h("select", {}, h("option", { value: "1" }, t("editor.yes")), h("option", { value: "0" }, t("editor.no")));
		} else input = h("input", { type: "text" });
		input.id = "bulk-value";
		slot.replaceChildren(h("label", { for: "bulk-value" }, t("editor.value")), input);
	};
	pickCol.addEventListener("change", fill);
	fill();
	const fields = h("div", { class: "form-grid form-list" },
		h("div", { class: "form-row" }, h("label", { for: "bulk-field" }, t("editor.field")), pickCol), slot);
	dialog(t("editor.bulk_edit_n", { n: rows.length }), [fields, errs], t("editor.apply"), (close) => {
		const c = cols[pickCol.selectedIndex];
		const v = c.type === "select" ? input._opts[input.selectedIndex][0] : c.type === "bool" ? input.value === "1" : input.value;
		let err = null;
		change(t("editor.undo.edit"), () => {
			for (const r of rows) {
				err = c.set(r, v);
				if (err) return false;	// (all or none: the rows before this one go back)
			}
		}, { back: true });
		if (err) {
			errs.hidden = false;
			errs.textContent = err;
			return;
		}
		close();
	});
}

function openRecord(tab, r, fresh = false) {
	if (inApp) return phoneRecord(tab, r, fresh);
	if (tab === "channels") {
		// a channel of a kind keeps its stand-in record (channelmodes.js syncModes), whatever the form's hidden fields hold
		formDialog(t("editor.channel_title", { name: r.name }), channelForm(S.model, t, { features: features(), record: r }), r, t, (work) => change(t("editor.undo.edit"), () => {
			Object.assign(r, work);
			syncModes(S.model);
		}));
	} else if (tab === "zones") {
		membersDialog(t("editor.zone_title", { name: r.name }), r.channels, [...S.model.channels].sort((a, b) => a.number - b.number), LIMITS.zoneChannels, t,
			(c) => `${c.number} · ${c.name}`, (list) => change(t("editor.undo.edit"), () => (r.channels = list)));
	} else if (tab === "rxLists") {
		membersDialog(t("editor.rx_list_title", { name: r.name }), r.contacts, S.model.contacts.filter((c) => c.type === "group"), listMax(S.model, r), t,
			(c) => `${c.name} (${c.id})`, (list) => change(t("editor.undo.edit"), () => (r.contacts = list)));
	}
}

// --- Radio tab: the radio-wide settings, in sections ---

function bootImageField(g) {
	const current = S.model;
	const err = h("span", { class: "small ed-err", "aria-live": "polite" });
	// N2UGS: four shades only. The 16-color image's area (EEPROM image 0xB000) holds the fire tones
	const setImage = (bootImage) => change(t("editor.undo.edit"), () => {
		S.model.general = { ...S.model.general, bootImage };
	});
	const input = h("input", { id: "g-boot-image", type: "file", accept: "image/png,image/jpeg,image/webp" });
	input.addEventListener("change", async () => {
		const file = input.files[0];
		if (!file) return;
		try {
			const image = await createImageBitmap(file);
			try {
				const fit = (edge) => {
					const canvas = h("canvas", { width: edge, height: edge });
					const ctx = canvas.getContext("2d");
					const scale = edge / Math.max(image.width, image.height);
					const w = Math.max(1, Math.round(image.width * scale));
					const hgt = Math.max(1, Math.round(image.height * scale));
					ctx.drawImage(image, Math.floor((edge - w) / 2), Math.floor((edge - hgt) / 2), w, hgt);
					return ctx.getImageData(0, 0, edge, edge).data;
				};
				if (S.model === current && input.files[0] === file)
					setImage(packBootImage(fit(BOOT_IMAGE_EDGE)));
			} finally {
				image.close();
			}
		} catch {
			err.textContent = t("editor.general.boot_image_error");
			input.value = "";
		}
	});
	return h("div", { class: "form-row" }, h("label", { for: "g-boot-image" }, t("editor.general.boot_image")),
		input, g.bootImage ? button(t("editor.general.boot_image_reset"), () => setImage(null), { quiet: true }) : null,
		h("span", { class: "small muted" }, t("editor.general.boot_image_help")), err);
}

// N2UGS: the radio's MDC-1200 unit ID (settings area key 0x7E04), four hex digits; empty: none (the menu's FM roger
// MDC ID, if any, stands in)
function mdcIdField(g) {
	const input = h("input", { type: "text", value: mdcHex(g.mdcId), maxlength: 6, id: "g-mdcId", spellcheck: "false",
		placeholder: "1A2B", inputmode: "text", autocomplete: "off" });
	const err = h("span", { class: "small ed-err" });
	input.addEventListener("change", () => {
		const id = parseMdcId(input.value);
		if (id === null) {
			err.textContent = t("editor.err.mdc_unit");
			return;
		}
		err.textContent = "";
		change(t("editor.undo.edit"), () => (S.model.general = { ...S.model.general, mdcId: id || null }));
	});
	return h("div", { class: "form-row" }, h("label", { for: "g-mdcId" }, t("editor.general.mdc_id")), input,
		h("span", { class: "small muted" }, t("editor.general.mdc_id_help")), err);
}

function radioTab() {
	const g = S.model.general;
	const field = (key, label, max, help, parse) => {
		const input = h("input", { type: "text", value: g[key] ?? "", maxlength: max, id: "g-" + key, spellcheck: "false" });
		const err = h("span", { class: "small ed-err" });
		input.addEventListener("change", () => {
			const res = parse(input.value);
			if (res.error) {
				err.textContent = res.error;
				return;
			}
			err.textContent = "";
			change(t("editor.undo.edit"), () => (S.model.general = { ...S.model.general, [key]: res.value }));
		});
		return h("div", { class: "form-row" }, h("label", { for: "g-" + key }, label), input, help ? h("span", { class: "small muted" }, help) : null, err);
	};
	const text = (max) => (v) => (v.length > max ? { error: t("editor.err.too_long", { max }) } : { value: v });
	const num = (lo, hi) => (v) => {
		const n = Number(v.trim() || 0);
		return Number.isInteger(n) && n >= lo && n <= hi ? { value: n } : { error: t("editor.err.range", { min: lo, max: hi }) };
	};
	// a number kept as a key of the settings area (kv.js KEYS): the row gives its range, empty is an absent key
	const areaKey = (name) => (v) => parseAreaKey(KEYS.find((row) => row.name === name), v, t);
	// a bool kept as a key of the settings area: Not set (an absent key, the radio keeps its own), On or Off
	const onOff = (key, label) => {
		const sel = h("select", { id: "g-" + key },
			h("option", { value: "" }, t("editor.general.not_set")),
			h("option", { value: "1" }, t("editor.general.on")),
			h("option", { value: "0" }, t("editor.general.off")));
		sel.value = g[key] == null ? "" : g[key] ? "1" : "0";
		sel.addEventListener("change", () => change(t("editor.undo.edit"),
			() => (S.model.general = { ...S.model.general, [key]: sel.value === "" ? null : sel.value === "1" })));
		return h("div", { class: "form-row" }, h("label", { for: "g-" + key }, label), sel,
			h("span", { class: "small muted" }, t("editor.general.tone_help")));
	};
	// one section: a heading and its fields in a grid
	const section = (title, ...children) => h("div", {},
		h("h3", {}, title), h("div", { class: "form-grid" }, ...children));
	// the boot screen as the radio shows it, drawn from the model on every render: refresh() rebuilds the tab
	// after each change, so an edited boot line shows in the preview at once
	const preview = h("canvas", { width: BOOT_PREVIEW_WIDTH, height: BOOT_PREVIEW_HEIGHT,
		style: "display: block; width: 100%; max-width: 220px; height: auto;",
		role: "img", "aria-label": t("editor.general.boot_preview") }, t("editor.general.boot_preview"));
	const pctx = preview.getContext("2d");
	if (pctx) {
		drawBootPreview(pctx, { line1: g.bootLine1 ?? "", line2: g.bootLine2 ?? "",
			model: S.conn?.radio?.name ?? "DM-32UV", version: S.conn?.probe?.git ?? "",
			photoLabel: t("editor.general.boot_preview_photo"), bootImage: g.bootImage, splash: g.splash });
	}
	const modeRows = modeSettingsPart(api(), features());
	const keyRows = keyringPart(api(), features());
	// Scanner fork: a receive-only radio (its firmware says so, or the user does) shows no transmit settings
	const feats = features();
	let rxPref = null;
	try { rxPref = localStorage.getItem("rfoundry-editor-rx-only"); } catch { /* storage blocked */ }
	// sm00Z: this editor is for the receive-only radio: its transmit settings are never shown
	const rxOnly = true || (feats != null ? /(^|[,\s])RX_ONLY([,\s]|$)/.test(feats) : rxPref === "1");
	const rxBox = h("input", { type: "checkbox", id: "g-rx-only", checked: rxOnly, disabled: feats != null,
		onchange: (e) => { try { localStorage.setItem("rfoundry-editor-rx-only", e.target.checked ? "1" : "0"); } catch { /* storage blocked */ } refresh(); } });
	const search = h("input", { type: "search", class: "ed-filter", placeholder: "Find a setting", "aria-label": "Find a setting" });
	const parts = [
		h("div", { class: "ed-radio-top" }, search,
			h("label", { class: "small", for: "g-rx-only" }, rxBox, feats != null ? (rxOnly ? " Receive-only firmware: transmit settings hidden" : " This radio transmits") : " Receive-only radio (hide transmit settings)")),
		radioSettingsPart({ g, S, h, t, change, rxOnly, feats }),
		h("div", { class: "ed-radio-form" },
			section(t("editor.general.section_identity"),
				field("dmrId", t("editor.general.dmr_id"), 8, t("editor.general.dmr_id_help"), num(0, 0xFFFFFF)),
				field("radioName", t("editor.general.radio_name"), LIMITS.radioName, t("editor.general.radio_name_help"), text(LIMITS.radioName)),
				mdcIdField(g)),
			section(t("editor.general.section_boot"),
				field("bootLine1", t("editor.general.boot1"), LIMITS.bootText, null, text(LIMITS.bootText)),
				field("bootLine2", t("editor.general.boot2"), LIMITS.bootText, null, text(LIMITS.bootText)),
				bootImageField(g),
				h("div", { class: "form-note" },
					h("p", { class: "small muted" }, t("editor.general.boot_preview")),
					preview,
					g.bootImage ? null : h("p", { class: "small muted" }, t("editor.general.boot_preview_note")))),
			section(t("editor.general.section_times"),
				field("groupHang", t("editor.general.group_hang"), 3, t("editor.general.hang_help"), num(0, 255)),
				field("privateHang", t("editor.general.private_hang"), 3, t("editor.general.hang_help"), num(0, 255))),
			section(t("editor.general.section_audio"),
				onOff("callEndTone", t("editor.general.call_end_tone")),
				onOff("totWarnTone", t("editor.general.tot_warn_tone")),
				onOff("batteryTone", t("editor.general.battery_tone")),
				onOff("txDenyTone", t("editor.general.tx_deny_tone"))),
			signalingTones(g),
			section(t("editor.general.section_network"),
				field("arsServer", t("editor.general.ars_server"), 8, t("editor.general.ars_server_help"), areaKey("arsServer")),
				field("ipGateway", t("editor.general.ip_gateway"), 8, t("editor.general.ip_gateway_help"), areaKey("ipGateway"))),
			...(modeRows.length ? [section(t("editor.general.section_modes"), ...modeRows)] : []),
			...(keyRows.length ? [h("div", {}, ...keyRows)] : [])),
		// RadioWorks (W2WFP): PTT delay, keys, home screen, display styles, night mode, NXDN alias, audio
		h("div", { class: "ed-radio-form w2-radio" },
			section(t("editor.w2.section"),
				field("pttDelay", t("editor.w2.ptt_delay"), 4, t("editor.w2.ptt_delay_help"), areaKey("pttDelay"))),
			...w2RadioPart({ g, S, t, h, change, field, has: (f) => runs(feats, f) })),
	];
	if (S.conn) {
		const p = S.conn.probe;
		parts.push(h("h3", {}, t("editor.connected_radio")), h("dl", { class: "specs" },
			h("dt", {}, t("editor.radio_model")), h("dd", {}, S.conn.radio.name),
			h("dt", {}, t("editor.firmware")), h("dd", {}, p?.git || "?")));
	}
	const root = h("div", { class: "ed-radio-tab" }, ...parts);
	// transmit-only rows out of a receive-only radio's tab
	if (rxOnly) {
		const tx = /\b(PTT|Mic|Microphone|Talk confirm|NXDN alias|TX denied|TOT warning|ARS|IP gateway|MDC|Start tone|End tone|Transmit)\b/i;
		for (const row of root.querySelectorAll(".ed-radio-form:not(.rs-part) .form-row")) {
			const label = row.querySelector("label")?.textContent ?? "";
			if (tx.test(label)) row.hidden = true;
		}
	}
	// Find a setting: rows whose label (or help) holds the words; sections with none left hidden
	search.addEventListener("input", () => {
		const q = search.value.trim().toLowerCase();
		for (const row of root.querySelectorAll(".form-row")) {
			if (row.dataset.txHidden) continue;
			const text = (row.dataset.search ?? "") + " " + row.textContent.toLowerCase();
			row.style.display = !q || q.split(/\s+/).every((w) => text.includes(w)) ? "" : "none";
		}
		for (const sec of root.querySelectorAll(".form-grid")) {
			const any = [...sec.querySelectorAll(".form-row")].some((r) => !r.hidden && r.style.display !== "none");
			const box = sec.closest("details") ?? sec.parentElement;
			if (box) box.style.display = any || !q ? "" : "none";
			if (q && any && box?.tagName === "DETAILS") box.open = true;
		}
	});
	return root;
}

// sm00Z: one of the Radio pages. The settings are made as one form (radioTab) and each row goes to the page it belongs
// on; transmit settings, which a receive-only radio has no use for, go nowhere. A row this map doesn't know stays on
// Start screen & name, so nothing is ever lost from view
const RS_PAGE = { Sound: "rSound", Display: "rDisplay", Listening: "rListen", Alerts: "rAlerts", Scanning: "rScan", Power: "rPower", Location: "rLocation", Keys: "rKeys" };
const ROW_PAGE = {
	"g-callEndTone": "rSound", "g-batteryTone": "rSound", "g-eqRx": "rSound",
	"g-homeLayout": "rDisplay", "g-tgShow": "rDisplay", "g-nightColor": "rDisplay", "g-nightLevel": "rDisplay",
	"g-displayStyle": "rDisplay", "g-displayMode": "rDisplay", "g-styleExtras": "rDisplay",
	"g-updownHome": "rKeys", "g-autoLock": "rKeys",
	"g-rxSens": "rListen",
	"g-radioName": "rStart", "g-bootLine1": "rStart", "g-bootLine2": "rStart", "g-boot-image": "rStart", "g-splash": "rStart",
};
// transmit side: talk permit, reply window, TX time-out, the radio's own IDs, signaling and PTT tones, mic, data
const ROW_TX = /^(rs-(2|8|46|47)|g-(dmrId|mdcId|groupHang|privateHang|totWarnTone|txDenyTone|arsServer|ipGateway|pttDelay|sigBeginPtt|sigEndPtt|pttLocked|nxdnAlias|talkConfirm|micSens|micGain|eqTx|utcOffset|sig(Begin|End|Idle)-.*)|ms-.*)$/;
function radioSubTab(sub) {
	const full = radioTab();
	const rows = [];
	const pageOf = (row) => {
		const id = row.querySelector("[id]")?.id || row.querySelector("label[for]")?.getAttribute("for") || "";
		if (ROW_TX.test(id)) return null;
		if (ROW_PAGE[id]) return ROW_PAGE[id];
		const group = row.closest("details.rs-group")?.dataset.group;
		if (id.startsWith("rs-") && RS_PAGE[group]) return RS_PAGE[group];
		return row.closest(".sig-card, .ed-sig") ? null : "rStart";
	};
	for (const row of full.querySelectorAll(".form-row")) {
		if (row.parentElement?.closest(".form-row")) continue;	// a row inside another (a tone card's)
		if (row.closest("details:not(.rs-group)")) continue;	// signaling tone cards: transmit
		if (pageOf(row) === sub) rows.push(row);
	}
	const ctx = kpgCtx();
	const extra = [];
	if (sub === "rListen") extra.unshift(partShown("VFO_AUTO") ? vfoAutoRow(ctx) : null, ...sitesRows(ctx).filter((_, i) => partShown(["P25_ZONE_FOLLOW", "P25_SITES"][i])));
	if (sub === "rScan" && partShown("SCAN")) extra.push(scanShowRow(ctx));
	if (sub === "rLocation") extra.push(clockRow(ctx));
	const page = [h("h2", {}, t(`editor.tab.${sub}`)), h("p", { class: "small muted" }, t(`editor.rset.intro.${sub}`))];
	if (sub === "rKeys") {
		const keys = [...full.querySelectorAll("table.w2-keys")][0];
		if (keys && inApp) {	// a card for each key (phone.css)
			const heads = [...keys.querySelectorAll("thead th")].map((x) => x.textContent);
			keys.classList.add("keys-table");
			for (const tr of keys.querySelectorAll("tbody tr")) [...tr.children].forEach((x, i) => x.setAttribute("data-label", heads[i] ?? ""));
		}
		if (keys) page.push(keys.previousElementSibling?.tagName === "P" ? keys.previousElementSibling : null, keys);
	}
	page.push(h("div", { class: "ed-radio-form" }, h("div", { class: "form-grid" }, ...extra, ...rows)));
	if (sub === "rAlerts" && partShown("ALERTS", "alertSounds")) page.push(alertSoundsPart({ g: S.model.general, S, h, t, change }));	// sm00Z
	if (sub === "rAlerts" && partShown("WEATHER", "weatherPlaces")) page.push(weatherPart({ g: S.model.general, S, h, t, change }));	// sm00Z
	if (sub === "rListen" && partShown("TEN_CODES", "tenCodes", "localCodes")) page.push(tenCodesPart({ g: S.model.general, S, h, t, change, button, download }));	// sm00Z
	if (sub === "rAlerts" && partShown("PAGERS_OWN", "pagers")) page.push(pagersPart({ g: S.model.general, S, h, t, change }));	// sm00Z
	if (sub === "rScan" && partShown("SCAN_ZONES", "scanSets")) page.push(scanSetsPart({ S, h, t, change }));	// sm00Z
	if (sub === "rStart") {
		const note = full.querySelector(".form-note");
		if (note) page.push(note);
	}
	if (sub === "rStart" && (features() ?? "CODEPLUG_LOCK").split(/[,\s]+/).includes("CODEPLUG_LOCK")) page.push(h("section", { id: "g-lock" },	// sm00Z
		h("h3", {}, t("editor.lock.section")), h("p", { class: "small muted" }, t("editor.lock.help")), h("p", { class: "small muted" }, t("editor.lock.limits"))));
	if (!rows.length && !extra.length && sub !== "rKeys") page.push(h("p", { class: "muted" }, t("editor.rset.nothing")));
	if (S.conn && sub === "rStart") {
		const p = S.conn.probe;
		page.push(h("h3", {}, t("editor.connected_radio")), h("dl", { class: "specs" },
			h("dt", {}, t("editor.radio_model")), h("dd", {}, S.conn.radio.name),
			h("dt", {}, t("editor.firmware")), h("dd", {}, p?.git || "?")));
	}
	return h("div", { class: "ed-radio-tab" }, ...page);
}

// --- Signaling tone roll and preview ---

// The chain as a pitch against time: a bar a step, as wide as it lasts on a fixed axis of SIG_MS_MAX and as high as its
// frequency (0 to SIG_HZ_MAX). A pause is a tick on the baseline. Steps after the first of 0 ms are not drawn; what is
// past the limit is marked. Numbers only, so it is safe to set as markup
function signalingTones(general) {
	const cards = RECORD_KEYS.map((row) => {
		const current = general[row.name];
		const tone = structuredClone(current ?? { dmr: 0, fm: 0,
			hz: Array(SIG_STEPS).fill(0), ms: Array(SIG_STEPS).fill(0) });
		const put = (value) => change(t("editor.undo.edit"), () => {
			S.model.general = { ...S.model.general, [row.name]: value };
		});
		const title = t(`editor.sig.${row.name.slice(3).toLowerCase()}`);
		const summary = h("span", { class: "small muted sig-summary" });
		const graphic = h("div", { class: "sig-track", "aria-hidden": "true" });
		const help = h("p", { class: "small", "aria-live": "polite" });
		const apply = button(t("editor.sig.apply"), () => put(tone));
		const preview = button(t("editor.sig.play"), () => playSignalingTone(tone, row), { quiet: true });
		const reset = button(t("editor.sig.reset"), () => put(null), { quiet: true });
		reset.disabled = current == null;
		const outputs = ["dmr", "fm"].map((key) => {
			const id = `g-${row.name}-${key}`;
			const air = key === "dmr" ? row.air : row.fmAir;
			const field = h("select", { id }, ...Array.from({ length: air ? 5 : 3 }, (_, value) =>
				h("option", { value: String(value) }, t(`editor.sig.out.${value}`))));
			field.value = String(tone[key]);
			field.addEventListener("change", () => { tone[key] = Number(field.value); update(); });
			return h("div", { class: "form-row" }, h("label", { for: id }, t(`editor.sig.${key}`)), field);
		});
		const steps = Array.from({ length: SIG_STEPS }, (_, i) => {
			const input = (key, max, increment) => {
				const field = h("input", { type: "number", min: 0, max, step: increment, required: true,
					value: tone[key][i], inputmode: "numeric",
					"aria-label": `${t("editor.sig.step", { n: i + 1 })} · ${t(`editor.sig.${key}`)}` });
				field.addEventListener("input", () => {
					tone[key][i] = field.valueAsNumber;
					field.setAttribute("aria-invalid", String(!field.validity.valid));
					update();
				});
				return h("td", {}, field);
			};
			return h("tr", {}, h("th", { scope: "row" }, String(i + 1)),
				input("hz", SIG_HZ_MAX, SIG_HZ_UNIT), input("ms", SIG_MS_MAX, 10));
		});
		function update() {
			const end = tone.ms.indexOf(0);
			const active = end < 0 ? SIG_STEPS : end;
			const total = tone.ms.slice(0, active).reduce((sum, n) => sum + n, 0);
			const valid = recordValid(row, tone) && total <= SIG_MS_MAX;
			apply.disabled = !valid || sameRecord(current, tone) ||
				(current == null && tone.dmr === 0 && tone.fm === 0 && !tone.hz.some(Boolean) && !tone.ms.some(Boolean));
			preview.disabled = !valid;
			steps.forEach((tr, i) => tr.classList.toggle("sig-dim", i > active));
			help.classList.toggle("ed-err", !valid);
			help.textContent = !valid ? t("editor.problem.sig_range") :
				total === 0 ? t("editor.sig.empty") : t("editor.sig.total", { ms: total, max: SIG_MS_MAX });
			graphic.replaceChildren(...tone.ms.slice(0, active).map((ms, i) =>
				h("span", { class: tone.hz[i] === 0 ? "sig-pause" : "", style:
					`width:${ms / SIG_MS_MAX * 100}%;height:${Math.max(8, tone.hz[i] / SIG_HZ_MAX * 100)}%` })));
		}
		summary.textContent = t(current == null ? "editor.general.not_set" : "editor.sig.saved");
		update();
		return h("details", { class: "sig-card", open: current != null },
			h("summary", {}, h("strong", {}, title), summary),
			h("div", { class: "sig-body" }, h("div", { class: "sig-controls" }, ...outputs, graphic, help,
				h("div", { class: "sig-actions" }, preview, reset, apply)),
				h("table", { class: "sig-steps" },
					h("thead", {}, h("tr", {}, ...["step_col", "hz", "ms"].map((key) =>
						h("th", { scope: "col" }, t(`editor.sig.${key}`))))),
					h("tbody", {}, ...steps))));
	});
	return h("section", { class: "sig-section" }, h("h3", {}, t("editor.sig.title")),
		h("p", { class: "small muted" }, t("editor.sig.help")),
		S.conn && !features().split(",").includes("SIG_TONES") ?
			h("p", { class: "small muted" }, t("editor.sig.firmware")) : null,
		...cards);
}

let signalingAudio;
async function playSignalingTone(tone, row) {
	const Audio = window.AudioContext || window.webkitAudioContext;
	if (!Audio) return say(t("editor.sig.no_audio"), "bad");
	try {
		signalingAudio ??= new Audio();
		const ctx = signalingAudio;
		await ctx.resume();
		let at = ctx.currentTime + 0.025;
		const fallback = row.name === "sigBegin" ? [[1600, 50], [0, 40], [1600, 50]] :
			[[1200, 50], [0, 30], [900, 70]];
		const sequence = tone.ms[0] === 0 ? fallback : tone.ms.map((ms, i) => [tone.hz[i], ms]);
		for (const [hz, ms] of sequence) {
			if (ms === 0) break;
			const end = at + ms / 1000;
			if (hz !== 0) {
				const oscillator = ctx.createOscillator();
				const gain = ctx.createGain();
				oscillator.frequency.value = hz;
				gain.gain.setValueAtTime(0, at);
				gain.gain.linearRampToValueAtTime(0.18, at + 0.002);
				gain.gain.setValueAtTime(0.18, end - 0.002);
				gain.gain.linearRampToValueAtTime(0, end);
				oscillator.connect(gain).connect(ctx.destination);
				oscillator.start(at);
				oscillator.stop(end);
			}
			at = end;
		}
	} catch {
		say(t("editor.sig.no_audio"), "bad");
	}
}

// --- Problems tab ---

// sm00Z: what the radio's firmware can't use, and what a write does with it: the setting the write window points to
function missingBox() {
	const parts = missing(), now = missingChoice();
	const sel = h("select", { id: "missing-choice", onchange: () => { missingChoice(sel.value); refresh(); } },
		...MISSING_CHOICES.map((c) => h("option", { value: c }, t(`editor.missing.set_${c}`))));
	sel.value = now;
	return h("section", { id: "missing" }, h("h3", {}, t("editor.missing.title")),
		parts.length ? h("div", { class: "notice warn" }, h("p", {}, t(S.conn ? "editor.missing.radio" : "editor.missing.release")),
			h("ul", {}, ...parts.map((p) => h("li", {}, missingWhat(p), " ", button(t("editor.problems.show"), () => show(p.tab), { quiet: true })))),
			h("p", { class: "small" }, t("editor.missing.kept"))) : h("p", { class: "muted" }, t(S.conn ? "editor.missing.none" : "editor.missing.none_release")),
		h("p", { class: "missing-set" }, h("label", { for: "missing-choice" }, t("editor.missing.setting")), " ", sel), h("p", { class: "small muted" }, t("editor.missing.setting_help")));
}

function problemsTab(p) {
	if (!p.length) return notice(t("editor.problems.none"), "ok");
	const rows = p.map((x) => {
		const what = x.item ? (x.item.number ? `${t(`editor.tab.${x.table}`)} ${x.item.number} · ${x.item.name}` : `${t(`editor.tab.${x.table}`)} · ${x.item.name}`) : t(`editor.tab.${x.table === "general" ? "radio" : x.table}`);
		const go = x.item ? button(t("editor.problems.show"), () => {
			show(x.table);
			S.grid?.g.focusRow(x.item);
		}, { quiet: true }) : button(t("editor.problems.show"), () => show(x.table === "general" ? "rStart" : x.table), { quiet: true });
		const actions = [go];
		if (x.table === "channels" && x.code === "duplicate") {
			const label = t("editor.problems.unique");
			actions.push(button(label, () => change(label, () => {
				const names = new Set(S.model.channels.map((c) => c.name));
				let candidate, n = 2;
				do {
					const suffix = " " + n++;
					candidate = x.item.name.slice(0, LIMITS.name - suffix.length) + suffix;
				} while (names.has(candidate));
				x.item.name = candidate;
			}), { quiet: true }));
		}
		return h("tr", {}, h("td", {}, h("span", { class: `badge ${x.level === "error" ? "badge-bad" : "badge-testing"}` }, t(`editor.level.${x.level}`))),
			h("td", {}, what), h("td", {}, t(`editor.problem.${x.code}`, { ...x.params, field: x.field ? t(`editor.field.${x.field}`) : "" })), h("td", {}, ...actions));
	});
	return h("div", { class: "table-wrap" }, h("table", { class: "data" }, h("tbody", {}, ...rows)));
}

// --- Files ---

function chooseStockAes(plan) {
	return new Promise((done) => {
		let result = null;
		const inputs = plan.rows.map(({ slot, name, channels }) => {
			const id = `stock-aes-${slot}`;
			const entry = h("input", { id, type: "text", inputmode: "numeric", maxlength: "3", autocomplete: "off",
				"aria-label": t("editor.stock_aes.id", { slot }) });
			const row = h("div", { class: "form-row" }, h("label", { for: id }, t("editor.stock_aes.row", { slot, name, channels })), entry);
			return { slot, entry, row };
		});
		const error = h("p", { class: "ed-err", "aria-live": "polite" });
		dialog(t("editor.stock_aes.title"), [h("p", {}, t("editor.stock_aes.help")), ...inputs.map((x) => x.row), error],
			t("editor.stock_aes.apply"), (close) => {
				const chosen = plan.apply(new Map(inputs.map(({ slot, entry }) => [slot, entry.value])));
				if (chosen.error || !chosen.keys) {
					error.textContent = t(`editor.stock_aes.${chosen.error || "none"}`);
					return;
				}
				result = chosen;
				close();
			}, () => done(result), { cancel: t("editor.stock_aes.skip") });
	});
}

// Something is about to take the place of the codeplug being edited (what: open, read, new). Without unsaved changes it
// just goes on; with them: save first, discard them, or cancel. True to go on
async function mayReplace(what, name = "") {
	document.querySelector("td.editing :is(input, select)")?.blur();	// a cell still being typed in is a change too
	if (!S.dirty) return true;
	const pick = await new Promise((resolve) => {
		let r = "cancel";
		const d = dialog(t("editor.unsaved.title"), [h("p", {}, t(`editor.unsaved.${what}`, { name }))], t("editor.unsaved.save"),
			(close) => { r = "save"; close(); }, () => resolve(r));
		d.querySelector(".confirm-actions").insertBefore(button(t("editor.unsaved.discard"), () => { r = "discard"; d.close(); }, { danger: true }),
			d.querySelector(".confirm-actions").lastChild);
	});
	if (pick !== "save") return pick === "discard";
	const saved = await saveFile();
	if (saved === false) return false;	// (said by saveFile)
	if (saved === true) return true;
	// a browser doesn't tell a page whether a download was kept
	return new Promise((resolve) => {
		let ok = false;
		dialog(t("editor.unsaved.check_title"), [h("p", {}, t("editor.unsaved.check"))], t("editor.unsaved.continue"), (close) => { ok = true; close(); }, () => resolve(ok));
	});
}

async function openPicked(name, bytes) {
	try {
		const f = await openFile(name, bytes);
		if ((f.kind === "image" || f.kind === "converted") && !(await mayReplace("open", name))) return;
		if (f.kind === "image") {
			load(decode(f.image), name.replace(/\.[^.]+$/, ""));
			say(t("editor.opened", { name }), "ok");
		} else if (f.kind === "converted") {
			// another firmware's codeplug (a stock radio's backup, say): converted, never shown as raw bytes
			const migrated = f.stockAes ? await chooseStockAes(f.stockAes) : null;
			if (migrated) {
				const locked = f.notes.find((x) => x.code === "stock_aes_rx_only");
				if (locked) locked.n -= migrated.channels;
				f.notes = f.notes.filter((x) => x.n > 0);
			}
			load(migrated ? f.model : decode(f.image), name.replace(/\.[^.]+$/, ""), { stockAes: migrated !== null });
			const c = f.counts;
			diag.note("codeplug converted", { from: f.from, ...c, notes: f.notes });
			const summary = t("editor.converted", { name, format: t(`editor.format.${f.from}`), channels: c.channels, zones: c.zones,
				contacts: c.contacts, rxLists: c.rxLists });
			say(migrated ? `${summary} ${t("editor.stock_aes.imported", { n: migrated.keys })}` : summary, f.notes.length ? "warn" : "ok");
			if (f.notes.length) {
				dialog(t("editor.converted_left_out"), [h("ul", {}, ...f.notes.map((x) => h("li", {}, t(`editor.qdmr.note.${x.code}`, { n: x.n }))))],
					null, null, () => {}, { cancel: t("editor.close") });
			}
		} else if (f.kind === "foreign") {
			diag.note("codeplug not readable", { format: f.format, size: bytes.length });
			say(f.format === "tyt-uv380-rdt" ? t("editor.err.foreign_rdt") : t("editor.err.foreign", { format: t(`editor.format.${f.format}`) }), "bad");
		} else {
			const handled = await extensions.openText(f, name, api());
			if (!handled) say(t("editor.err.unknown_file", { name }), "bad");
		}
	} catch (e) {
		const rec = diag.error("open file", e, { name, size: bytes?.length });
		say(e instanceof FileError ? t(`editor.err.${e.code}`, { name }) : t("editor.err.open_failed", { error: e.message }), "bad", { report: rec });
	}
}

// Into a file, and whether it is there: true, false (not saved: errors in the codeplug, or the person canceled), or
// null where that can't be known (a browser's download)
async function saveFile() {
	const errors = problems().filter((p) => p.level === "error");
	if (errors.length) {
		say(t("editor.err.fix_first", { n: errors.length }), "bad");
		return false;
	}
	const img = encode(S.model), model = S.model, step = S.edits;
	withoutSecrets(img.bytes);
	const name = `${datedName(S.fileName)}.bin`;
	let saved = null;
	if (window.sm00zProgram === "cps") {
		// the program says how the save ended (electron/main.js)
		saved = await new Promise((resolve) => {
			const heard = (e) => {
				if (e.source !== window || !e.data?.sm00zDownload) return;
				window.removeEventListener("message", heard);
				resolve(e.data.sm00zDownload === "completed");
			};
			window.addEventListener("message", heard);
			download(name, saveBytes(img));
		});
	} else if (inApp) saved = await download(name, saveBytes(img)).then(() => true, () => false);
	else download(name, saveBytes(img));
	if (saved === false) {
		if (!inApp) say(t("editor.unsaved.not_saved"), "warn");
		return false;
	}
	say(t("support.saved"), "ok", { offerSupport: true });
	if (S.model === model && S.edits === step) S.dirty = false;	// (nothing changed while the save window was open)
	refresh();
	draftSoon();
	return saved;
}

function newCodeplug() {
	const go = () => {
		load(empty(), "codeplug");
		clearDraft();
	};
	mayReplace("new").then((ok) => ok && go());
}

// --- Radio ---

async function connect() {
	// a connection whose port went away (a radio unplugged, or restarted after a write) is made again: kept, every
	// later read or write went to nothing and failed with no answer
	if (S.conn?.transport.lost) {
		diag.note("radio connection lost: connecting again");
		await dropConnection();
	}
	if (S.conn) {
		work?.breakWith(() => S.conn?.transport.close());
		work?.step(t("editor.work.ask"));
		return S.conn;
	}
	work?.step(t("editor.work.look"));
	let stream, cable = false;
	if (S.sim) {
		// #sim-compact: firmware that reads a format C ID database; &release=vYY.M: a radio that runs that release;
		// &git_time=N: a build of a commit from that time (Unix seconds)
		const hash = location.hash;
		S.fake = S.fake || new FakeCpsRadio({ board: "DM-32UV", image: CodeplugImage.blank().bytes, foreign: hash === "#sim-foreign",
			// #sim-map (N2UGS): firmware with the APRS Map, and the flash up to the image's end where it lives
			...(hash.startsWith("#sim-map") || hash.startsWith("#sim-calls") ? { base: 0x700000, end: 0xF00000 } : {}),
			// #sim-modes: firmware that runs every channel mode the editor knows (modes.js)
			features: hash.match(/&features=([A-Z0-9_,]+)/)?.[1] ?? (hash.startsWith("#sim-calls") ? "FM,DMR,P25,P25_TRUNK,SIG_TONES,APRS_MAP,CALL_RECORD,ALERTS,SATELLITES,SSTV" : hash.startsWith("#sim-compact") ? "FM,DMR,SPLASH_COLOR,IDDB_COMPACT,SIG_TONES" : hash.startsWith("#sim-map") ? "FM,DMR,SIG_TONES,APRS_MAP" : hash.startsWith("#sim-modes") ? "FM,DMR,SPLASH_COLOR,DMR_TRUNK,P25,P25_TRUNK,NXDN,SIG_TONES" : "FM,DMR,SPLASH_COLOR,SIG_TONES"), release: hash.match(/[#&]release=([\w.]+)/)?.[1],
			gitTime: Number(hash.match(/[#&]git_time=(\d+)/)?.[1]) || 0 });
		stream = S.fake.stream();
	} else {
		if (!serialSupported()) throw new TransportError("no_serial");
		// one chooser for both links: the radio's own USB port, or a programming cable, told apart by the port's USB ID.
		// A port granted before where sm00Z Firmware answers needs no chooser. A radio in USB network mode is asked for
		// its serial port first, where WebUSB reaches it (netmode.js); it goes back when it restarts. The wait is short:
		// the chooser below must still open in this click
		await toSerial({ http: false, ms: CLICK_WAIT_MS });
		const known = await knownRadioPort([N2UGS_USB, ...CABLES]);
		let port = known?.port;
		still();
		if (!port) {
			work?.step(t("editor.work.choose"), { person: true });
			try {
				port = await serialApi().requestPort({ filters: [N2UGS_USB, ...CABLES] });
			} catch (e) {
				if (e?.name !== "NotFoundError") throw e;
				if (inApp) {
					say(t("editor.phone.no_cable"), "warn");
					return null;
				}
				say(t("editor.connect.none"), "warn");
				return null;
			}
		}
		const info = port.getInfo?.() || {};
		cable = !(info.usbVendorId === N2UGS_USB.usbVendorId && info.usbProductId === N2UGS_USB.usbProductId);
		diag.note(known ? "port known" : "port chosen", { cable, ...info });
		work?.step(t("editor.work.open"));
		stream = known?.stream || await SerialStream.open(port);
	}
	const tr = new CpsSerial(stream, { cable });
	work?.breakWith(() => tr.close());
	work?.step(t("editor.work.ask"));
	try {
		still();
		const { radio, probe } = await tr.identify(S.radios);
		diag.note("radio found", { radio: radio.id, board: probe.board, git: probe.git, features: probe.features });
		// dbKnown: the radio's ID database is the model's (read or written since the model was loaded)
		S.conn = { transport: tr, radio: sizedRadio(tr), probe, image: null, uid: null, cable, dbKnown: false };
		return S.conn;
	} catch (e) {
		await tr.close();
		throw e;
	}
}

// The radio as radios.json has it, its codeplug's room cut to what this one says it has (transport.js end), so the ID
// database is sized for it
function sizedRadio(tr) {
	const r = tr.radio, cp = r.codeplug;
	return tr.end < cp.end - cp.base ? { ...r, codeplug: { ...cp, end: cp.base + tr.end } } : r;
}

function radioError(e) {
	if (e instanceof TransportError) {
		const p = { ...e.params };
		if (typeof p.addr === "number") p.addr = `0x${p.addr.toString(16).toUpperCase()}`;
		return t(`editor.radio_err.${e.code}`, p);
	}
	if (e instanceof FastError && e.status === "no answer") return t("editor.radio_err.no_answer");
	if (e?.name === "NotFoundError" && !/disconnect/i.test(e.message || "")) return null;	// the user closed the port chooser
	// the browser's own serial errors (a port another program holds, a radio unplugged): what to do, then its words
	const key = browserErrorKey(e);
	if (key) return `${t(key)} (${e.message})`;
	return t("editor.radio_err.other", { error: e?.message || String(e) });
}

// A failure with a radio: into the log and the console with what was being done, then shown with the way to report it
async function fail(stage, e) {
	if (work?.stopped) {	// whatever broke, it was the Cancel button
		diag.note("canceled", { stage });
		await dropConnection();
		const wrote = stage === "write codeplug" || stage === "verify codeplug" || stage === "finish write";
		return say(t(wrote ? "editor.radio_err.stopped" : "editor.work.canceled"), wrote ? "bad" : "info");
	}
	const rec = diag.error(stage, e);
	await dropConnection();
	const msg = radioError(e);
	if (msg) say(msg, "bad", { report: rec });
}

// A radio fresh from its original firmware may still hold that firmware's data where sm00Z Firmware keeps its settings: it then
// refuses every write (settings-store.md 5). Offer to prepare it; true when the radio can take the write
async function ensureStorage(c) {
	if (c.storage?.region === "ours") return true;
	c.storage = await c.transport.storage();
	diag.note("storage region", c.storage);
	if (c.storage?.region !== "foreign") return true;
	const go = await new Promise((resolve) => {
		let ok = false;
		dialog(t("editor.storage.title"), [h("p", {}, t("editor.storage.text", { radio: c.radio.name })), h("p", {}, t("editor.storage.text2"))],
			t("editor.storage.prepare"), (close) => { ok = true; close(); }, () => resolve(ok));
	});
	if (!go) return false;
	const done = await withProgress(t("editor.storage.preparing", { radio: c.radio.name }), async (bar) => {
		bar.set(0, 1);
		return c.transport.claimStorage();
	});
	diag.note("storage claim", { done });
	if (!done) throw new TransportError("storage_claim_failed");
	c.storage = { region: "ours" };
	say(t("editor.storage.done", { radio: c.radio.name }), "ok");
	c.prepared = true;	// said again with the write's outcome, which replaces this message
	return true;
}

// Canceled between two steps
function still() {
	if (work?.stopped) throw new TransportError("stopped");
}

async function withProgress(title, fn) {
	if (work) {
		still();
		const w = work;
		try {
			return await fn(w.progress(title), w.signal);
		} finally {
			w.step(t("editor.work.finish"));
		}
	}
	const bar = progressBar();
	const ctrl = new AbortController();
	const d = dialog(title, [bar.el], null, null, () => ctrl.abort(), { cancel: t("editor.stop") });
	try {
		return await fn(bar, ctrl.signal);
	} finally {
		d.close();
	}
}

// One radio operation at a time. Connecting shows no dialog while it probes (up to 2 s), so a second click on Read
// started a second connection to the same port: it failed with "The port is already open", and its failure dropped
// the first connection too
let radioBusy = false;
let work = null;	// sm00Z: the action's window (workwindow.js), there from the click
async function exclusive(fn, title = t("editor.work.title")) {
	if (radioBusy) return diag.note("radio busy: click ignored");
	radioBusy = true;
	work = openWork(title);
	appBusy(t("app.busy.codeplug"));	// the Android app stays awake
	try {
		return await fn();
	} finally {
		radioBusy = false;
		work.close();
		work = null;
		appBusy(null);
	}
}

// The radio on the line now. A write sends only the bytes that differ from c.image, so c.image must be this radio's:
// a programming cable stays open while one radio is swapped for the next, and the bytes the last one had are not the
// new one's. A different chip UID, or none (firmware that doesn't say), drops c.image and the write reads first
async function onLine(c) {
	const uid = await c.transport.who(S.radios);
	c.radio = sizedRadio(c.transport);
	if (c.image && (!uid || uid !== c.uid)) {
		diag.note("radio changed: read before write", { was: c.uid, now: uid });
		c.image = null;
		c.dbKnown = false;
	}
	c.uid = uid;
}

// The offer to convert a format N database to C, after a read: at most once in 12 hours for each radio model,
// whatever the answer (a converted database isn't offered again anyway)
const CONVERT_QUIET = 12 * 3600 * 1000;

function convertDue(radio) {
	const key = `rfoundry-editor-iddb-convert:${radio}`;
	try {
		if (Date.now() - Number(localStorage.getItem(key) || 0) < CONVERT_QUIET) return false;
		localStorage.setItem(key, String(Date.now()));
	} catch { /* without storage the offer comes after every read */ }
	return true;
}

// A read of the ID database expected to take this long or longer (seconds) is offered, not made
const IDDB_ASK = 20;

function askIddb(c, db, bytes, seconds) {
	return new Promise((done) => {
		let yes = false;
		dialog(t("editor.iddb_read.title"), [h("p", {}, t("editor.iddb_read.text", { radio: c.radio.name, n: db.count,
			size: kb(bytes), time: duration(seconds) })), h("p", {}, t("editor.iddb_read.skip_help"))],
		t("editor.iddb_read.read"), (close) => {
			yes = true;
			close();
		}, () => done(yes), { cancel: t("editor.iddb_read.skip") });
	});
}

const kb = (n) => n >= 1e6 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`;

function duration(s) {
	return s < 90 ? t("editor.about_seconds", { n: Math.ceil(s / 5) * 5 }) : t("editor.about_minutes", { n: Math.round(s / 60) });
}

// The ID database a read skipped, read now into the codeplug (the DMR ID Database tab's button)
// The radio on the line holds the codeplug last read from it (img): its regions read again and compared
async function sameCodeplug(c, img) {
	const now = await withProgress(t("editor.reading", { radio: c.radio.name }), (bar, signal) =>
		c.transport.read({ iddb: false, signal, cache: img, progress: (n, total) => bar.set(n, total) }));
	const at = (x, a, b) => x.bytes.subarray(a, Math.min(b, x.bytes.length));
	return EDITOR_REGIONS.every(([a, b]) => equal(at(now, a, b), at(img, a, b)));
}

// sm00Z: the codeplug password, asked for when the radio wants one for this: 1 to read, 2 to write. Our writes compare with
// the radio first, so they need both. Asked again when it is wrong; false: Cancel
async function authorize(c, what) {
	for (let wrong = false; c.transport.lock & what; wrong = true) {
		const digits = await askDigits(wrong);
		if (!digits) return false;
		work?.step(t("editor.work.ask"));
		try {
			await c.transport.unlock(digits);
			await onLine(c);
		} catch (e) {
			if (!(e instanceof TransportError && e.code === "password_refused")) throw e;
		} finally {
			digits.fill(0);
		}
	}
	if (what !== 1 && c.transport.probe.version?.programming_locked === "1") throw new TransportError("programming_locked");
	return true;
}

function askDigits(wrong) {
	return new Promise((resolve) => {
		let digits = null;
		const input = h("input", { id: "cp-password", type: "password", inputmode: "numeric", maxlength: "6", autocomplete: "off", pattern: "[0-9]{6}", required: true });
		const d = dialog(t("editor.lock.title"), [wrong ? h("p", { class: "notice bad", id: "cp-password-wrong" }, t("editor.lock.wrong")) : null,
			h("p", {}, t("editor.lock.text")), h("div", { class: "form-row" }, h("label", { for: "cp-password" }, t("editor.lock.label")), input), h("p", { class: "small muted" }, t("editor.lock.forgot"))].filter(Boolean),
			t("editor.lock.go"), (close) => {
				if (!input.reportValidity()) return;
				digits = new TextEncoder().encode(input.value);
				input.value = "";
				close();
			}, () => { input.value = ""; resolve(digits); });
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter") { e.preventDefault(); d.querySelector(".confirm-actions button:last-child").click(); }
		});
		input.focus();
	});
}

async function authorizeRead(c) {
	if (c.transport.lockable || c.transport.lock) return authorize(c, 1);
	// firmware before the codeplug password: a PIN with each read
	if (c.transport.probe.version?.cps_read_pin !== "1") return true;
	const pin = await new Promise((resolve) => {
		let digits = null;
		const input = h("input", { id: "read-pin", type: "password", inputmode: "numeric", maxlength: "6",
			autocomplete: "off", pattern: "[0-9]{6}", required: true });
		const d = dialog(t("editor.pin.title"), [h("label", { for: "read-pin" }, t("editor.pin.label")), input],
			t("editor.read"), (close) => {
				if (!input.reportValidity()) return;
				digits = new TextEncoder().encode(input.value);
				input.value = "";
				close();
			}, () => { input.value = ""; resolve(digits); });
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter") { e.preventDefault(); d.querySelector(".confirm-actions button:last-child").click(); }
		});
		input.focus();
	});
	if (!pin) return false;
	try { await c.transport.beginProtectedRead(pin); }
	catch (e) { pin.fill(0); throw e; }
	return true;
}

function readSkippedIddb() {
	return exclusive(async () => {
		const c = S.conn;
		try {
			if (!c?.image || !S.iddbSkipped || S.iddbChanged) return;
			const [was, known] = [c.image, c.dbKnown];
			await onLine(c);
			if (!await authorizeRead(c)) return;
			// firmware that doesn't give its chip UID: the codeplug read again (with the fast protocol only the blocks that
			// changed move) and unchanged is the same radio
			if (!c.image && !c.uid && await sameCodeplug(c, was)) {
				c.image = was;
				c.dbKnown = known;
			}
			if (!c.image) return say(t("editor.iddb_read.swapped"), "warn");
			// the header from the radio, not from c.image: a write since the read left the model's erased header there
			const img = await withProgress(t("editor.reading_iddb", { radio: c.radio.name }), async (bar, signal) =>
				c.transport.readIddb(await c.transport.readIddbHeader({ signal }), { signal, cache: c.image,
					progress: (n, total) => bar.set(n, total) }));
			// the database's bytes into the codeplug being edited (its other edits kept) and into the radio's as last read
			if (dbHeader(img.bytes)) {
				for (const [a, b] of iddbRanges(img)) {
					for (const dst of [S.model.base, c.image]) {
						dst.ensure(b);
						dst.bytes.set(img.bytes.subarray(a, b), a);
					}
				}
			}
			S.model.iddb = dbHeader(S.model.base.bytes);
			c.dbKnown = true;
			S.iddbSkipped = null;
			diag.note("iddb read", { bytes: img.bytes.length });
			refresh();
			draftSoon();
		} catch (e) {
			await fail("read ID database", e);
		} finally {
			S.conn?.transport.endProtectedRead();
		}
	});
}

async function readRadio() {
	const go = () => exclusive(async () => {	// Read from Radio
		try {
			const c = await connect();
			if (!c) return;
			await onLine(c);
			if (!await authorizeRead(c)) return;
			// the ID database can be megabytes: its header first, and a long read of it offered, not made. Then one read
			// (one progress bar) of the codeplug and, when wanted, the database
			const cached = !!c.image && c.dbKnown;
			const head = await c.transport.readIddbHeader();
			const db = dbHeader(head.bytes);
			const dbBytes = c.transport.iddbBytes(head);
			const rate = c.rate || (c.cable ? 9000 : 30000);
			const seconds = cached ? 0 : Math.ceil(dbBytes / rate);
			const readDb = false && dbBytes > 0 && (seconds < IDDB_ASK || await askIddb(c, db, dbBytes, seconds));	// scanner fork: no ID database
			const t0 = performance.now(), moved = c.transport.moved;
			let same = false;
			// the header just read serves as the cache for its own block on a first read
			const img = await withProgress(t("editor.reading", { radio: c.radio.name }), async (bar, signal) => {
				// sm00Z: a second read asks what changed and fetches only that. Said, or the window is gone before it shows anything
				const again = !!c.image, from = performance.now();
				if (again) bar.set(0, 1, t("editor.progress.check"));
				const r = await c.transport.read({ iddb: readDb, signal, cache: c.image || head, progress: (n, total) => bar.set(n, total, again ? t("editor.progress.check") : "") });
				// (by what was read: the slower link fetches everything each time)
				same = again && c.transport.regions.every(([a, b]) => {
					const x = r.bytes.subarray(a, b), y = c.image.bytes.subarray(a, b);
					return x.length === y.length && x.every((v, i) => v === y[i]);
				});
				if (again) {
					bar.set(1, 1, t(same ? "editor.progress.same" : "editor.progress.changed"));
					await new Promise((done) => setTimeout(done, Math.max(1200, 1800 - (performance.now() - from))));
				}
				return r;
			});
			// how fast this radio and cable read, for the next estimate (a read from the cache says nothing): by the bytes
			// that crossed the link, not the progress, which also counts blank blocks the fast protocol skips. A read of a
			// few blocks is mostly round trips: too few to tell
			const took = c.transport.moved - moved;
			if (!c.image && took >= 65536) c.rate = took / Math.max(0.25, (performance.now() - t0) / 1000);
			diag.note("read done", { bytes: img.bytes.length, iddb: readDb, dbBytes, seconds });
			c.image = img.clone();
			if (db && !readDb) {
				// the model without the database (its header erased): a write leaves the radio's as it is
				img.bytes.fill(0xFF, IDDB_HEADER[0], IDDB_HEADER[1]);
			}
			load(decode(img), `${c.radio.id}-codeplug`, { fromRadio: true, origin: originOf(c.uid, img, c.image) });
			c.dbKnown = !db || readDb;
			S.iddbSkipped = null;	// scanner fork: the database isn't the editor's
			if (S.iddbSkipped) refresh();
			say(t(same ? "editor.read_same" : "editor.read_done", { radio: c.radio.name, channels: S.model.channels.length, contacts: S.model.contacts.length }), "ok", { offerSupport: true });
			// the database's format against what this radio's firmware reads (iddb-compact.md 6)
			const fmt = S.model.iddb?.format;
			if (fmt === "C" && !c.transport.compact) {
				S.iddbChanged = true;
				say(t("editor.iddb.old_radio_reads_none"), "warn");
			} else if (fmt === "N" && c.transport.compact && convertDue(c.radio.id)) {
				confirmDialog(t("editor.iddb.upgrade", { radio: c.radio.name }), t("editor.iddb.convert"), upgradeIddb,
					{ onClose: () => offerUpdate(c) });
				return;
			}
			offerUpdate(c);
		} catch (e) {
			await fail("read codeplug", e);
		} finally {
			S.conn?.transport.endProtectedRead();
		}
	});
	return mayReplace("read").then((ok) => ok && go());
}

// Features a newer release may add that change what the editor can do with the radio, with what each gains
const UPDATE_GAINS = ["CPS_FAST", "IDDB_COMPACT", "DMR_TRUNK", "P25", "P25_TRUNK", "NXDN"];
let releaseList = null;

// After a read: a newer release for this radio (releases.json, updateFor), offered once per tab for each radio, running
// build and release
async function offerUpdate(c) {
	if (inApp) return;	// the app brings its own
	const v = c.transport.probe?.version || {};
	const gitTime = Number(v.git_time) || 0;
	if (!v.release && !gitTime) return;
	if (!releaseList) {
		try {
			releaseList = (await (await fetch(`${ROOT}data/releases.json`)).json()).releases || [];
		} catch {
			return;
		}
	}
	const rel = updateFor(releaseList, c.radio.id, v.release, gitTime);
	if (!rel) return;
	// a release by its name, any other build by its commit and that commit's date
	const running = v.release || t("editor.update.build", { git: v.git, date: fmtDate(new Date(gitTime * 1000), { dateStyle: "medium" }) });
	const key = `rfoundry-editor-update:${c.radio.id}:${v.release || v.git}:${rel.version}`;
	try {
		if (sessionStorage.getItem(key)) return;
		sessionStorage.setItem(key, "1");
	} catch { /* without storage the offer comes after every read */ }
	const has = String(c.transport.probe.features || "").split(",");
	const gains = UPDATE_GAINS.filter((f) => String(rel.features || "").split(",").includes(f) && !has.includes(f));
	diag.note("update offered", { running: v.release || v.git, release: rel.version, gains });
	const body = [h("p", {}, t("editor.update.text", { radio: c.radio.name, version: rel.version, running }))];
	if (gains.length) body.push(h("p", {}, t("editor.update.gains")), h("ul", {}, ...gains.map((f) => h("li", {}, t(`editor.update.gain.${f}`)))));
	dialog(t("editor.update.title"), body, t("editor.update.go"), async (close) => {
		// the flasher's tab needs the port: this one lets go of it (opened first, in the click, so no popup blocker stops it)
		window.open(`${HOME}flash/index.html#update`, "_blank", "noopener");
		close();
		if (S.conn === c) await dropConnection();
	}, () => {}, { cancel: t("editor.update.later") });
}

function writeRadio() {
	return exclusive(planWrite, t("editor.write"));
}

async function planWrite() {
	const errors = problems().filter((p) => p.level === "error");
	if (errors.length) {
		say(t("editor.err.fix_first", { n: errors.length }), "bad");
		return show("problems");
	}
	let stage = "connect";
	try {
		const c = await connect();
		if (!c) return;
		await c.transport.identify(S.radios);
		if (!await authorize(c, 3)) return;
		if (phoneWrite() && !c.transport.store) return say(t("editor.phone.write_old"), "warn");
		stage = "prepare radio";
		if (!await ensureStorage(c)) return;
		stage = "encode codeplug";
		const file = encode(S.model);
		stage = "check radio";
		work?.step(t("editor.work.ask"));
		await onLine(c);
		// sm00Z: read again even while the same radio stays connected: its own menus may have changed it since (the fast protocol
		// fetches only the blocks that differ)
		stage = "read before write";
		const had = c.image;
		c.image = await withProgress(t("editor.comparing", { radio: c.radio.name }), (bar, signal) =>
			c.transport.read({ iddb: false, signal, cache: had, progress: (n, total) => bar.set(n, total) }));
		// (the ID database read before stays known as long as its header is the same)
		if (had && dbHeader(had.bytes) && JSON.stringify(dbHeader(had.bytes)) === JSON.stringify(dbHeader(c.image.bytes))) {
			for (const [a, b] of iddbRanges(had)) {
				c.image.ensure(b);
				c.image.bytes.set(had.bytes.subarray(a, Math.min(b, had.bytes.length)), a);
			}
		}
		// sm00Z: only to the radio it came from is a codeplug an edit of what is there; to any other it goes whole
		const mine = sameRadio(S.origin, c.uid, c.image), changed = mine ? changedOnRadio(S.origin, c.image) : null;
		// the ID database goes when it was edited, or when this radio's may differ: a file or draft opened since, or
		// another radio on the cable. The fast protocol then sends only its blocks that differ
		const wantsIddb = S.iddbChanged || (!!dbHeader(file.bytes) && !c.dbKnown) || mdcIddbChanged(S.model);	// N2UGS: MDC unit names live there
		const iddb = wantsIddb && !phoneWrite();
		// a compact database to a radio that reads only format N goes as format N (iddb-compact.md 6)
		let older = null;
		if (iddb && dbHeader(file.bytes)?.format === "C" && !c.transport.compact) older = convertDb(file, "N", { end: Math.min(c.transport.end, iddbEnd(c.radio)) });	// N2UGS: below the APRS Map
		stage = "plan write";
		still();
		work?.step(t("editor.work.compare"));
		// the same codeplug with this radio's own name, ID and boot text kept, and what each would send
		// (compared byte for byte: two plans can send the same number of bytes. The second is planned only when there
		// is something to keep: each plan is a pass over every block's CRC)
		const whole = file.clone();	// (before the radio's own settings are merged in)
		const area = (file) => {
			if (S.stockAes) return stockAesAreaForWrite(file.bytes, c.image.bytes, (mine ? S.origin.base : S.stockBase)?.bytes);
			// An opened file is not a snapshot of the target radio. Its live standalone mode tags must travel with its channel records.
			const forceKeys = mine ? [] : S.model.channels.filter((ch) => ch.kind && ch.number && ch.system == null)
				.map((ch) => familyKey("tag", ch.number - 1));
			// (N2UGS fork) and so is its settings area: a file goes with its own keys (trunk systems, the MDC zone table),
			// not the radio's. Only a codeplug read from this radio merges onto the radio's area
			const merge = () => areaForWrite(file.bytes, c.image.bytes, mine ? S.origin.base.bytes : null, { forceKeys });
			try {
				merge();
			} catch (e) {	// sm00Z: with the radio's own keys it is past the open-firmware layout's 4 KB
				if (!(e instanceof RangeError) || !c.transport.store?.limits) throw e;
				file.widen();
				merge();
			}
			return null;
		};
		const variant = async (file, iddb) => {
			const problem = area(file);
			if (problem) return { problem };
			const kept = keepIdentity(file, c.image);
			const differs = IDENTITY.some(([a, b]) => kept.bytes.subarray(a, b).some((x, i) => x !== file.bytes[a + i]));
			const plan = await c.transport.plan(file, c.image, { iddb });
			return { iddb, differs, file: { want: file, ...plan }, kept: differs ? { want: kept, ...await c.transport.plan(kept, c.image, { iddb }) } : { want: file, ...plan } };
		};
		// sm00Z: what this radio's firmware can't use goes along or stays off the radio: the owner says (missing.js)
		const feats = c.transport.probe.features, parts = missingParts(S.model, feats);
		const all = await variant(file, iddb);
		if (all.problem) return say(t(`editor.stock_aes.${all.problem.code}`, { id: all.problem.id }), "bad");
		// (the names of DMR IDs are of no use to a radio without DMR)
		const less = parts.length ? await variant(withoutMissing(whole, feats), iddb && parts.every((p) => p.feature !== "DMR")) : null;
		if (less?.problem) return say(t(`editor.stock_aes.${less.problem.code}`, { id: less.problem.id }), "bad");
		const differs = all.differs;
		let leave = !less ? false : { leave: true, write: false }[missingChoice()] ?? null;	// null: not said yet
		let keep = keepPref() && differs;
		const choice = () => { const v = leave ? less : all; return { ...(keep ? v.kept : v.file), iddb: v.iddb }; };
		diag.note("write plan", { bytes: choice().bytes, sectors: choice().plan.length, iddb: choice().iddb, keep, missing: parts.map((p) => p.feature).join(" "), leave });
		const prepared = c.prepared ? `${t("editor.storage.done", { radio: c.radio.name })} ` : "";
		c.prepared = false;
		// by the plan, not its bytes: a block written blank counts no bytes
		still();
		if (!choice().plan.length && (leave !== null || !less.file.plan.length)) return say(prepared + t("editor.write_nothing", { radio: c.radio.name }), "ok");
		const callInfo = iddb && String(c.transport.probe.features || "").includes("CALL_RECORD") ? await new Calls(c.transport).info() : null;	// sm00Z
		const recordingsLost = callInfo ? taken(callInfo, c.transport.base, c.transport.base + idDbEnd(file.bytes)) : 0;
		const summary = h("p", {});
		const summarize = () => {
			const { bytes, iddb } = choice();
			const text = [t("editor.write_summary", { radio: c.radio.name, bytes: fmtNum(bytes), seconds: estimate(bytes, c.cable, choice().blocks) })];
			if (iddb) text.push(t(c.transport.fast ? "editor.write_iddb_fast" : "editor.write_iddb", { n: dbHeader(file.bytes)?.count ?? 0 }));
			if (older) text.push(t("editor.write_iddb_older"));
			if (older?.dropped) text.push(t("editor.write_iddb_cut", { dropped: fmtNum(older.dropped) }));
			summary.textContent = text.join(" ");
		};
		summarize();
		const body = [summary];
		// sm00Z: a codeplug that wasn't read from this radio takes the radio's channels off it
		if (!mine) {
			const now = decode(c.image.clone()), lost = lostChannels(now, S.model).length;
			if (lost) body.push(h("div", { class: "notice warn", id: "write-lost" }, h("p", {}, h("b", {}, t("editor.write_lost", { n: lost, total: now.channels.length }))),
				h("p", {}, t("editor.write_lost_help"))));
		}
		if (changed) body.push(h("div", { class: "notice warn", id: "write-changed" }, h("p", {}, h("b", {}, t("editor.write_changed", { radio: c.radio.name }))),
			h("ul", {}, ...Object.entries(changed).map(([k, n]) => h("li", {}, `${t(`editor.tab.${k}`)}: ${fmtNum(n)}`))), h("p", {}, t("editor.write_changed_help"))));
		if (recordingsLost) body.push(h("p", {}, t("editor.write_iddb_room", { size: kb(recordingsLost) })));	// sm00Z
		if (all.file.plan.first) body.push(h("p", {}, t("editor.write_store_first")));	// sm00Z: the first write to the codeplug store
		if (phoneWrite()) body.push(...phoneNotes(wantsIddb));
		// offered only when the radio's identity differs from the file's: otherwise there's nothing to keep
		if (differs) {
			const g = decodeGeneral(c.image.bytes), none = t("editor.keep_identity_none");
			const box = h("input", { type: "checkbox", checked: keep, onchange: () => {
				keep = box.checked;
				keepPref(keep);
				summarize();
			} });
			body.push(h("label", {}, box, " ", t("editor.keep_identity")),
				h("p", { class: "small muted" }, t("editor.keep_identity_help", { name: g.radioName || none, id: g.dmrId || none })));
		}
		if (less) body.push(missingQuestion(parts, leave, (v) => { leave = v; summarize(); askFirst(); }));
		const d = dialog(t("editor.write"), body, t("editor.write"), (close) => {
			if (leave === null) return;
			const box = d.querySelector("#missing-remember");
			if (box?.checked) missingChoice(leave ? "leave" : "write");
			close();
			writeChosen(c, choice(), prepared, leave ? parts : null, older ? null : whole);
		});
		const askFirst = () => { d.querySelector(".confirm-actions button:last-child").disabled = leave === null; };
		askFirst();
	} catch (e) {
		await fail(stage, e);
	}
}

// sm00Z: the write window's question: what this radio's firmware can't use goes along, or stays off the radio
function missingQuestion(parts, leave, set) {
	const known = missingChoice() !== "ask";
	const one = (v, key) => {
		const r = h("input", { type: "radio", name: "missing", id: `missing-${key}`, onchange: () => set(v) });
		r.checked = leave === v;
		return h("div", { class: "missing-one" }, h("label", {}, r, " ", h("b", {}, t(`editor.missing.${key}`))), h("p", { class: "small muted" }, t(`editor.missing.${key}_help`)));
	};
	return h("div", { class: "notice warn", id: "write-missing" }, h("p", {}, h("b", {}, t("editor.missing.radio"))),
		h("ul", {}, ...parts.map((p) => h("li", {}, missingWhat(p)))),
		h("p", {}, t("editor.missing.ask")), one(true, "leave"), one(false, "write"),
		known ? h("p", { class: "small" }, t("editor.missing.remembered")) :
			h("p", {}, h("label", {}, h("input", { type: "checkbox", id: "missing-remember" }), " ", t("editor.missing.remember")), h("br"), h("span", { class: "small muted" }, t("editor.missing.where"))));
}

// The ID database rewritten in format C for a radio that reads it, as one undoable change; Write to Radio sends it
function upgradeIddb() {
	let r = null;
	change(t("editor.iddb.convert"), () => {
		r = convertIddb(S.model, "C", iddbEnd(S.conn?.radio));
		return r ? undefined : false;
	});
	if (!r) return;
	S.iddbChanged = true;
	say(t("editor.iddb.converted", { n: r.count }), "ok");
}

// Whether the last write kept the radio's own identity: remembered in this browser for the next radio
function keepPref(v) {
	const k = "rfoundry-editor-keep-identity";
	try {
		if (v === undefined) return localStorage.getItem(k) === "1";
		localStorage.setItem(k, v ? "1" : "0");
	} catch {
		// private mode: not remembered
	}
	return !!v;
}

// sm00Z: the Android app with a real radio. Its lock (sm00z/android, RadioGuard.kt) lets a codeplug through to the radio's
// codeplug store only, so the ID names, the map and older firmware wait for a computer
const phoneWrite = () => inApp && !S.sim;
const LOW_BATTERY = 15;
function phoneNotes(names) {
	const { battery, charging, backups } = appInfo();
	return [h("p", {}, t("editor.phone.write_safe")),
		backups ? null : h("p", { class: "notice warn" }, t("editor.phone.write_no_backup")),
		names ? h("p", { class: "notice warn" }, t("editor.phone.write_no_names")) : null,
		battery !== null && battery < LOW_BATTERY && !charging ? h("p", { class: "notice warn" }, t("editor.phone.battery", { battery })) : null].filter(Boolean);
}

// whole: the codeplug as it was before what is the radio's own was merged in, for the next write to compare with (sm00Z)
function writeChosen(c, { want, iddb }, prepared, left = null, whole = null) {
	return exclusive(async () => {
		let step = "write codeplug";
		try {
			const res = await withProgress(t("editor.writing", { radio: c.radio.name }), async (bar, signal) => {
				// the CPS rewrites the whole codeplug with a database; the fast protocol checks every block's CRC itself
				const r = await c.transport.write(want, iddb && !c.transport.fast ? null : c.image, { iddb, signal, progress: (n, total) => bar.set(n, total, t("editor.progress.write")) });
				step = "verify codeplug";
				await c.transport.verify(want, r.plan, { progress: (n, total) => bar.set(n, total, t("editor.progress.verify")) });
				step = "finish write";
				await c.transport.finish();
				return r;
			});
			diag.note("write done", { bytes: res.bytes, sectors: res.sectors });
			c.image = want.clone();
			if (iddb) c.dbKnown = true;
			if (iddb || !phoneWrite()) S.iddbChanged = false;
			if (left) {	// sm00Z: parts of this codeplug are only here now: it isn't the radio's, and closing it would lose them
				S.dirty = S.dirty || S.fromRadio;
				S.fromRadio = false;
				S.origin = null;
			} else {
				S.model.base = whole ?? want;
				S.origin = originOf(c.uid, S.model.base, want);
				S.fromRadio = true;
				S.model.iddb = dbHeader(want.bytes);	// format N when it went to a radio that reads only that
				S.dirty = false;
			}
			refresh();
			if (left) draftSoon();
			say(prepared + t("editor.write_done", { radio: c.radio.name, bytes: fmtNum(res.bytes) }) + (left ? ` ${t("editor.missing.done", { what: left.map(missingWhat).join(", ") })}` : ""), "ok", { offerSupport: true });
		} catch (e) {
			await fail(step, e);
			if (phoneWrite()) messages.firstChild?.append(h("p", {}, "The radio only switches to a codeplug it has received whole. Yours is still here: plug the cable in, turn the radio on and write again, or read the radio to see what it has."));
		}
	});
}

// sm00Z: the Recordings and SSTV pictures pages' work with the radio: fn(a Calls or Pics, bar, signal) under a progress window
async function withCalls(title, fn, Kind = Calls) {
	try {
		const c = await connect();
		if (!c) return undefined;
		await c.transport.identify(S.radios);
		if (!await authorize(c, 3)) return;
		return await withProgress(title, (bar, signal) => fn(new Kind(c.transport), bar, signal));
	} catch (e) {
		await fail(Kind === Pics ? "pictures" : "recordings", e);
		return undefined;
	}
}

// What a write to [from, to) of the image would take from the radio's recordings: true to go on
async function recordingsGo(c, from, to) {
	const info = String(c.transport.probe.features || "").includes("CALL_RECORD") ? await new Calls(c.transport).info() : null, lost = info ? taken(info, c.transport.base + from, c.transport.base + to) : 0;
	if (!lost) return true;
	return new Promise((resolve) => {
		let ok = false;
		dialog(t("editor.room_dialog"), [h("p", {}, t("editor.room_text", { size: kb(lost), all: kb(info.bytes) })),
			h("p", {}, t("editor.room_keep"))], t("editor.room_write"), (close) => { ok = true; close(); }, () => resolve(ok));
	});
}

// N2UGS: an APRS Map (aprsmappart.js) to the radio, on its own: only its 4 KB blocks that differ (transport.js
// writeMap). Refused before anything is written by firmware without the map, and by a radio whose ID database still
// reaches into the map's area (one written before the CPS kept it below)
async function writeMapToRadio(bytes) {
	if (phoneWrite()) return say(t("editor.phone.no_map"), "warn");
	let stage = "connect";
	try {
		const c = await connect();
		if (!c) return;
		await c.transport.identify(S.radios);
		if (!await authorize(c, 3)) return;
		if (!c.transport.aprsMap) return say(t("editor.amap.no_firmware", { radio: c.radio.name }), "warn");
		if (c.transport.mapBase == null) throw new TransportError("map_no_room");
		stage = "prepare radio";
		if (!await ensureStorage(c)) return;
		stage = "check radio";
		work?.step(t("editor.work.ask"));
		await onLine(c);
		stage = "check id database";
		if (await c.transport.mapOverlapsIddb()) return say(t("editor.amap.iddb_overlap"), "bad");
		stage = "check recordings";
		if (!await recordingsGo(c, c.transport.mapBase, c.transport.mapBase + Math.ceil(bytes.length / 4096) * 4096)) return;
		stage = "write map";
		const res = await withProgress(t("editor.amap.writing", { radio: c.radio.name }), async (bar, signal) => {
			const r = await c.transport.writeMap(bytes, { signal, progress: (n, total) => bar.set(n, total, t("editor.progress.write")) });
			if (r.plan.length) {
				stage = "verify map";
				await c.transport.verify(null, r.plan, { progress: (n, total) => bar.set(n, total, t("editor.progress.verify")) });
			}
			stage = "finish write";
			await c.transport.finish();
			return r;
		});
		diag.note("map written", { bytes: res.bytes, sectors: res.sectors });
		say(res.sectors ? t("editor.amap.written", { radio: c.radio.name, n: res.sectors }) : t("editor.amap.same", { radio: c.radio.name }), "ok");
	} catch (e) {
		await fail(stage, e);
	}
}

async function dropConnection() {
	if (!S.conn) return;
	S.lastRadioImage = S.conn.image || S.lastRadioImage;	// a bug report can still offer it
	await S.conn.transport.close();
	S.conn = null;
	refresh();
}

// --- Undo ---

function undo() {
	if (S.history.undo(S.model) !== null) {
		S.dirty = true;
		S.edits = (S.edits || 0) + 1;
		refresh();
		draftSoon();
	}
}

function redo() {
	if (S.history.redo(S.model) !== null) {
		S.dirty = true;
		S.edits = (S.edits || 0) + 1;
		refresh();
		draftSoon();
	}
}

document.addEventListener("keydown", (e) => {
	if (!(e.ctrlKey || e.metaKey) || e.target.closest("input, select, textarea, dialog")) return;
	const k = e.key.toLowerCase();
	if (k === "z" && !e.shiftKey) {
		e.preventDefault();
		undo();
	} else if ((k === "z" && e.shiftKey) || k === "y") {
		e.preventDefault();
		redo();
	}
});

// --- Dialogs ---

function dialog(title, body, okLabel, onOk, onClose = () => {}, { cancel = t("editor.cancel"), primary = true, other = null } = {}) {
	const d = h("dialog", { class: "confirm editor-dialog" });
	const close = () => d.close();
	const acts = h("div", { class: "confirm-actions" }, button(cancel, close));
	if (other) acts.append(button(other[0], () => other[1](close)));	// a second answer, beside Cancel and OK
	if (okLabel) acts.append(button(okLabel, () => onOk(close), { primary }));
	d.append(h("h2", {}, title), ...body, acts);
	d.addEventListener("close", () => {
		d.remove();
		onClose();
	});
	document.body.append(d);
	const over = work;	// sm00Z: a question in a radio action takes the place of its window
	if (over) {
		over.ask();
		d.addEventListener("close", () => over.asked());
	}
	d.showModal();
	return d;
}

function confirmDialog(text, okLabel, onOk, { onClose = () => {}, ...opts } = {}) {
	return dialog(okLabel, [h("p", {}, text)], okLabel, (close) => {
		close();
		onOk();
	}, onClose, opts);
}

// --- The Android app (phoneui.js): the sections as a menu, then one section at a time with its own title bar ---

const phoneList = { kind: null, zone: null };	// the channels' filters
// What every section's title bar has; also puts it there. The menu is the first page of a phone; a tablet shows it beside
function phoneBar() {
	const at = document.documentElement.dataset.place || "menu", menu = at === "menu";
	const bar = { title: menu || wide() ? t("app.nav.codeplug") : t(`editor.tab.${S.tab}`), dirty: S.dirty, here: S.tab === "calls" && !menu ? "calls" : "codeplug",
		back: menu || wide() ? null : () => phoneMenu(), actions: menu ? [] : [["more", t("app.nav.more"), () => sheet(t(`editor.tab.${S.tab}`), undoItems())]] };
	setBar(bar);
	return bar;
}
function phoneMenu() {
	document.documentElement.dataset.place = "menu";
	leaveTalkgroups();
	S.tab = "channels";
	S.grid = null;
	refresh();
	root.scrollTop = phoneMenu.top || 0;
}
function phoneShow(tab) {
	if (document.documentElement.dataset.place === "menu") phoneMenu.top = root.scrollTop;
	if (S.tab !== tab) leaveTalkgroups();
	document.documentElement.dataset.place = "section";
	view.scrollTop = 0;
	for (const n of messages.querySelectorAll(".notice:not(.bad, .warn)")) n.remove();
}
const undoItems = () => [{ label: t("editor.undo"), disabled: !S.history.canUndo, fn: undo }, { label: t("editor.redo"), disabled: !S.history.canRedo, fn: redo }];

// Deleted at once, with a way back
function removed(name, fn) {
	change(t("editor.undo.delete"), fn);
	const at = S.history;
	messages.replaceChildren(h("div", { class: "notice app-undo" }, h("p", {}, t("editor.phone.deleted", { name })), button(t("editor.undo"), () => { messages.replaceChildren(); if (S.history === at) undo(); })));
	const n = messages.firstChild;
	setTimeout(() => n.remove(), 10000);
}

// A row's second line and tag, from the table's own columns
function phoneLook(tab, g) {
	const col = (k) => g.columns.find((c) => c.key === k), text = (k, r) => (col(k) ? g.text(col(k), r) : "");
	if (tab === "channels") return (r) => {
		const parts = r.system ? [r.system.name] : [text("rxHz", r)];
		if (r.mode === "fm" && !r.kind) parts.push(r.rxTone ? text("rxTone", r) : t("editor.phone.no_tone"));
		else if (r.mode === "dmr" && !r.kind) parts.push(`CC ${r.colorCode}`, `TS ${r.timeslot}`, r.contact ? text("contact", r) : "");
		if (r.zoneSkip) parts.push(t("editor.phone.skipped"));
		return { num: r.number, title: r.name, sub: parts.filter(Boolean).join(" \u00b7 "), tag: text("mode", r) };
	};
	if (tab === "zones" || tab === "rxLists") return (r) => {
		const n = (r.channels ?? r.contacts).length;
		return { title: r.name, sub: `${t(tab === "zones" ? "editor.phone.channels" : "editor.phone.talk_groups", { n })}${n ? `: ${text("list", r)}` : ""}` };
	};
	if (tab === "contacts") return (r) => ({ title: r.name, sub: [r.type === "all" ? "" : r.id, text("type", r), r.timeslot ? `TS ${r.timeslot}` : ""].filter(Boolean).join(" \u00b7 ") });
	return (r) => ({ title: r.name, sub: g.columns.filter((c) => !["number", "name"].includes(c.key)).map((c) => (text(c.key, r) ? (c.numeric || c.type === "number" || c.type === "select" ? `${c.label} ${text(c.key, r)}` : text(c.key, r)) : "")).filter(Boolean).slice(0, 4).join(" \u00b7 ") });
}

function phoneTable(tab) {
	if (S.grid && S.grid.table === tab && !view.querySelector(".first-banner") === !(tab === "channels" && !S.model.channels.length)) return S.grid.update();
	const g = new RowList({ columns: columns(tab, S.model, t, { features: features() }), rows: S.model[tab], t, empty: t(`editor.empty.${tab}`), onOpen: (r) => openRecord(tab, r) });
	g.look = phoneLook(tab, g);
	g.filter = S.filter[tab] || "";
	const chips = h("div", { class: "app-chips" }), picks = h("div", { class: "rows-picks" });
	const redraw = () => { g.el.scrollTop = 0; update(); };
	const bar = () => {
		const base = phoneBar(), sel = g.selection();
		picks.hidden = !g.picking;
		if (document.documentElement.dataset.place === "menu") return;	// (drawn behind the menu)
		if (g.picking) {
			setBar({ ...base, title: t("editor.phone.chosen", { n: sel.length }), back: () => g.pick(null), actions: [["on", t("editor.calls.choose_all"), () => g.all()], ["close", t("editor.phone.done_choosing"), () => g.pick(null)]] });
			return picks.replaceChildren(...tableActions(tab, g).slice(0, 6).filter((b) => b.textContent !== t("editor.add")));
		}
		// the actions that need no chosen row; the others are there once some are
		const more = tableActions(tab, g).slice(1).filter((b) => ![t("editor.add"), t("editor.duplicate"), t("editor.delete"), t("editor.move_up"), t("editor.move_down")].includes(b.textContent) && !b.disabled);
		setBar({ ...base, actions: [["add", t("editor.add"), () => (S.model[tab].length < TABLE_MAX[tab] ? addRecord(tab, g) : say(t("editor.phone.full", { max: TABLE_MAX[tab] }), "warn"))],
			["more", t("app.nav.more"), () => sheet(t(`editor.tab.${tab}`), [{ label: t("editor.phone.several"), note: t("editor.phone.several_note"), disabled: !g.view.length, fn: () => g.pick(true) },
				...more.map((b) => ({ label: b.textContent, fn: () => b.click() })), ...undoItems()])]] });
	};
	const update = () => {
		g.columns = columns(tab, S.model, t, { features: features() });	// (they hold the codeplug, which an undo or a file replaces)
		if (tab === "channels") chips.replaceChildren(...channelChips(g, S.model, phoneList, redraw));
		g.setRows(S.model[tab]);
		learned?.redraw();
		bar();
	};
	const learned = learnedBox(tab);
	g.onSelect = bar;
	S.grid = { table: tab, g, update };
	view.replaceChildren(h("div", { class: "rows-page" }, tab === "channels" && !S.model.channels.length ? firstBanner(api()) : null, searchBox(g.filter, (v) => { S.filter[tab] = v; g.setFilter(v); }, tab === "channels" ? t("editor.phone.find_channel") : t("editor.filter")),
		tab === "channels" ? chips : null, g.el, picks, learned?.el));
	update();
}

// A record's form. fresh: just added, taken back when it isn't kept
function phoneRecord(tab, r, fresh) {
	const phone = { count: r.number ? t("editor.members.count", { n: r.number, max: S.model[tab].length }) : "", remove: fresh ? null : () => removed(r.name, () => remove(S.model, tab, [r])), onDrop: fresh ? undo : null };
	const save = (fn) => { fresh ? (fn(), S.dirty = true, S.edits = (S.edits || 0) + 1, refresh(), draftSoon()) : change(t("editor.undo.edit"), fn); };	// (adding it was the step to undo)
	if (tab === "zones" || tab === "rxLists") {
		const zone = tab === "zones", key = zone ? "channels" : "contacts", nameCol = columns(tab, S.model, t, {}).find((c) => c.key === "name");
		return phoneMembers({ ...phone, title: r.name, name: r.name, members: r[key], max: zone ? LIMITS.zoneChannels : listMax(S.model, r), add: t(zone ? "editor.phone.add_channels" : "editor.phone.add_tgs"),
			pool: zone ? [...S.model.channels].sort((a, b) => a.number - b.number) : S.model.contacts.filter((c) => c.type === "group"), label: zone ? (c) => `${c.number} \u00b7 ${c.name}` : (c) => `${c.name} (${c.id})`,
			onSave: (list, name) => {
				const err = nameCol.set({ ...r }, name);
				if (!err) save(() => { nameCol.set(r, name); r[key] = list; });
				return err;
			} });
	}
	if (tab === "channels") {
		// the zones it is in, which a computer edits from the zone
		const was = new Set(S.model.zones.filter((z) => z.channels.includes(r)));
		let zones = was;
		const text = () => (zones.size === 1 ? [...zones][0].name : t("editor.phone.zones", { n: zones.size }));
		const pick = h("button", { type: "button", class: "app-pick", id: "f-zones", onclick: () => pickMany(t("editor.phone.in_zones"), S.model.zones, (z) => z.name, zones, Infinity, (set) => { zones = set; pick.textContent = text(); }) }, text());
		const field = { type: "custom", key: "zones", render: () => h("div", { class: "form-row" }, h("label", { for: "f-zones" }, t("editor.phone.in_zones")), pick),
			parse: () => [...zones].filter((z) => !was.has(z) && z.channels.length >= LIMITS.zoneChannels).map((z) => t("editor.phone.zone_full", { name: z.name, max: LIMITS.zoneChannels })) };
		return formDialog(r.name, [...channelForm(S.model, t, { features: features(), record: r }), ...(S.model.zones.length ? [{ group: t("editor.tab.zones") }, field] : [])], r, t, (work) => save(() => {
			Object.assign(r, work);
			syncModes(S.model);
			for (const z of S.model.zones) {
				if (zones.has(z) && !was.has(z)) z.channels = [...z.channels, r];
				else if (was.has(z) && !zones.has(z)) z.channels = z.channels.filter((c) => c !== r);
			}
		}), { phone });
	}
	// any other table: its columns, one field each
	const fields = columns(tab, S.model, t, { features: features() }).filter((c) => c.readOnly !== true && c.set).map((c) => {
		const locked = (x) => typeof c.readOnly === "function" && c.readOnly(x);
		const f = { key: c.key, label: c.label, type: c.type === "bool" || c.type === "select" ? c.type : "text", get: (x) => (c.type === "bool" || c.type === "select" ? c.get(x) : c.editValue ? c.editValue(c.get(x), x) : c.format ? c.format(c.get(x), x) : c.get(x)),
			show: (x) => !locked(x), options: c.options };
		if (f.type === "text") f.parse = (x, k, v) => (locked(x) ? null : c.set(x, v) || null);
		else f.set = (x, v) => void (locked(x) || c.set(x, v));
		return f;
	});
	return formDialog(r.name, fields, r, t, (work) => save(() => Object.assign(r, work)), { phone });
}

if (inApp) {
	document.documentElement.dataset.place = wide() ? "section" : "menu";
	// the navigation's Codeplug and Calls are both this page: no reload between them
	document.addEventListener("click", (e) => {
		const to = e.target.closest(".app-nav a[data-place]")?.dataset.place;
		if ((to !== "codeplug" && to !== "calls") || document.querySelector("dialog[open]")) return;
		e.preventDefault();
		if (to === "calls") show("calls");
		else if (wide()) show("channels");
		else phoneMenu();
	});
	matchMedia("(min-width: 960px)").addEventListener("change", () => { if (wide()) document.documentElement.dataset.place = "section"; refresh(); });
	// leaving the page doesn't lose the last change (draftSoon waits a moment)
	document.addEventListener("visibilitychange", () => { if (document.hidden && S.model && draftTimer) draftNow(); });
	addEventListener("pagehide", () => { if (S.model && draftTimer) draftNow(); });
}

// --- What other modules (CSV, YAML, contacts) get from the page ---

// RadioWorks (W2WFP): what its screens (kpg.js, scan.js, talkgroups.js) use
function kpgCtx() {
	return { model: S.model, t, h, button, change, refresh, openChannel: (r) => r && openRecord("channels", r), api: api() };
}

function api() {
	return {
		get model() { return S.model; },
		t, h, button, notice, say, change, load, refresh, download, dialog, confirmDialog,
		get fileName() { return S.fileName; },
		get tab() { return S.tab; },
		show,
		get radio() { return S.conn?.radio || null; },
		get features() { return features(); },
		// whether the connected radio reads a format C ID database; null without a radio
		get compact() { return S.conn ? S.conn.transport.compact : null; },
		upgradeIddb,
		get radios() { return S.radios; },
		root: ROOT,
		markIddb() {
			S.iddbChanged = true;
			S.iddbSkipped = null;
		},
		// the radio's ID database when a read skipped it ({count, bytes, seconds}), and reading it now
		get iddbSkipped() { return S.iddbSkipped; },
		readSkippedIddb,
		withCalls: (title, fn) => exclusive(() => withCalls(title, fn), title),	// sm00Z: the Recordings page
		withPics: (title, fn) => exclusive(() => withCalls(title, fn, Pics), title),	// sm00Z: the SSTV pictures page
		hasTrace: runs(features() || SM00Z_FEATURES, "TRACE_LOG"),	// (never the ready-made firmware: shown with a radio that has it)
		firmware: () => S.conn?.probe?.git ?? "",
		writeMap: (bytes) => exclusive(() => writeMapToRadio(bytes)),	// N2UGS: the APRS Map tab
		encode: () => encode(S.model),
		decode, numberAll,
	};
}

// --- Start ---

// What a bug report says about the editor: no names, callsigns or IDs (automatic error reports carry it too)
function reportContext() {
	const c = S.conn, m = S.model;
	return {
		sim: S.sim,
		radio: c ? { id: c.radio?.id, board: c.probe?.board, git: c.probe?.git, features: c.probe?.features, codec: c.probe?.codec, cable: c.cable, storage: c.storage?.region } : null,
		codeplug: m ? { channels: m.channels.length, zones: m.zones.length, contacts: m.contacts.length, iddb: m.iddb?.count || 0,
			dirty: S.dirty, iddbChanged: S.iddbChanged, errors: problems().filter((p) => p.level === "error").length } : null,
		tab: S.tab,
	};
}

// The codeplug's names, which a report must not hold (report.js)
function reportNames() {
	const out = [S.fileName], seen = new Set();
	// every text of the codeplug, wherever it stands; the ID database's hundred thousands are never in the log
	const walk = (v, depth) => {
		if (typeof v === "string") { if (v.trim().length > 2) out.push(v); return; }
		if (!v || typeof v !== "object" || ArrayBuffer.isView(v) || depth > 6 || seen.has(v)) return;
		seen.add(v);
		for (const [k, x] of Object.entries(v)) if (k !== "iddb") walk(x, depth + 1);
	};
	walk(S.model, 0);
	return out;
}

async function start() {
	initReporting({ tool: "editor", context: reportContext, names: reportNames });
	root.replaceChildren(h("div", { class: "ed-head" }, h("div", { class: "ed-doc" }, docIcon(), status), inApp ? null : searchPart(searchSources), toolbar), messages, h("aside", { class: "ed-rail" }, tabs), view);
	try {
		const r = await fetch(`${ROOT}data/radios.json`);
		S.radios = (await r.json()).radios || [];
	} catch {
		S.radios = [];
	}
	const draft = await loadDraft();
	if (draft?.bytes) {
		load(decode(imageFrom(draft.bytes)), draft.name || "codeplug");
		S.dirty = !!draft.dirty;
		refresh();
		say(t("editor.draft_restored", { time: fmtDate(new Date(draft.at), { dateStyle: "medium", timeStyle: "short" }) }), "info");
	} else load(empty(), "codeplug");
	if (!serialSupported() && !S.sim) say(t("editor.no_serial"), "info");
	if (S.sim) say(inApp ? t("editor.phone.practice") : t("editor.sim"), "info");
	if (inApp) await fromStartPage();
}

// The Android app's start page: #open brings the file chosen there, #read reads the radio. Once: a reload does neither
async function fromStartPage() {
	const job = location.hash;
	if (job === "#calls" || job.startsWith("#sim-calls")) show("calls");
	if (S.tab === "first") show("first");
	if (job !== "#open" && job !== "#read") return;
	history.replaceState(history.state, "", location.pathname);
	if (job === "#read") return readRadio();
	const f = await takeFile();
	if (!f) return;
	await openPicked(f.name, f.bytes);	// (it asks about unsaved changes)
}

start();

export { S, refLabel };
