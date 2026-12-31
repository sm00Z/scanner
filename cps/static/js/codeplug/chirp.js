// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// CHIRP's CSV channel list (Location, Name, Frequency, Duplex, Offset, Tone, ...) into the editing model (model.js).
// sm00Z: an import adds the channels in a mode the scanner receives, receive only, in a zone of their own; nothing is
// replaced, and a channel already there is skipped.
// The notes count skipped rows. The column layout is the one CHIRP's documentation shows for
// its CSV files, not CHIRP's source.

import { parse } from "./csv.js?v=04d767acd6";
import { listenBand, newChannel, numberAll } from "./model.js?v=0f65274942";
import { setKind, syncModes } from "./channelmodes.js?v=13b155988e";
import { NAC_ANY } from "./mode_p25.js?v=5e84355141";
import { LIMITS } from "./records.js?v=006aa153a2";
import { parseTone } from "./fields.js?v=33f6aa5be1";

export class ChirpError extends Error {
	constructor(code, params = {}) {
		super(code);
		this.code = code;
		this.params = params;
	}
}

// CHIRP's names of the modes, and the channel kind of each (modes.js; 0: a plain FM or DMR channel). DV is D-STAR, DN
// System Fusion. WFM comes in only on the broadcast band
const KINDS_OF = { FM: 0, NFM: 0, DMR: 0, P25: 2, AM: 5, NAM: 5, DN: 6, M17: 7, DV: 9 };

const REQUIRED = ["location", "name", "frequency", "duplex", "offset", "tone", "mode"];

// True when the file's header row is CHIRP's: the Codeplug Editor's Open File uses it to pick this importer
export function isChirp(text) {
	const head = (parse(text)[0] || []).map((h) => h.trim().toLowerCase());
	return REQUIRED.every((k) => head.includes(k));
}

const mhz = (s) => {
	const v = Number(String(s ?? "").trim());
	return Number.isFinite(v) && v > 0 ? Math.round(v * 1e5) * 10 : null;
};

// The radio's TX and RX tones for a row: CHIRP's Tone column says which of its tone columns apply. null if a tone
// the radio can't hold
function tones(r, note) {
	const ctcss = (k) => parseTone(Number(r[k]).toFixed(1));
	// CHIRP marks a reversed DCS polarity R, the model I
	const code = (k, pol) => parseTone(`D${String(r[k] ?? "").trim().padStart(3, "0")}${pol === "R" ? "I" : pol}`);
	const polarity = (r.dtcspolarity || "NN").toUpperCase().padEnd(2, "N");
	const mode = (r.tone || "").trim();
	const cross = (r.crossmode || "").trim();
	let tx = "", rx = "";
	if (mode === "Tone") tx = ctcss("rtonefreq");
	else if (mode === "TSQL") tx = rx = ctcss("ctonefreq");
	else if (mode === "DTCS") {
		tx = code("dtcscode", polarity[0]);
		rx = code("dtcscode", polarity[1]);
	} else if (mode === "Cross") {
		// "Tone->DTCS": the first is sent, the second is needed to hear
		const [a, b] = cross.split("->");
		const one = (x, tonekey, codekey, pol) => (x === "Tone" ? ctcss(tonekey) : x === "DTCS" ? code(codekey, pol) : "");
		tx = one(a, "rtonefreq", "dtcscode", polarity[0]);
		rx = one(b, "ctonefreq", r.rxdtcscode ? "rxdtcscode" : "dtcscode", polarity[1]);
	} else if (mode) {
		note("bad_tone");	// DTCS-R and TSQL-R (reverse tone squelch) among them
	}
	if (tx === null || rx === null) {
		note("bad_tone");
		return { tx: "", rx: "" };
	}
	return { tx, rx };
}

// Add the supported channels to m, in zones named zoneName. Returns {counts: {channels, zones}, notes}.
// A row that ends before the Mode column, or has a line break in a cell (a quote never closed takes in the rest of the
// file), is counted as unreadable rather than taken for a channel in another mode
export function importChirp(m, textIn, zoneName = "CHIRP") {
	const rows = parse(textIn);
	const head = (rows[0] || []).map((h) => h.trim().toLowerCase());
	if (!REQUIRED.every((k) => head.includes(k))) throw new ChirpError("not_chirp");
	const modeAt = head.indexOf("mode");
	const notes = new Map();
	const good = rows.slice(1).filter((cells) => {
		if (cells.length > modeAt && !cells.some((c) => /[\r\n]/.test(c))) return true;
		notes.set("unreadable", (notes.get("unreadable") || 0) + 1);
		return false;
	});
	return importRows(m, good.map((cells) => Object.fromEntries(head.map((h, i) => [h, (cells[i] ?? "").trim()]))), zoneName, notes);
}

// The same for rows already split into CHIRP's columns (lower case keys), as the image reader makes them. A row can
// carry the radio's tones directly as _tx and _rx
export function importRows(m, rows, zoneName = "CHIRP", notes = new Map()) {
	const note = (code, n = 1) => notes.set(code, (notes.get(code) || 0) + n);
	const made = [];
	for (const r of rows) {
		if (!r.frequency && !r.name) continue;
		const mode = (r.mode || "").toUpperCase();
		const rxHz = mhz(r.frequency);
		if (!rxHz) {
			note("bad_frequency");
			continue;
		}
		// The codeplug stores air band AM as receive-only FM. The receiver chooses AM by frequency.
		const air = listenBand(rxHz) === "air";
		const kind = air && mode === "AM" ? 0 : KINDS_OF[mode] ?? (mode === "WFM" && listenBand(rxHz) === "bcast" ? 0 : null);
		if (kind === null) {
			note("mode");
			continue;
		}
		// the repeater's input is kept as the channel's TX frequency, though this radio never transmits; one that can't
		// be read is left out
		let txHz = rxHz;
		if (!air && (r.duplex === "+" || r.duplex === "-" || r.duplex === "split")) {
			// split: the offset column holds the transmit frequency
			const off = mhz(r.offset);
			const tx = off === null ? null : r.duplex === "split" ? off : r.duplex === "+" ? rxHz + off : rxHz - off;
			if (tx > 0) txHz = tx;
		}
		const dmr = mode === "DMR";
		const t = air || kind || dmr ? { tx: "", rx: "" } : r._tx !== undefined ? { tx: r._tx, rx: r._rx } : tones(r, note);
		let name = r.name || `${(rxHz / 1e6).toFixed(4)}`;
		if (name.length > LIMITS.name) {
			name = name.slice(0, LIMITS.name);
			note("shortened");
		}
		if (m.channels.some((c) => c.name === name && c.rxHz === rxHz && (c.kind || 0) === kind && (kind || (c.mode === "dmr") === dmr) && (kind || dmr || c.rxTone === t.rx))) {
			note("duplicate");
			continue;
		}
		// CHIRP's list has no color code: a DMR channel hears every call, whatever its color code. P25 the same with any NAC
		const c = newChannel({ name, rxHz, txHz, mode: dmr ? "dmr" : "fm", hearAll: dmr, rxTone: t.rx, txTone: t.tx, bw: mode === "NFM" || dmr || kind ? 12.5 : 25, rxOnly: true, allSkip: r.skip === "S" });
		if (kind) setKind(m, c, kind);
		if (kind === 2) c.params = { ...c.params, rxNac: NAC_ANY };
		made.push(c);
	}
	// Nothing to bring in: the codeplug stays as it is
	if (!made.length) throw new ChirpError("empty", { notes: [...notes].map(([code, n]) => ({ code, n })) });
	const room = LIMITS.channels - m.channels.length;
	if (made.length > room) {
		note("too_many_channels", made.length - Math.max(0, room));
		made.length = Math.max(0, room);
		if (!made.length) throw new ChirpError("full");
	}
	m.channels.push(...made);
	syncModes(m);
	numberAll(m);
	// In file order, 80 channels to a zone: "name", then "name 2", ... past the names already taken
	const zones = [], taken = new Set(m.zones.map((z) => z.name));
	for (let i = 0, n = 1; i < made.length; i += LIMITS.zoneChannels) {
		if (m.zones.length >= LIMITS.zones) {
			note("too_many_zones");
			break;
		}
		let name;
		do {
			const suffix = n > 1 ? ` ${n}` : "";
			name = zoneName.slice(0, LIMITS.name - suffix.length).trim() + suffix;
			n++;
		} while (taken.has(name));
		taken.add(name);
		const z = { name, channels: made.slice(i, i + LIMITS.zoneChannels), slot: null };
		m.zones.push(z);
		zones.push(z);
	}
	return { counts: { channels: made.length, zones: zones.length }, notes: [...notes].map(([code, n]) => ({ code, n })) };
}

// --- Export ---

const HEAD = ["Location", "Name", "Frequency", "Duplex", "Offset", "Tone", "rToneFreq", "cToneFreq", "DtcsCode", "DtcsPolarity",
	"RxDtcsCode", "CrossMode", "Mode", "TStep", "Skip", "Power", "Comment"];
const mhzText = (hz) => (hz / 1e6).toFixed(6);

// CHIRP's tone columns for a channel's two tones
function toneColumns(c) {
	const dcs = (t) => t.startsWith("D");
	const tx = c.txTone, rx = c.rxTone;
	const out = { Tone: "", rToneFreq: "88.5", cToneFreq: "88.5", DtcsCode: "023", DtcsPolarity: "NN", RxDtcsCode: "023", CrossMode: "Tone->Tone" };
	const code = (t) => t.slice(1, 4);
	if (!tx && !rx) return out;
	if (tx && !dcs(tx) && !rx) return { ...out, Tone: "Tone", rToneFreq: tx };
	if (tx && !dcs(tx) && tx === rx) return { ...out, Tone: "TSQL", rToneFreq: tx, cToneFreq: tx };
	if (tx && rx && dcs(tx) && code(tx) === code(rx)) {
		return { ...out, Tone: "DTCS", DtcsCode: code(tx), RxDtcsCode: code(tx), DtcsPolarity: (tx.endsWith("I") ? "R" : "N") + (rx.endsWith("I") ? "R" : "N") };
	}
	// anything else is a cross mode: what is sent, then what is needed to hear
	const kind = (t) => (!t ? "" : dcs(t) ? "DTCS" : "Tone");
	return {
		...out, Tone: "Cross", CrossMode: `${kind(tx)}->${kind(rx)}`,
		rToneFreq: tx && !dcs(tx) ? tx : out.rToneFreq, cToneFreq: rx && !dcs(rx) ? rx : out.cToneFreq,
		DtcsCode: tx && dcs(tx) ? code(tx) : rx && dcs(rx) ? code(rx) : out.DtcsCode,
		RxDtcsCode: rx && dcs(rx) ? code(rx) : out.RxDtcsCode,
		DtcsPolarity: (tx.endsWith("I") ? "R" : "N") + (rx.endsWith("I") ? "R" : "N"),
	};
}

// CHIRP CSV for the analog channels: {text, notes}, the air band's as AM. A receive-only channel, as every one of a scanner's,
// is written with transmitting off
export function exportChirp(m) {
	const notes = new Map();
	const rows = [HEAD];
	for (const c of m.channels) {
		if (c.mode !== "fm" || c.kind) {
			notes.set("dmr", (notes.get("dmr") || 0) + 1);
			continue;
		}
		const air = listenBand(c.rxHz) === "air";
		const mode = air ? "AM" : c.bw === 25 ? "FM" : "NFM";
		const diff = air ? 0 : c.txHz - c.rxHz;
		const duplex = diff === 0 ? "" : Math.abs(diff) < 1e8 ? (diff > 0 ? "+" : "-") : "split";
		const t = toneColumns(air ? { txTone: "", rxTone: "" } : c);
		rows.push([c.number, c.name, mhzText(c.rxHz), air || c.rxOnly ? "off" : duplex, duplex === "split" ? mhzText(c.txHz) : mhzText(Math.abs(diff)),
			t.Tone, t.rToneFreq, t.cToneFreq, t.DtcsCode, t.DtcsPolarity, t.RxDtcsCode, t.CrossMode, mode, "5.00",
			c.allSkip ? "S" : "", "", ""]);
	}
	const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
	return { text: rows.map((r) => r.map(q).join(",")).join("\r\n") + "\r\n", notes: [...notes].map(([code, n]) => ({ code, n })) };
}
