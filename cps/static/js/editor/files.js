// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// Codeplug files for the editor: what a file holds and the image in it (a codeplug image, a radio backup bundle, the
// USB network codeplug.bin), and the draft the page keeps in the browser between visits. A file in another layout (a
// stock TYT-family codeplug, docs/spec/codeplug-stock-tyt.md, or a stock DM-32UV one, dm32-stock-codeplug.md) is
// converted, or reported as foreign.

import { isChirp } from "../codeplug/chirp.js?v=f5a563ba29";
import { isChirpImg } from "../codeplug/chirp_img.js?v=66f1a3a12e";
import { inApp } from "../flasher/phoneapp.js?v=fe2058ac57";
import { CodeplugImage, CODEPLUG_SPAN, IDDB_HEADER, isWide, TFTP_SIZE } from "../codeplug/image.js?v=366cf1638f";
import { recordSize, extent, convert, readHeader } from "../codeplug/iddb.js?v=05d11c802c";
import { openBundle, bundleFolder } from "../flasher/backup.js?v=ba30e07bca";
import { unzip } from "../flasher/zip.js?v=1a8b14e683";
import { equal, startsWith, toHex } from "../flasher/bytes.js?v=b13dcbcbc9";
import { classify } from "../codeplug/detect.js?v=40357bfc47";
import { importStock, STOCK, RDT_MD380 } from "../codeplug/stock_tyt.js?v=d6d276803b";
import { DM32_STOCK, importStock as importDm32 } from "../codeplug/stock_baofeng.js?v=b22b92d4c5";
import { empty, encode } from "../codeplug/model.js?v=0f65274942";
import { KEY_BASE, KEY_MAX, withoutSecrets } from "../codeplug/channelmodes.js?v=13b155988e";
import { COPY_SECTORS, imageToStore, isStore, SECTOR, storeToImage } from "../codeplug/cpstore.js?v=140b71eed6";
import { LIMITS } from "../codeplug/records.js?v=006aa153a2";
import { areaForWrite, decodeArea, putArea } from "../codeplug/kv.js?v=c63016a2a8";

// code: the editor.err.* text; params: what the file was, for the error report (never its contents)
export class FileError extends Error {
	constructor(code, params = undefined) {
		super(code);
		this.name = "FileError";
		this.code = code;
		if (params) this.params = params;
	}
}

// What an unknown file was, for the report: its type by extension, size and first 8 bytes (a format's signature),
// never its name
const extOf = (name) => (/\.([^./]{1,8})$/.exec(name || "")?.[1] || "").toLowerCase();
const fileFacts = (name, bytes, more = {}) => ({ ext: extOf(name), size: bytes.length, head: toHex(bytes.subarray(0, 8)), ...more });

// How far a dump must be kept so the DMR ID database in it stays whole
const idDbTop = extent;

export function imageFrom(bytes) {
	if (isStore(bytes)) return storeFile(bytes);
	const keep = Math.max(CODEPLUG_SPAN, Math.min(bytes.length, idDbTop(bytes)));
	return CodeplugImage.from(bytes.subarray(0, Math.min(bytes.length, keep)));
}

// sm00Z: a codeplug past the open-firmware layout's limits is saved as the radio's codeplug store (cpstore.js), one copy's
// whole room (2 MB), then the ID database's bytes when there is one
const STORE_ROOM = COPY_SECTORS * SECTOR;
function storeBytes(image) {
	const top = idDbTop(image.bytes), from = IDDB_HEADER[0];
	const out = new Uint8Array(STORE_ROOM + Math.max(0, top - from)).fill(0xFF);
	out.set(imageToStore(image));
	if (top > from) out.set(image.bytes.subarray(from, top), STORE_ROOM);
	return out;
}

function storeFile(bytes) {
	const image = storeToImage(bytes.subarray(0, STORE_ROOM)), db = bytes.subarray(STORE_ROOM);
	image.ensure(IDDB_HEADER[0] + db.length);
	image.bytes.set(db, IDDB_HEADER[0]);
	return image;
}

// sm00Z: the codeplug in a full backup of a radio that runs sm00Z: the whole data chip, where the codeplug store has two copies
// (the firmware's boards/dm32/board.c store_a, store_b) and the valid one with the higher number counts; a radio whose codeplug
// was never moved there has it in the open-firmware layout. null: neither
const CHIP_STORES = [0x280000, 0x480000], CHIP_IMAGE = 0x700000;
function chipCodeplug(chip) {
	const seq = (b) => new DataView(b.buffer, b.byteOffset).getUint32(8, true), old = chip.subarray(CHIP_IMAGE);
	const copies = CHIP_STORES.map((a) => chip.subarray(a, a + STORE_ROOM)).filter(isStore).sort((a, b) => seq(b) - seq(a));
	let why = null;
	for (const c of copies) {
		try {
			const image = storeToImage(c), from = IDDB_HEADER[0], top = Math.min(old.length, idDbTop(old));
			if (top > from) {	// the ID database stays in the open-firmware layout's place
				image.ensure(top);
				image.bytes.set(old.subarray(from, top), from);
			}
			return image;
		} catch (e) {
			if (!e.what) throw e;
			why ??= e;	// (the radio, too, uses the other copy then)
		}
	}
	if (why) throw new FileError(why.what === "newer" ? "store_newer" : "store_damaged", { size: chip.length, why: why.message });
	return old.length >= TFTP_SIZE && classify(old).layout === "openfw" ? imageFrom(old) : null;
}

// What a codeplug image or SPI flash dump holds, as openFile returns it:
//   {kind: "image", image, board}: the open-firmware layout, or blank
//   {kind: "converted", from, model, image, counts, notes, board}: a stock codeplug, converted. model is the editing
//     model (on a blank image), image its encoding; notes are {code, n} with qdmr.js's note codes
//   {kind: "foreign", format, board}: a layout the editor can't read ("tyt-uv380-rdt" or "unknown")
export function fromBytes(bytes, board = null, { offerStockAes = false } = {}) {
	const { layout } = classify(bytes);
	if (layout === "openfw" || layout === "blank") return { kind: "image", image: imageFrom(bytes), board };
	if (STOCK[layout] || layout === DM32_STOCK) {
		const model = empty();
		const { counts, notes, stockAes } = STOCK[layout] ? importStock(model, bytes, layout, { limits: LIMITS }) : importDm32(model, bytes, { offerStockAes, limits: LIMITS });
		return { kind: "converted", from: layout, model, image: encode(model), counts, notes, stockAes, board };
	}
	return { kind: "foreign", format: layout, board };
}

// {kind: "image" | "converted" | "foreign" | "yaml" | "csv" | "chirp" | "chirp-img" | "csv-set", ...} from a file the user picked (fromBytes
// for the first three)
export async function openFile(name, bytes) {
	if (startsWith(bytes, "PK\u0003\u0004")) {
		// a radio backup, or the editor's own .zip of CSV tables
		const entries = await unzip(bytes);
		if (bundleFolder(entries) === null) {
			const dec = new TextDecoder();
			const files = [...entries].filter(([n]) => /\.csv$/i.test(n)).map(([n, d]) => ({ name: n.replace(/^.*\//, ""), text: dec.decode(d) }));
			if (!files.length) throw new FileError("unknown_file", fileFacts(name, bytes, { entries: entries.size, types: [...new Set([...entries.keys()].map(extOf))].slice(0, 10) }));
			return { kind: "csv-set", files };
		}
		const { meta, parts } = await openBundle(bytes);
		const spi = parts.get("spi-flash");
		// an HR_C7000 radio's backup taken on its stock firmware: its data flash holds the stock codeplug
		const data = parts.get("c7000-data") || parts.get("c7000-data-start");
		if (!spi && data && meta?.firmware_now?.kind !== "rfoundry") {
			const f = fromBytes(data.data, meta?.radio?.board || null);
			if (f.kind === "converted") return f;
		}
		const chip = !spi && parts.get("c7000-data")?.data, own = chip && chipCodeplug(chip);
		if (own) return { kind: "image", image: own, board: meta?.radio?.board || null };
		// a firmware or calibration backup, or one whose radio keeps its channels elsewhere: the report names its parts
		if (!spi || spi.data.length < TFTP_SIZE) {
			throw new FileError("backup_no_codeplug", { board: meta?.radio?.board || null, parts: [...parts.keys()].slice(0, 10), spi: spi?.data.length ?? 0 });
		}
		return fromBytes(spi.data, meta?.radio?.board || null);
	}
	if (/\.ya?ml$/i.test(name)) return { kind: "yaml", text: new TextDecoder().decode(bytes) };
	if (/\.(csv|txt)$/i.test(name)) {
		const text = new TextDecoder().decode(bytes);
		return { kind: isChirp(text) ? "chirp" : "csv", text };
	}
	if (/\.img$/i.test(name) && isChirpImg(bytes)) return { kind: "chirp-img", bytes };
	if (isStore(bytes)) {
		try {
			return { kind: "image", image: storeFile(bytes), board: null };
		} catch (e) {
			if (e.what === "newer") throw new FileError("store_newer");
			throw e.what ? new FileError("store_damaged", fileFacts(name, bytes, { why: e.message })) : e;
		}
	}
	if (startsWith(bytes, "OutSecurityBin")) throw new FileError("firmware_not_codeplug");
	if (/\.data$/i.test(name)) {
		const f = fromBytes(bytes, null, { offerStockAes: true });
		if (f.kind === "converted" && f.from === DM32_STOCK) return f;
	}
	// a codeplug image (0x120000), the USB network codeplug.bin (0xAEE60), a whole data flash dump, or a TYT MD-380
	// CPS file or memory image
	if (bytes.length >= TFTP_SIZE) return fromBytes(bytes);
	if (bytes.length === RDT_MD380 || bytes.length === 0x40000) {
		const f = fromBytes(bytes);
		if (f.kind === "converted") return f;
	}
	throw new FileError("unknown_file", fileFacts(name, bytes));
}

// The bytes Save writes: the image up to the end of its ID database
export function saveBytes(image) {
	if (isWide(image.bytes)) return storeBytes(image);
	return image.bytes.subarray(0, Math.max(CODEPLUG_SPAN, idDbTop(image.bytes)));
}

// Browser drafts and support attachments omit secrets; the live model still has them for the radio write.
export function secretFreeBytes(image) {
	const copy = image.clone();
	withoutSecrets(copy.bytes);
	return saveBytes(copy);
}

// Imported keys need to follow their on-air IDs, not the ring slots a fresh file happened to use. Preserve the
// destination's unrelated keys and reject a conflicting ID before any write. The file isn't changed on a failure.
export function stockAesAreaForWrite(file, radio, base) {
	const entries = decodeArea(file).entries;
	const isAes = ({ key, value }) => key >= KEY_BASE && key < KEY_BASE + KEY_MAX &&
		value.length >= 5 && value[0] === 0xFF && value[1] === 0x25;
	const incoming = entries.filter(isAes);
	if (!incoming.length) {
		areaForWrite(file, radio, base);
		return null;
	}
	const existing = decodeArea(radio);
	if (existing.state === "newer") return { code: "radio_area" };
	const idOf = (e) => e.value[2] | (e.value[3] << 8);
	const current = existing.entries.filter(isAes);
	const add = [];
	for (const e of incoming) {
		const id = idOf(e);
		const matches = current.filter((k) => idOf(k) === id);
		if (matches.length > 1 || (matches.length && !equal(matches[0].value.subarray(5), e.value.subarray(5))))
			return { code: "radio_conflict", id };
		if (!matches.length) add.push(e);
	}
	const staged = file.slice();
	putArea(staged, entries.filter((e) => !isAes(e)));
	const prior = base?.slice();
	const priorArea = prior && decodeArea(prior);
	if (priorArea?.state === "valid") putArea(prior, priorArea.entries.filter((e) => !isAes(e)));
	areaForWrite(staged, radio, prior);
	const merged = decodeArea(staged).entries;
	for (const e of current) {
		const kept = merged.find((k) => k.key === e.key);
		if (!kept || !equal(kept.value, e.value)) return { code: "radio_conflict", id: idOf(e) };
	}
	const used = new Set(merged.map((e) => e.key));
	let slot = KEY_BASE;
	for (const e of add) {
		while (used.has(slot)) slot++;
		if (slot >= KEY_BASE + KEY_MAX) return { code: "radio_area" };
		merged.push({ ...e, key: slot++ });
	}
	putArea(staged, merged);
	file.set(staged);
	return null;
}

// A saved file's name without its extension: the codeplug's name and the local date and time, name-YYYY-MM-DD-HHMM, so
// saves taken over time sort and never collide. A name that already ends in one (a dated file, loaded again) gets
// the new one in its place
const DATED = /-\d{4}-\d{2}-\d{2}-\d{4}$/;
export function datedName(name, when = new Date()) {
	const p = (n) => String(n).padStart(2, "0");
	const stamp = `${when.getFullYear()}-${p(when.getMonth() + 1)}-${p(when.getDate())}-${p(when.getHours())}${p(when.getMinutes())}`;
	return `${(name || "codeplug").replace(DATED, "") || "codeplug"}-${stamp}`;
}

// codeplug.bin for the radio's TFTP server (USB network mode, docs/spec/tftp.md 5.2): the codeplug, and the ID database
// in its image layout when there is one, so one file carries both. The radio takes the database part only when the
// client announces the file's size, and only format N below the radio's openfw_end: a format C database goes in the
// file as format N, cut to end (an image address, iddbEnd) as a write to the radio would be
export function tftpBytes(image, end = Infinity) {
	if (isWide(image.bytes)) throw new FileError("tftp_too_big");
	let img = image;
	if (readHeader(img.bytes)?.format === "C") {
		img = image.clone();
		convert(img, "N", { end });
	}
	return img.bytes.slice(0, Math.max(TFTP_SIZE, idDbTop(img.bytes)));
}

export { recordSize };

// --- The draft: the working codeplug kept in this browser (IndexedDB), so a reload doesn't lose edits ---

const DB = "rfoundry-codeplug-editor", STORE = "draft";
// the Android app's practice mode keeps its own: practicing never replaces the codeplug being edited
const DRAFT = inApp && location.hash.startsWith("#sim") ? "practice" : "current";

function db() {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB, 1);
		req.onupgradeneeded = () => req.result.createObjectStore(STORE);
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

async function tx(mode, fn) {
	const d = await db();
	return new Promise((resolve, reject) => {
		const t = d.transaction(STORE, mode);
		const req = fn(t.objectStore(STORE));
		t.oncomplete = () => resolve(req?.result);
		t.onerror = () => reject(t.error);
	});
}

export async function saveDraft(draft) {
	try {
		await tx("readwrite", (s) => s.put(draft, DRAFT));
	} catch {
		// private window or storage blocked: the page works without a draft
	}
}

export async function loadDraft() {
	try {
		return (await tx("readonly", (s) => s.get(DRAFT))) || null;
	} catch {
		return null;
	}
}

export async function clearDraft() {
	try {
		await tx("readwrite", (s) => s.delete(DRAFT));
	} catch {
		// nothing kept
	}
}
