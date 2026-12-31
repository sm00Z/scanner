// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// What a firmware file picked by hand is: "sm00z", "other" (another project's firmware for this radio), "unknown" (may be
// firmware, but nothing says so), or null (certainly no firmware: a codeplug, an empty file, a zip, a text).

// Every known DM-32UV firmware starts by setting up the processor (C-SKY: mtcr rx, psr) in its first few instructions
const START = [0x00, 0xC0, 0x20, 0x64];

export function fileKind(image) {
	const head = image.subarray(0, 32);
	if (head.length < 32 || head.every((b) => b === 0xFF) || head.every((b) => b === 0) || (head[0] === 0x50 && head[1] === 0x4B) || head.every((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127))) return null;
	const text = new TextDecoder("latin1").decode(image);
	if (text.includes("sm00Z") && text.includes("scanner\0")) return "sm00z";
	if (["RadioFoundry", "OpenDigitalRadio", "WaveX"].some((x) => text.includes(x))) return "other";
	for (let i = 0; i + 4 <= head.length; i += 2) if (START.every((b, k) => head[i + k] === b)) return "other";
	return "unknown";
}
