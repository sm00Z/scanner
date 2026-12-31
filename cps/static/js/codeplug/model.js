// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// The editing model: a whole codeplug as plain objects. Records keep their number (channels, contacts and lists
// from 1 up to records.js LIMITS, DTMF contact 1..63, APRS configuration 1..8) so an edit rewrites only what changed. References
// are the referenced objects themselves, so deleting or renumbering a record can't leave a reference pointing at the
// wrong one; a reference to a record that isn't stored stays a plain number, as read. encode() writes the model onto
// the image it came from and touches only records whose fields changed, so an unedited codeplug round-trips byte for
// byte.

import { CodeplugImage, isWide } from "./image.js?v=366cf1638f";
import {
	LIMITS, OLD_LIMITS, limitsOf, CH_SIZE, DMR_PRIV, channelUsed, setChannelUsed, channelAddr, decodeChannel, encodeChannel, zoneLayout,
	decodeZone, encodeZone, ZONE_DATA, ZONE_RECORD, zoneAddr, zoneUsed, setZoneUsed, contactAddr, CONTACT_SIZE, decodeContact,
	encodeContact, decodeList, encodeList, storeList, DTMF_CONTACTS, decodeDtmf, encodeDtmf, validDtmf, APRS_BASE, APRS_SIZE,
	decodeAprs, encodeAprs, decodeGeneral, encodeGeneral, VFO, LUCZ,
} from "./records.js?v=006aa153a2";
import { parseTone, nameBytes } from "./fields.js?v=33f6aa5be1";
import { readHeader, extent } from "./iddb.js?v=05d11c802c";
import { decodeChannelMdc, mdcDmrId, validateChannelMdc } from "./mdctx.js?v=06f026cccc";
import { decodeMdc, withMdcContacts, encodeMdcTable, encodeMdcIddb, validateMdc } from "./mdcunits.js?v=ea445fc777";
import { decodeFire, encodeFire, OLD_FIRE_KEYS, validateFire } from "./firetones.js?v=b7bf0bf196";
import { decodeSatellites, encodeSatellites } from "./satellites.js?v=254d200e31";	// sm00Z
import { decodeLearned, encodeLearned } from "./learnedtones.js?v=f792031869";	// sm00Z
import { decodeIdRanges, encodeIdRanges, validateIdRanges } from "./idranges.js?v=a17e2a06ea";
import { decodeArea, keyValid, KEYS, RECORD_KEYS, recordValid, getValue, setValue, deleteValue, dedupe, putArea } from "./kv.js?v=c63016a2a8";
import { oldFits, mergeLongLists, expandLongLists, validateLongLists } from "./longlists.js?v=08c3259911";	// scanner fork
import { decodeModes, encodeModes, syncModes, setKind, removeModes, validateModes, modeAreaUse, numberSystems, OLD_ENTRIES } from "./channelmodes.js?v=13b155988e";

import { decodeKpg, encodeKpg, syncKpg } from "./kpg.js?v=00759328c9";
import { decodeContactRecord, encodeContactRecord } from "./contactrecord.js?v=19cd051a63";	// sm00Z
import { decodeContactModes, encodeContactModes, idOutOfRange, decodeContactSystems, encodeContactSystems } from "./contactmodes.js?v=8a86323f50";
import { decodeNxdnAlias, encodeNxdnAlias } from "./nxdnalias.js?v=979ee98d86";
import { CZONE_MAX, decodeFolders, encodeFolders, isTalkgroup } from "./contactfolders.js?v=538c9c0172";
import { decodeScans, encodeScans, scanEntries, tidyScanLists, LISTS_MAX as SCAN_LISTS_MAX, OLD_LISTS_MAX as OLD_SCAN_LISTS, CHANNELS_MAX as SCAN_CHANNELS_MAX } from "./scanlists.js?v=d7fbc3d13d";
import { decodeScanSetsOf } from "./scansets.js?v=b661d84632";	// sm00Z

const REFS = ["contact", "rxList", "aprs"];

export function decode(image) {
	const b = image.bytes, L = limitsOf(b);
	const m = {
		general: decodeGeneral(b),
		channels: [], vfo: [], zones: [], contacts: [], rxLists: [], dtmfContacts: [], aprs: [], systems: [], scanLists: [], fireTones: [], learnedTones: [], satellites: [], mdcUnits: [], mdcTable: [],
		iddb: readHeader(b),
		base: image,
	};
	for (let n = 1; n <= L.contacts; n++) {
		const c = decodeContact(b.subarray(contactAddr(n), contactAddr(n) + CONTACT_SIZE));
		if (c) m.contacts.push({ number: n, ...c });
	}
	const contacts = byNumber(m.contacts);
	for (let n = 1; n <= L.rxLists; n++) {
		const l = decodeList(b, n);
		if (l) m.rxLists.push({ number: n, name: l.name, contacts: l.contacts.map((x) => contacts.get(x) ?? x) });
	}
	for (let n = 1; n <= LIMITS.aprs; n++) {
		const a = decodeAprs(b.subarray(APRS_BASE + (n - 1) * APRS_SIZE, APRS_BASE + n * APRS_SIZE));
		if (a) m.aprs.push({ number: n, ...a });
	}
	for (let n = 1; n <= LIMITS.dtmfContacts; n++) {
		const d = decodeDtmf(b.subarray(DTMF_CONTACTS + (n - 1) * 32, DTMF_CONTACTS + n * 32));
		if (d) m.dtmfContacts.push({ number: n, ...d });
	}
	for (let n = 1; n <= L.channels; n++) {
		if (!channelUsed(b, n)) continue;
		const c = decodeChannel(b.subarray(channelAddr(n), channelAddr(n) + CH_SIZE), true);
		if (c) m.channels.push(linkRefs(m, { number: n, ...c }));
	}
	decodeModes(m, b);
	mergeLongLists(m);	// scanner fork: a trunked channel's added lists back in its list
	decodeChannelMdc(m);	// N2UGS: an FM channel's MDC-1200 PTT ID (after the kinds: theirs is a unit ID)
	for (const a of VFO) {
		const c = decodeChannel(b.subarray(a, a + CH_SIZE));
		m.vfo.push(c ? linkRefs(m, c) : null);
	}
	const per = zoneLayout(b);
	const rec = 16 + 2 * per, channels = byNumber(m.channels);
	for (let slot = 0; slot < L.zones; slot++) {
		if (!zoneUsed(b, slot)) continue;
		const r = b.subarray(zoneAddr(slot, rec), zoneAddr(slot, rec) + (slot < OLD_LIMITS.zones ? rec : ZONE_RECORD));
		if (r[0] === 0x00 || r[0] === 0xFF) continue;
		const z = decodeZone(r, per);
		m.zones.push({ name: z.name, channels: z.channels.map((x) => channels.get(x) ?? x), slot });
	}
	decodeHideTg(m, b);	// W2WFP
	decodeFire(m, b);	// N2UGS: fire tone departments and the channels that watch them
	decodeLearned(m, b);	// sm00Z: the pager tones the radio learned
	decodeSatellites(m, b);	// sm00Z
	decodeIdRanges(m, b);	// N2UGS: names for spans of unit IDs
	decodeKpg(m, b);	// W2WFP: systems, personalities, linked copies
	decodeScans(m, b);	// W2WFP: scan lists, and the list each zone scans
	m.general.scanSets = decodeScanSetsOf(m, b);	// sm00Z: the sets of zones a scan covers
	decodeContactModes(m, b);	// W2WFP: each contact's mode
	decodeContactSystems(m, b);	// W2WFP: each contact's trunked system
	decodeContactRecord(m, b);	// sm00Z: the talk groups recorded
	decodeFolders(m, b);	// W2WFP: talkgroup and contact folders, radios' zones, channels' contact lists
	decodeNxdnAlias(m, b);	// W2WFP: the NXDN alias
	decodeMdc(m, b);	// N2UGS: MDC-1200 unit names leave the contacts for their own table (last: after every use of the contacts)
	return m;
}

export function empty() {
	return decode(CodeplugImage.blank());
}

// The names of the channels an image stores, by number
function channelNames(b) {
	const out = new Map();
	for (let n = 1; n <= limitsOf(b).channels; n++) {
		if (!channelUsed(b, n)) continue;
		const c = decodeChannel(b.subarray(channelAddr(n), channelAddr(n) + CH_SIZE), true);
		if (c) out.set(n, c.name);
	}
	return out;
}

const byNumber = (list) => new Map(list.map((x) => [x.number, x]));

function find(list, n) {
	return list.find((x) => x.number === n) || n;
}

function linkRefs(m, c) {
	c.contact = c.contact ? find(m.contacts, c.contact) : null;
	c.rxList = c.rxList ? find(m.rxLists, c.rxList) : null;
	c.aprs = c.aprs ? find(m.aprs, c.aprs) : null;
	return c;
}

// The number a reference stands for: the object's, a dangling number as read, or 0
export function refNumber(x) {
	return x == null ? 0 : typeof x === "number" ? x : x.number || 0;
}

// Every record of a table without a number, or with one another record already has, gets the lowest free number
export function assignNumbers(list, max) {
	const taken = new Set();
	const todo = [];
	for (const x of list) {
		if (Number.isInteger(x.number) && x.number >= 1 && x.number <= max && !taken.has(x.number)) taken.add(x.number);
		else todo.push(x);
	}
	let n = 1;
	for (const x of todo) {
		while (taken.has(n)) n++;
		x.number = n <= max ? n : null;
		taken.add(n);
	}
}

export function numberAll(m) {
	assignNumbers(m.channels, LIMITS.channels);
	assignNumbers(m.contacts, LIMITS.contacts);
	assignNumbers(m.rxLists, LIMITS.rxLists);
	assignNumbers(m.dtmfContacts, LIMITS.dtmfContacts);
	assignNumbers(m.aprs, LIMITS.aprs);
	numberSystems(m.systems ??= []);
	assignNumbers(m.scanLists ??= [], SCAN_LISTS_MAX);	// W2WFP: a new scan list's number (w2wfp.md 18.2)
}

function same(a, b, keys) {
	if (!a) return false;
	return keys.every((k) => a[k] === b[k] || (typeof a[k] === "number" && Math.abs(a[k] - b[k]) < 0.00005));
}

const CHANNEL_KEYS = [
	"name", "rxHz", "txHz", "mode", "power", "tot", "rxTone", "txTone", "bw", "rxOnly", "allSkip", "zoneSkip", "vox",
	"squelch", "colorCode", "timeslot", "contact", "rxList", "aprs", "dmrId", "dmrPrivacy", "dmrPrivacyKey", "noBeep", "noEco", "dmo", "roam",
	"aliasTs1", "aliasTs2", "useLocation", "lat", "lon", "sfr", "sfrA", "sfrB", "toneBurst", "acceptBadCrc", "hearAll", "record",
];

function flatChannel(c) {
	const dmr = c.mode === "dmr" && !c.kind;
	const privacy = dmr ? (c.dmrPrivacy ?? (c.dmrAesKid ? DMR_PRIV.aes : 0)) || undefined : undefined;
	const out = { ...c, dmrId: mdcDmrId(c), dmrPrivacy: privacy, dmrPrivacyKey: privacy ? c.dmrPrivacyKey ?? c.dmrAesKid ?? 0 : undefined };
	delete out.dmrAesKid;
	for (const k of REFS) out[k] = refNumber(c[k]);
	return out;
}

function putChannel(r, c, memory = false) {
	const flat = flatChannel(c);
	if (!same(decodeChannel(r, memory), flat, CHANNEL_KEYS)) encodeChannel(flat, r, memory);
}

// The model written onto a copy of the image it was decoded from: the new image
// N2UGS: the MDC-1200 units are saved as private contacts, with the zone list table after the rest
// sm00Z: in the open-firmware layout, which every firmware reads, as long as it fits; else a wide image (image.js), which
// only a radio with a codeplug store and the larger limits takes
export function encode(m) {
	numberAll(m);
	if (!pastOld(m)) {
		try {
			const img = encodeAs(m, false);
			if (!isWide(img.bytes)) return img;
		} catch (e) {
			if (!(e instanceof RangeError)) throw e;	// its settings area is full
		}
	}
	return encodeAs(m, true);
}

function encodeAs(m, large) {
	const restore = expandLongLists(m, large);	// scanner fork: long lists cut into the radio's for the write
	try {
		const img = encodeLong(m, large);
		return large ? img : img.narrow(extent(img.bytes));
	} finally {
		restore();
	}
}

// encode for a radio without a codeplug store: throws when the open-firmware layout has no room for the model
export function encodeOld(m) {
	const img = encode(m);
	if (isWide(img.bytes)) throw new RangeError("codeplug too large for the open-firmware layout");
	return img;
}

// Whether the model is past the open-firmware layout's tables (its settings area apart: needsStore)
function pastOld(m) {
	const over = (list, max) => list.length > max || list.some((x) => x.number > max);
	const mdc = (m.mdcUnits ?? []).filter((u) => u.contact || !m.iddb);
	return over(m.channels, OLD_LIMITS.channels) || over(m.contacts, OLD_LIMITS.contacts) || over(mdc, OLD_LIMITS.contacts) ||
		m.contacts.length + mdc.length > OLD_LIMITS.contacts || m.zones.length > OLD_LIMITS.zones || !oldFits(m) ||
		over(m.scanLists ?? [], OLD_SCAN_LISTS) || (m.systems ?? []).reduce((n, s) => n + s.entries.length, m.orphanEntries?.length ?? 0) > OLD_ENTRIES;
}

// Whether only a radio with the larger limits can take the model
export function needsStore(m) {
	if (pastOld(m)) return true;
	if (!m.base || decodeArea(m.base.bytes).state === "newer") return false;
	const use = modeAreaUse(m, m.base.bytes, () => channelNames(m.base.bytes), (entries) => fireEntries(m, scanEntries(m, entries)));
	return use.used > use.max;
}

function encodeLong(m, large) {
	return withMdcContacts(m, (plan) => {
		const img = encodeAll(m, large);
		encodeMdcTable(img.bytes, plan);
		encodeMdcIddb(img, plan, m);
		return img;
	});
}

function encodeAll(m, large) {
	numberAll(m);
	const img = m.base.clone();
	if (large) img.widen();
	const b = img.bytes, L = limitsOf(b);

	// Channels: records first, then the in-use bitmaps. A channel of a kind keeps its safe stand-in record
	syncKpg(m);	// W2WFP: linked copies follow their personalities, systems' shared settings
	syncModes(m);
	const used = new Set();
	for (const c of m.channels) {
		if (!c.number) continue;
		used.add(c.number);
		putChannel(b.subarray(channelAddr(c.number), channelAddr(c.number) + CH_SIZE), c, true);
	}
	for (let n = 1; n <= L.channels; n++) setChannelUsed(b, n, used.has(n));
	encodeHideTg(m, b);
	encodeKpg(m, b);
	encodeScans(m, b);	// W2WFP: scan lists, after the channels have their numbers
	encodeContactModes(m, b);	// W2WFP: each contact's mode, after the contacts have their numbers
	encodeContactSystems(m, b);	// W2WFP: each contact's trunked system
	encodeContactRecord(m, b, L);	// sm00Z: the talk groups recorded
	encodeFolders(m, b, L);	// W2WFP: folders, zones, contact lists
	encodeNxdnAlias(m, b);	// W2WFP: the NXDN alias
	m.vfo.forEach((c, i) => c && putChannel(b.subarray(VFO[i], VFO[i] + CH_SIZE), c));

	// Zones: packed into slots 0..n-1 in model order, the 80-channel layout. A 16-channel table is rewritten whole
	const per = zoneLayout(b);
	if (per !== 80 && m.zones.length) b.fill(0, ZONE_DATA, ZONE_DATA + OLD_LIMITS.zones * ZONE_RECORD);
	const zones = m.zones.slice(0, L.zones);
	zones.forEach((z, slot) => {
		const r = b.subarray(zoneAddr(slot), zoneAddr(slot) + ZONE_RECORD);
		const want = { name: z.name, channels: z.channels.map(refNumber).filter((n) => n) };
		const have = per === 80 ? decodeZone(r, 80) : null;
		if (!have || have.name !== want.name || have.channels.join() !== want.channels.join()) encodeZone(want, r);
		z.slot = slot;
	});
	for (let slot = 0; slot < L.zones; slot++) setZoneUsed(b, slot, slot < zones.length);

	// Contacts: a number without a contact is erased, as the radio deletes one
	const contacts = new Map(m.contacts.filter((c) => c.number).map((c) => [c.number, c]));
	for (let n = 1; n <= L.contacts; n++) {
		const r = b.subarray(contactAddr(n), contactAddr(n) + CONTACT_SIZE);
		const c = contacts.get(n), have = decodeContact(r);
		if (c && !same(have, c, ["name", "id", "type", "timeslot"])) encodeContact(c, r);
		else if (!c && have) r.fill(0xFF);
	}

	// RX group lists: the record, then the count that makes it visible
	const lists = new Map(m.rxLists.filter((l) => l.number).map((l) => [l.number, l]));
	for (let n = 1; n <= L.rxLists; n++) {
		const l = lists.get(n);
		if (!l) {
			storeList(b, n, null);
			continue;
		}
		const want = { name: l.name, contacts: l.contacts.map(refNumber).filter((x) => x).slice(0, L.rxListContacts) };
		const have = decodeList(b, n);
		if (!have || have.name !== want.name || have.contacts.join() !== want.contacts.join()) encodeList(b, n, want);
	}

	const dtmf = new Map(m.dtmfContacts.filter((d) => d.number).map((d) => [d.number, d]));
	for (let n = 1; n <= LIMITS.dtmfContacts; n++) {
		const r = b.subarray(DTMF_CONTACTS + (n - 1) * 32, DTMF_CONTACTS + n * 32);
		const d = dtmf.get(n), have = decodeDtmf(r);
		if (d && !same(have, d, ["name", "code"])) encodeDtmf(d, r);
		else if (!d && have) r[0] = 0xFF;
	}

	const aprs = new Map(m.aprs.filter((a) => a.number).map((a) => [a.number, a]));
	for (let n = 1; n <= LIMITS.aprs; n++) {
		const r = b.subarray(APRS_BASE + (n - 1) * APRS_SIZE, APRS_BASE + n * APRS_SIZE);
		const a = aprs.get(n), have = decodeAprs(r);
		const keys = ["name", "ssid", "lat", "lon", "path1", "path2", "symTable", "symCode", "comment", "txHz", "baud300",
			"useFixed", "qsy", "silent", "ambiguity"];
		if (a && !same(have, a, keys)) encodeAprs(a, r);
		else if (!a && have) r[0] = 0xFF;
	}

	encodeGeneral(m.general, b);
	// the modes' records after the records they name (channel-modes.md 2.4: the record first, then its tag)
	encodeModes(m, b, () => channelNames(m.base.bytes));
	encodeFire(m, b);	// N2UGS: the old color boot image's area holds the fire tones (after the channels' numbers)
	encodeLearned(m, b);	// sm00Z
	encodeSatellites(m, b);	// sm00Z
	encodeIdRanges(m, b);	// N2UGS
	fixLucz(b, m);
	return img;
}

// The last used channel of each zone (7.3.10) must stay inside the zone; All Channels' must be a stored channel
function fixLucz(b, m) {
	if (String.fromCharCode(...b.subarray(LUCZ, LUCZ + 4)) !== "LUCZ") return;
	m.zones.forEach((z, slot) => {
		if (slot < OLD_LIMITS.zones && b[LUCZ + 4 + slot] >= z.channels.length) b[LUCZ + 4 + slot] = 0;
	});
	const all = b[LUCZ + 72] | (b[LUCZ + 73] << 8);
	if (!m.channels.some((c) => c.number === all + 1)) {
		b[LUCZ + 72] = 0;
		b[LUCZ + 73] = 0;
	}
}

// --- Editing helpers ---

export function newChannel(fields = {}) {
	return {
		number: null, name: "", rxHz: 446006250, txHz: 446006250, mode: "fm", power: 0, tot: 0, rxTone: "",
		txTone: "", bw: 12.5, rxOnly: false, allSkip: false, zoneSkip: false, hideTg: false, vox: false, squelch: 0, colorCode: 1,
		timeslot: 1, contact: null, rxList: null, aprs: null, dmrId: 0, noBeep: false, noEco: false, dmo: false,
		roam: false, aliasTs1: 0, aliasTs2: 0, useLocation: false, lat: 0, lon: 0, sfr: false, sfrA: 0, sfrB: 0,
		toneBurst: false, acceptBadCrc: false, hearAll: false, record: false, mdcTx: 0, mdcDecode: false, mdcId: 0, kind: 0, w2sys: -1, w2link: null, ...fields,
	};
}

export function newContact(fields = {}) {
	return { number: null, name: "", id: 0, type: "group", timeslot: 0, ...fields };
}

// Remove records and every reference to them
export function remove(m, table, items) {
	const gone = new Set(items);
	m[table] = m[table].filter((x) => !gone.has(x));
	removeModes(m, table, gone);
	if (table === "channels") {
		for (const z of m.zones) z.channels = z.channels.filter((c) => !gone.has(c));
		tidyScanLists(m, gone);	// W2WFP: and from every scan list
		for (const x of m.learnedTones ?? []) if (gone.has(x.channel)) x.channel = null;	// sm00Z
	} else if (table === "contacts") {
		for (const c of [...m.channels, ...m.vfo]) if (c && gone.has(c.contact)) c.contact = null;
		for (const l of m.rxLists) l.contacts = l.contacts.filter((c) => !gone.has(c));
	} else if (table === "rxLists") {
		for (const c of [...m.channels, ...m.vfo]) if (c && gone.has(c.rxList)) c.rxList = null;
		// scanner fork: and from the lists a trunked channel adds (mode_p25.js more)
		for (const c of m.channels) if (Array.isArray(c.params?.more)) c.params.more = c.params.more.filter((l) => !gone.has(l));
	} else if (table === "aprs") {
		for (const c of [...m.channels, ...m.vfo]) if (c && gone.has(c.aprs)) c.aprs = null;
	} else if (table === "fireTones") {
		for (const c of m.channels) if (c.fire?.some((d) => gone.has(d))) c.fire = c.fire.filter((d) => !gone.has(d));
	}
}

// --- Receive-only bands ---

// DM-32UV uses the analog channel receiver for 66–88 MHz, the broadcast tuner above 88 MHz, and AM in the air band.
export const AIR_HZ = [108000000, 137000000], BCAST_HZ = [88000000, 108000000];
export function listenBand(hz) {
	if (hz >= 66000000 && hz <= BCAST_HZ[0]) return "low_fm";
	if (hz >= AIR_HZ[0] && hz < AIR_HZ[1]) return "air";
	if (hz > BCAST_HZ[0] && hz < BCAST_HZ[1]) return "bcast";
	return null;
}

export function applyLowFm(m, c) {
	if (listenBand(c.rxHz) !== "low_fm") return;
	setKind(m, c, 0, "fm");
	c.rxOnly = true;
	c.txHz = c.rxHz;
}

// --- Validation ---

// Problems as {level: "error" | "warning", table, item, field, code, params}; the page words them
// large: false when the connected radio has no room for a codeplug past the open-firmware layout
export function validate(m, { bands = null, features = null, large = true } = {}) {
	const out = [];
	const err = (table, item, field, code, params = {}) => out.push({ level: "error", table, item, field, code, params });
	const warn = (table, item, field, code, params = {}) => out.push({ level: "warning", table, item, field, code, params });
	const g = m.general;
	// scanner fork: the radio's DMR ID is what it transmits as; a codeplug where nothing transmits needs none
	const sends = m.channels.some((c) => !c.rxOnly) || (m.systems ?? []).some((x) => x.tx);
	// and a receive-only radio sends nothing: only a connected radio whose firmware transmits wants one
	const txRadio = features != null && !String(features).split(",").includes("RX_ONLY");
	if (!g.dmrId && sends && txRadio) warn("general", null, "dmrId", "no_dmr_id");
	else if (g.dmrId > 0xFFFFFF) err("general", null, "dmrId", "id_range");
	if (g.radioName.length > LIMITS.radioName) err("general", null, "radioName", "too_long", { max: LIMITS.radioName });
	// the settings area's keys (codeplug-settings.md 3): null is an absent key
	const areaKeys = KEYS.filter((row) => g[row.name] != null);
	for (const row of areaKeys) {
		if (!keyValid(row, g[row.name])) err("general", null, row.name, "range", { min: row.min, max: row.max });
	}
	const recKeys = RECORD_KEYS.filter((row) => g[row.name] != null);
	for (const row of recKeys) {
		if (!recordValid(row, g[row.name])) err("general", null, row.name, "sig_range", { hz: 3400, ms: 900 });
	}
	// an area of a version the editor doesn't know reads as empty and is never written: a value set here is lost
	if (recKeys.length && m.base && decodeArea(m.base.bytes).state === "newer")
		err("general", null, recKeys[0].name, "settings_area_newer");
	if (areaKeys.length && m.base && decodeArea(m.base.bytes).state === "newer") warn("general", null, areaKeys[0].name, "settings_area_newer");

	const counts = [["channels", LIMITS.channels], ["contacts", LIMITS.contacts], ["rxLists", LIMITS.rxLists],
		["zones", LIMITS.zones], ["dtmfContacts", LIMITS.dtmfContacts], ["aprs", LIMITS.aprs]];
	for (const [t, max] of counts) if (m[t].length > max) err(t, null, null, "too_many", { max, count: m[t].length });
	// N2UGS: MDC-1200 units take contact slots
	const asContacts = (m.mdcUnits ?? []).filter((u) => u.contact).length;
	const slots = m.contacts.length + asContacts;
	if (asContacts && slots > LIMITS.contacts) err("mdcUnits", null, null, "mdc_contacts_full", { max: LIMITS.contacts, count: slots });
	validateMdc(m, err, warn);
	validateChannelMdc(m, err, warn);

	for (const c of m.channels) {
		if (!c.name) err("channels", c, "name", "no_name");
		if (c.name.length > LIMITS.name) err("channels", c, "name", "too_long", { max: LIMITS.name });
		for (const f of ["rxHz", "txHz"]) {	// sm00Z: a receive-only radio never tunes to the TX frequency
			if (!(c[f] > 0 && c[f] < 1e9)) err("channels", c, f, "bad_freq");
			else if (bands && (f === "rxHz" || txRadio) && listenBand(c[f]) !== "low_fm" && !bands.some(([lo, hi]) => c[f] >= lo && c[f] <= hi)) warn("channels", c, f, "out_of_band");
		}
		for (const f of ["rxTone", "txTone"]) if (parseTone(c[f]) === null) err("channels", c, f, "bad_tone");
		if (c.colorCode < 0 || c.colorCode > 15) err("channels", c, "colorCode", "range", { min: 0, max: 15 });
		const band = listenBand(c.rxHz);
		// A channel of a kind keeps a safe stand-in record (an AM channel stands in as DMR, receive only),
		// so its base record's mode is not its real mode: only a plain DMR channel warns here. The no_contact
		// rule above already guards on kind the same way.
		if (band && c.mode === "dmr" && !c.kind) warn("channels", c, "mode", `listen_dmr_${band}`);
		const txBand = listenBand(c.txHz);
		if ((band === "low_fm" || txBand === "low_fm") && !c.rxOnly)
			warn("channels", c, "rxOnly", "listen_tx_low_fm");
		else if (txBand && !c.rxOnly) warn("channels", c, "rxOnly", `listen_tx_${txBand}`);
		for (const k of REFS) if (typeof c[k] === "number") warn("channels", c, k, "dangling", { number: c[k] });
		if (c.dmrId > 0xFFFFFF) err("channels", c, "dmrId", "id_range");
	}
	const names = new Map();
	for (const c of m.channels) names.set(c.name, (names.get(c.name) || 0) + 1);
	for (const c of m.channels) if (c.name && names.get(c.name) > 1) warn("channels", c, "name", "duplicate");

	for (const z of m.zones) {
		if (!z.name) err("zones", z, "name", "no_name");
		if (z.name.length > LIMITS.name) err("zones", z, "name", "too_long", { max: LIMITS.name });
		if (z.channels.length > LIMITS.zoneChannels) err("zones", z, "channels", "too_many", { max: LIMITS.zoneChannels, count: z.channels.length });
		if (!z.channels.length) warn("zones", z, "channels", "empty");
	}
	for (const c of m.contacts) {
		if (!c.name) err("contacts", c, "name", "no_name");
		if (c.name.length > LIMITS.name) err("contacts", c, "name", "too_long", { max: LIMITS.name });
		if (c.type !== "all" && !(c.id >= 1 && c.id <= 0xFFFFFF)) err("contacts", c, "id", "id_range");
		else {
			const r = idOutOfRange(c);	// W2WFP: an NXDN or P25 contact's ID in its mode's range (w2wfp.md 20)
			if (r) err("contacts", c, "id", "id_mode_range", { min: r[0], max: r[1], mode: (c.mode ?? "any").toUpperCase() });
		}
	}
	// sm00Z: two contacts with the same ID (group, or private): the radio finds the first one only
	// (codeplug_contact_find matches the ID and group/private), so the other's name never shows on Home or in the call log.
	// Contacts marked for different modes are told apart
	const firstOfId = new Map();
	for (const c of m.contacts) {
		if (c.type === "all" || !(c.id >= 1 && c.id <= 0xFFFFFF)) continue;
		const key = `${c.type === "private" ? "p" : "g"}${c.id} ${c.mode ?? "any"}`;
		const first = firstOfId.get(key);
		if (first) warn("contacts", c, "id", "contact_id_same", { name: first.name, id: c.id });
		else firstOfId.set(key, c);
	}
	// sm00Z: a contact's zone past what its byte holds isn't kept
	const farZones = new Set(m.zones.slice(CZONE_MAX));
	for (const c of m.contacts) if (!isTalkgroup(c) && farZones.has(c.zone)) warn("contacts", c, "zone", "contact_zone_far", { zone: c.zone.name, max: CZONE_MAX });
	for (const l of m.rxLists) {
		if (!l.name) err("rxLists", l, "name", "no_name");
	}
	validateLongLists(m, err, warn);	// scanner fork: long lists (longlists.js), the radio's list records
	for (const d of m.dtmfContacts) {
		if (!d.name) err("dtmfContacts", d, "name", "no_name");
		if (!validDtmf(d.code)) err("dtmfContacts", d, "code", "bad_dtmf");
	}
	for (const a of m.aprs) {
		if (!a.name) err("aprs", a, "name", "no_name");
		if (a.name.length > LIMITS.aprsName) err("aprs", a, "name", "too_long", { max: LIMITS.aprsName });
		if (a.comment.length > LIMITS.aprsComment) err("aprs", a, "comment", "too_long", { max: LIMITS.aprsComment });
	}
	// W2WFP (docs/spec/w2wfp.md 18): scan lists. A priority channel outside its list is never checked, and a reference to
	// a channel the codeplug doesn't store (another tool's) is never scanned
	const inZone = new Set(m.zones.flatMap((z) => z.channels));
	for (const l of m.scanLists ?? []) {
		if (!l.name) err("scanLists", l, "name", "no_name");
		if (nameBytes(l.name) > LIMITS.name) err("scanLists", l, "name", "too_long", { max: LIMITS.name });
		if (!l.channels.length) err("scanLists", l, "channels", "scan_empty");
		if (l.channels.length > SCAN_CHANNELS_MAX) err("scanLists", l, "channels", "too_many", { max: SCAN_CHANNELS_MAX, count: l.channels.length });
		for (const c of l.channels) if (typeof c === "number") err("scanLists", l, "channels", "scan_gone", { number: c });
		// W2WFP (w2wfp.md 18.3): the radio tunes a stop by its zone, so a channel no zone holds is passed over
		for (const c of l.channels) {
			if (typeof c !== "number" && !inZone.has(c)) {
				warn("scanLists", l, "channels", "scan_no_zone", { name: c.name });
			}
		}
		for (const [field, p] of [["p1", l.p1], ["p2", l.p2]]) {
			if (!p || p.kind === "none" || p.kind === undefined) continue;
			if (p.kind !== "channel") continue;	// the selected channel: whatever the radio is on
			if (!p.ch) err("scanLists", l, field, "scan_priority");
			else if (typeof p.ch === "number") err("scanLists", l, field, "scan_gone", { number: p.ch });
			else if (!l.channels.includes(p.ch)) err("scanLists", l, field, "scan_priority");
		}
	}
	for (const z of m.zones) {
	}
	validateFire(m, err, warn);	// N2UGS
	validateIdRanges(m, err, warn);	// N2UGS
	validateModes(m, err, warn, { features, large });
	if (!large && needsStore(m)) warn("general", null, null, "needs_store");
	return out;
}

// N2UGS: the keys the next save drops (the removed zone colors), not counted against the settings area
function fireEntries(m, entries) {
	return entries.filter((e) => !OLD_FIRE_KEYS.includes(e.key));
}

// W2WFP (docs/spec/w2wfp.md 4): the channels that hide the talkgroup in simple mode, a bitmap in the settings area
// (key 0x8006): bit n - 1 is channel n. Read into each channel's hideTg; written only when it changed, and removed when
// no channel hides it
export const W2_HIDE_TG = 0x8006;

export function decodeHideTg(m, b) {
	const v = getValue(decodeArea(b).entries, W2_HIDE_TG);
	for (const c of m.channels) {
		const i = c.number - 1;
		c.hideTg = !!v && i >= 0 && (i >> 3) < v.length && ((v[i >> 3] >> (i & 7)) & 1) === 1;
	}
}

function encodeHideTg(m, b) {
	const bits = new Uint8Array(LIMITS.channels / 8);	// (cut below)
	for (const c of m.channels) if (c.number && c.hideTg) bits[(c.number - 1) >> 3] |= 1 << ((c.number - 1) & 7);
	let n = bits.length;
	while (n > 0 && bits[n - 1] === 0) n--;
	const want = bits.slice(0, n);
	const area = decodeArea(b);
	const have = getValue(area.entries, W2_HIDE_TG);
	if ((have == null && n === 0) || (have != null && have.length === n && have.every((x, i) => x === want[i]))) return;
	if (area.state === "newer") return;
	const entries = dedupe(area.entries);
	putArea(b, n === 0 ? deleteValue(entries, W2_HIDE_TG) : setValue(entries, W2_HIDE_TG, want));
}
