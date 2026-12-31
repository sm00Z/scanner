// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: a small Excel file (.xlsx), written and read: sheets of text cells. Written with the cells formatted as text, so a
// spreadsheet program leaves "10-4" alone (in a CSV file it becomes October 4)
import { zip, unzip } from "../flasher/zip.js?v=1a8b14e683";

const esc = (s) => String(s ?? "").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const unesc = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, x, d, n) => (n ? { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(x ? parseInt(x, 16) : Number(d))));
const col = (i) => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006", TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml";

// sheets: [{ name, rows: [[text]], widths: [characters], choices: { column: [text] } }]; the first row of each is bold
export async function writeXlsx(sheets) {
	const sheet = (s) => {
		const rows = s.rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => `<c r="${col(x)}${y + 1}" s="${y ? 1 : 2}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join("")}</row>`).join("");
		const cols = s.widths.map((w, x) => `<col min="${x + 1}" max="${x + 1}" width="${w}" style="1" customWidth="1"/>`).join("");
		const dv = Object.entries(s.choices ?? {}).map(([x, list]) => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${col(Number(x))}2:${col(Number(x))}500"><formula1>"${esc(list.join(","))}"</formula1></dataValidation>`);
		return `${HEAD}<worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows}</sheetData>${dv.length ? `<dataValidations count="${dv.length}">${dv.join("")}</dataValidations>` : ""}</worksheet>`;
	};
	const parts = [
		["[Content_Types].xml", `<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TYPE}.worksheet+xml"/>`).join("")}</Types>`],
		["_rels/.rels", `<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
		["xl/workbook.xml", `<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
		["xl/_rels/workbook.xml.rels", `<Relationships xmlns="${PKG}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
		["xl/styles.xml", `<styleSheet xmlns="${NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
		...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, null, s]),
	];
	return zip(parts.map(([name, xml, s]) => ({ name, data: s ? sheet(s) : HEAD + xml })));
}

export const isXlsx = (b) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4B && b[2] === 3 && b[3] === 4;

// The first sheet's rows, each cell as text (a number or a date as the number the file holds). Throws when it isn't one
export async function readXlsx(bytes) {
	const files = await unzip(bytes), dec = new TextDecoder();
	const text = (name) => (files.has(name) ? dec.decode(files.get(name)) : null);
	const book = text("xl/workbook.xml"), rels = text("xl/_rels/workbook.xml.rels");
	const attr = (tag, name) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag)?.slice(1).find((x) => x != null);
	const id = attr(/<(?:\w+:)?sheet\s[^>]*>/.exec(book ?? "")?.[0] ?? "", "(?:\\w+:)?id");
	const rel = [...(rels ?? "").matchAll(/<(?:\w+:)?Relationship\s[^>]*>/g)].map((m) => m[0]).find((r) => attr(r, "Id") === id);
	const target = rel && attr(rel, "Target");
	const xml = text(target ? (target.startsWith("/") ? target.slice(1) : `xl/${target}`) : "xl/worksheets/sheet1.xml");
	if (xml == null) throw new Error("no sheet");
	const run = (s) => [...s.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => unesc(m[1])).join("");
	const shared = [...(text("xl/sharedStrings.xml") ?? "").matchAll(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => run(m[1]));
	const rows = [];
	for (const r of xml.matchAll(/<(?:\w+:)?row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
		const at = Number(attr(r[1] ?? "", "r")) || rows.length + 1, row = [];
		if (at > 20000) break;
		for (const c of (r[2] ?? "").matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
			const ref = /^[A-Z]+/.exec(attr(c[1] ?? "", "r") ?? "")?.[0], type = attr(c[1] ?? "", "t"), body = c[2] ?? "";
			const x = ref ? [...ref].reduce((a, l) => a * 26 + l.charCodeAt(0) - 64, 0) - 1 : row.length;
			if (x > 200) continue;
			const v = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body)?.[1] ?? "";
			row[x] = type === "s" ? shared[Number(v)] ?? "" : type === "inlineStr" ? run(body) : unesc(v);
		}
		while (rows.length < at - 1) rows.push([]);
		rows[at - 1] = Array.from(row, (v) => v ?? "");
	}
	return rows;
}
