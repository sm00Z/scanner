// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// Copyright (c) 2026 The sm00Z Authors (receive only)
// The System Fusion (YSF, C4FM) mode module of the Codeplug Editor (docs/spec/ysf-codeplug.md): kind 6 on the
// channel-mode layer (channelmodes.js). The channel holds the DG-ID it hears; what only a transmitter uses (the DG-ID
// it sends, DN or VW) is kept as it is and has no field here.

import { u8, grow } from "./modebytes.js?v=8577fd6eb5";

export const YSF_KIND = 6, DGID_MAX = 99;
const dgid = (v) => (v >= 0 && v <= DGID_MAX ? v : 0);

export function decodeChan(b) {
	return { rxDgid: dgid(u8(b, 1)) };
}

export function encodeChan(p, prev = null) {
	const v = grow(prev, 3);
	v[1] = dgid(p.rxDgid);
	return v;
}

export const ysfKind = {
	id: YSF_KIND,
	feature: "YSF",
	systemType: null,
	contacts: false,
	ownFreqs: true,
	defaultTx: true,
	recordFields: [],
	flags: {},
	newParams: () => ({ rxDgid: 0 }),
	decode: decodeChan,
	encode: encodeChan,
	fields: () => [{ key: "rxDgid", label: "editor.ysf.rx_dgid", type: "int", min: 0, max: DGID_MAX, help: "editor.ysf.rx_dgid_help" }],
	validate() {},
};
