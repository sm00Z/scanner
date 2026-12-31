// SPDX-License-Identifier: MIT AND ISC
/*
 * Copyright (C) 2010 mbelib Author
 * GPG Key ID: 0xEA5EFE2C (9E7A 5527 9CDC EBF7 BF1B  D772 4F98 E863 EA5E FE2C)
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND ISC DISCLAIMS ALL WARRANTIES WITH
 * REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
 * AND FITNESS.  IN NO EVENT SHALL ISC BE LIABLE FOR ANY SPECIAL, DIRECT,
 * INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
 * LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE
 * OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
 * PERFORMANCE OF THIS SOFTWARE.
 */
// Copyright (c) 2026 The RadioFoundry Authors
// Copyright (c) 2026 The sm00Z Authors
// P25 Phase 1 voice (the full-rate vocoder, 88 bits a frame) to sound, for the calls the radio recorded: the radio's own
// decoder (the firmware's core/mbe: imbe_dec.c, mbe_synth.c, mbe_dsp.c) in JavaScript, giving the same samples bit for bit
// (tools/check_calls.mjs compares them). A recorded frame has had its errors corrected or is marked lost, so the decoder's
// handling of a bad channel is left out. Reference: TIA-102.BABA

const BA_BITS = Uint8Array.of(
	10, 9, 9, 9, 9, 9, 9, 8, 8, 8, 8, 8, 8, 7, 7, 8, 7, 7, 7, 7, 7, 7, 7, 6, 6, 7, 6, 6, 6, 6, 7, 6, 6, 6, 5, 6, 6,
	6, 5, 5, 6, 6, 5, 5, 5, 6, 5, 5, 5, 5, 6, 5, 5, 4, 4, 6, 5, 5, 4, 4, 5, 5, 5, 4, 4, 5, 5, 4, 4, 4, 5, 4, 4, 4, 4,
	5, 4, 4, 4, 4, 5, 4, 4, 4, 3, 5, 4, 4, 3, 3, 5, 4, 4, 3, 3, 4, 4, 4, 3, 3, 4, 4, 4, 3, 3, 4, 4, 4, 3, 3, 4, 4, 3,
	3, 3, 4, 4, 3, 3, 3, 4, 3, 3, 3, 3, 4, 3, 3, 3, 3, 4, 3, 3, 3, 3, 4, 3, 3, 3, 3, 4, 3, 3, 3, 2, 4, 3, 3, 3, 2, 4,
	3, 3, 3, 2, 4, 3, 3, 3, 2, 4, 3, 3, 2, 2, 4, 3, 3, 2, 2, 4, 3, 3, 2, 2, 4, 3, 3, 2, 2, 4, 3, 3, 2, 2, 3, 3, 3, 2,
	2, 3, 3, 3, 2, 2, 3, 3, 3, 2, 2, 3, 3, 3, 2, 2, 3, 3, 3, 2, 2, 3, 3, 3, 2, 2, 3, 3, 2, 2, 2, 3, 3, 2, 2, 2, 3, 3,
	2, 2, 2, 3, 3, 2, 2, 2, 3, 3, 2, 2, 2);
const BA_STEP = Uint16Array.of(
	310, 402, 336, 290, 264, 620, 402, 672, 580, 528, 1240, 804, 672, 1160, 1056, 1240, 1608, 1344, 1160, 1056, 2480,
	1608, 1344, 2175, 1980, 2480, 3015, 2520, 2175, 1980, 2480, 3015, 2520, 2175, 3696, 4650, 3015, 2520, 4060, 3696,
	4650, 3015, 4704, 4060, 3696, 4650, 5628, 4704, 4060, 3696, 4650, 5628, 4704, 5800, 5280, 4650, 5628, 4704, 5800,
	5280, 8680, 5628, 4704, 5800, 5280, 8680, 5628, 6720, 5800, 5280, 8680, 8040, 6720, 6800, 5280, 8680, 8040, 6720,
	5800, 5280, 8680, 8040, 6720, 5800, 8580, 8680, 8040, 6720, 9425, 8580, 8680, 8040, 6720, 9425, 8580, 12400,
	8040, 6720, 9425, 8580, 12400, 8040, 6720, 9425, 8580, 12400, 8040, 6720, 9425, 8580, 12400, 8040, 10920, 9425,
	8580, 12400, 8040, 10920, 9425, 8580, 12400, 13065, 10920, 9425, 8580, 12400, 13065, 10920, 9425, 8580, 12400,
	13065, 10920, 9425, 8580, 12400, 13065, 10920, 9425, 8580, 12400, 13065, 10920, 9425, 11220, 12400, 13065, 10920,
	9425, 11220, 12400, 13065, 10920, 9425, 11220, 12400, 13065, 10920, 9425, 11220, 12400, 13065, 10920, 12325,
	11220, 12400, 13065, 10920, 12325, 11220, 12400, 13065, 10920, 12325, 11220, 12400, 13065, 10920, 12325, 11220,
	12400, 13065, 10920, 12325, 11220, 20150, 13065, 10920, 12325, 11220, 20150, 13065, 10920, 12325, 11220, 20150,
	13065, 10920, 12325, 11220, 20150, 13065, 10920, 12325, 11220, 20150, 13065, 10920, 12325, 11220, 20150, 13065,
	10920, 12325, 11220, 20150, 13065, 14280, 12325, 11220, 20150, 13065, 14280, 12325, 11220, 20150, 13065, 14280,
	12325, 11220, 20150, 13065, 14280, 12325, 11220, 20150, 13065, 14280, 12325, 11220);
const HOBA = Uint8Array.of(
	137, 151, 103, 149, 103, 69, 120, 86, 52, 119, 86, 52, 115, 87, 68, 67, 99, 87, 68, 51, 51, 102, 69, 52, 51, 35,
	85, 69, 68, 51, 50, 82, 84, 69, 51, 51, 34, 82, 84, 68, 51, 51, 50, 18, 69, 69, 52, 35, 35, 49, 18, 68, 69, 52,
	35, 50, 18, 35, 65, 68, 68, 35, 35, 50, 18, 34, 65, 67, 52, 52, 50, 34, 34, 33, 18, 52, 67, 51, 51, 50, 18, 34,
	33, 18, 52, 67, 51, 51, 50, 18, 34, 33, 17, 65, 51, 52, 51, 34, 35, 33, 18, 33, 18, 65, 35, 52, 50, 34, 35, 18,
	34, 17, 34, 17, 52, 66, 35, 35, 34, 35, 17, 34, 17, 18, 17, 51, 66, 35, 50, 34, 50, 18, 33, 17, 33, 17, 49, 35,
	50, 35, 50, 34, 49, 18, 33, 17, 33, 17, 49, 35, 50, 35, 50, 34, 33, 18, 33, 17, 33, 17, 17, 51, 34, 51, 34, 35,
	18, 34, 17, 18, 17, 33, 17, 1, 51, 34, 51, 34, 35, 17, 34, 17, 33, 17, 17, 18, 17, 49, 34, 50, 34, 50, 34, 17,
	34, 17, 33, 17, 17, 18, 17, 48, 34, 50, 34, 34, 35, 17, 33, 18, 17, 18, 17, 32, 17, 1, 35, 34, 49, 34, 18, 35,
	17, 33, 18, 17, 18, 17, 32, 17, 1, 35, 34, 49, 34, 34, 35, 17, 33, 17, 17, 18, 17, 32, 17, 17, 48, 34, 18, 35,
	34, 49, 18, 17, 18, 17, 33, 17, 17, 32, 17, 17, 48, 34, 18, 35, 34, 49, 18, 17, 34, 17, 1, 18, 17, 1, 18, 17, 0,
	35, 34, 49, 34, 17, 35, 17, 17, 34, 17, 1, 18, 17, 1, 18, 17, 0, 35, 18, 49, 34, 18, 49, 18, 17, 33, 18, 17, 32,
	17, 17, 32, 17, 1, 48, 34, 18, 49, 34, 18, 33, 18, 17, 33, 18, 17, 32, 17, 1, 32, 17, 1, 48, 34, 18, 49, 34, 18,
	33, 18, 17, 33, 17, 17, 32, 17, 1, 32, 17, 17, 0, 35, 18, 17, 35, 34, 17, 34, 17, 17, 18, 17, 1, 18, 17, 1, 32,
	17, 17, 0, 35, 18, 17, 35, 18, 17, 34, 17, 17, 34, 17, 1, 32, 17, 17, 0, 18, 17, 1, 48, 34, 17, 49, 34, 17, 33,
	18, 17, 17, 34, 17, 1, 32, 17, 17, 0, 18, 17, 1, 48, 34, 17, 49, 34, 17, 17, 34, 17, 17, 33, 18, 17, 0, 18, 17,
	1, 32, 17, 1, 0, 35, 18, 17, 49, 34, 17, 17, 34, 17, 17, 33, 18, 17, 0, 18, 17, 0, 32, 17, 1, 0, 35, 18, 17, 49,
	34, 17, 17, 34, 17, 17, 32, 18, 17, 0, 18, 17, 0, 32, 17, 17, 0, 48, 34, 17, 17, 35, 18, 17, 33, 18, 17, 1, 34,
	17, 1, 32, 17, 17, 0, 32, 17, 1, 0, 48, 34, 17, 17, 35, 17, 17, 33, 18, 17, 1, 34, 17, 1, 0, 18, 17, 1, 0, 18,
	17, 1, 0, 35, 17, 17, 49, 34, 17, 17, 34, 17, 17, 1, 34, 17, 1, 0, 18, 17, 1, 0, 18, 17, 1, 0, 35, 17, 17, 49,
	34, 17, 17, 33, 18, 17, 17, 32, 18, 17, 0, 32, 17, 17, 0, 32, 17, 1, 0, 48, 34, 17, 17, 48, 34, 17, 17, 32, 18,
	17, 17, 32, 18, 17, 0, 32, 17, 17, 0, 32, 17, 1, 0, 48, 34, 17, 17, 48, 34, 17, 17, 32, 18, 17, 17, 32, 18, 17,
	0, 32, 17, 1, 0, 32, 17, 17, 0, 0, 35, 18, 17, 1, 35, 18, 17, 1, 34, 17, 17, 1, 34, 17, 1, 0, 18, 17, 1, 0, 32,
	17, 1, 0, 0);
const B2 = Uint16Array.of(
	646, 1252, 1809, 2528, 3191, 3705, 4174, 4768, 5548, 6481, 7122, 7677, 8363, 9087, 10011, 10867, 11685, 12402,
	13154, 13879, 14553, 15308, 16106, 16953, 17699, 18364, 19039, 19667, 20245, 20966, 21797, 22546, 23158, 23678,
	24270, 24889, 25480, 26226, 26973, 27790, 28490, 29309, 29958, 30491, 31038, 31685, 32397, 33117, 33812, 34455,
	35095, 35793, 36533, 37223, 38014, 38765, 39517, 40283, 41052, 41827, 42889, 43987, 45567, 47906);
const QSTEP = Uint8Array.of(
	120, 85, 65, 40, 28, 15, 8, 4, 2, 1);
const SDEV = Uint16Array.of(
	307, 241, 207, 190, 179, 173, 165, 170, 170);
const SIN = Int16Array.of(
	0, 201, 402, 603, 804, 1005, 1206, 1407, 1608, 1809, 2009, 2210, 2410, 2611, 2811, 3012, 3212, 3412, 3612, 3811,
	4011, 4210, 4410, 4609, 4808, 5007, 5205, 5404, 5602, 5800, 5998, 6195, 6393, 6590, 6786, 6983, 7179, 7375, 7571,
	7767, 7962, 8157, 8351, 8545, 8739, 8933, 9126, 9319, 9512, 9704, 9896, 10087, 10278, 10469, 10659, 10849, 11039,
	11228, 11417, 11605, 11793, 11980, 12167, 12353, 12539, 12725, 12910, 13094, 13279, 13462, 13645, 13828, 14010,
	14191, 14372, 14553, 14732, 14912, 15090, 15269, 15446, 15623, 15800, 15976, 16151, 16325, 16499, 16673, 16846,
	17018, 17189, 17360, 17530, 17700, 17869, 18037, 18204, 18371, 18537, 18703, 18868, 19032, 19195, 19357, 19519,
	19680, 19841, 20000, 20159, 20317, 20475, 20631, 20787, 20942, 21096, 21250, 21403, 21554, 21705, 21856, 22005,
	22154, 22301, 22448, 22594, 22739, 22884, 23027, 23170, 23311, 23452, 23592, 23731, 23870, 24007, 24143, 24279,
	24413, 24547, 24680, 24811, 24942, 25072, 25201, 25329, 25456, 25582, 25708, 25832, 25955, 26077, 26198, 26319,
	26438, 26556, 26674, 26790, 26905, 27019, 27133, 27245, 27356, 27466, 27575, 27683, 27790, 27896, 28001, 28105,
	28208, 28310, 28411, 28510, 28609, 28706, 28803, 28898, 28992, 29085, 29177, 29268, 29358, 29447, 29534, 29621,
	29706, 29791, 29874, 29956, 30037, 30117, 30195, 30273, 30349, 30424, 30498, 30571, 30643, 30714, 30783, 30852,
	30919, 30985, 31050, 31113, 31176, 31237, 31297, 31356, 31414, 31470, 31526, 31580, 31633, 31685, 31736, 31785,
	31833, 31880, 31926, 31971, 32014, 32057, 32098, 32137, 32176, 32213, 32250, 32285, 32318, 32351, 32382, 32412,
	32441, 32469, 32495, 32521, 32545, 32567, 32589, 32609, 32628, 32646, 32663, 32678, 32692, 32705, 32717, 32728,
	32737, 32745, 32752, 32757, 32761, 32765, 32766, 32767);
const EXP2 = Uint16Array.of(
	16384, 16562, 16743, 16925, 17109, 17296, 17484, 17674, 17867, 18061, 18258, 18457, 18658, 18861, 19066, 19274,
	19484, 19696, 19911, 20127, 20347, 20568, 20792, 21019, 21247, 21479, 21713, 21949, 22188, 22430, 22674, 22921,
	23170, 23423, 23678, 23936, 24196, 24460, 24726, 24995, 25268, 25543, 25821, 26102, 26386, 26674, 26964, 27258,
	27554, 27855, 28158, 28464, 28774, 29088, 29405, 29725, 30048, 30376, 30706, 31041, 31379, 31720, 32066, 32415,
	32768);
const LOG2 = Uint16Array.of(
	0, 733, 1455, 2166, 2866, 3556, 4236, 4907, 5568, 6220, 6863, 7498, 8124, 8742, 9352, 9954, 10549, 11136, 11716,
	12289, 12855, 13415, 13968, 14514, 15055, 15589, 16117, 16639, 17156, 17667, 18173, 18673, 19168, 19658, 20143,
	20623, 21098, 21568, 22034, 22495, 22952, 23404, 23852, 24296, 24736, 25172, 25604, 26031, 26455, 26876, 27292,
	27705, 28114, 28520, 28922, 29321, 29717, 30109, 30498, 30884, 31267, 31647, 32024, 32397, 32768);

export const IMBE_BYTES = 11, IMBE_SAMPLES = 160;
const MAXL = 56, N = 160, SEG = 40, FFT = 256, REPEAT_MAX = 4;
const OUT_GAIN = 5751;

// --- Integer maths as the radio does it ---
const u32 = (x) => x >>> 0;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mulshr = (a, b, s) => {
	const p = a * b;
	return Math.abs(p) <= Number.MAX_SAFE_INTEGER ? Math.floor(p / 2 ** s) | 0 : Number(BigInt.asIntN(32, (BigInt(a) * BigInt(b)) >> BigInt(s)));
};
const q15 = (a, b) => Math.floor((a * b) / 32768) | 0;
const sinIdx = (i) => {
	const q = i & 255, v = SIN[i & 256 ? 256 - q : q];
	return i & 512 ? -v : v;
};
const cosIdx = (i) => sinIdx(i + 256);
const cos = (ph) => cosIdx(u32(ph + 0x200000) >>> 22);
const cosI = (ph) => {
	const i = ph >>> 22, c0 = sinIdx(i + 256), c1 = sinIdx(i + 257);
	return c0 + (Math.imul(c1 - c0, ph & 0x3FFFFF) >> 22);
};
const exp2 = (x) => {
	const ip = x >> 11, fr = x & 2047, i = fr >> 5, m = EXP2[i] + (((EXP2[i + 1] - EXP2[i]) * (fr & 31)) >> 5);
	return ip >= 30 ? 1 << 30 : ip >= 14 ? m << (ip - 14) : ip < -1 ? 0 : m >> (14 - ip);
};
// x: up to 2^64, a number (exact) or a BigInt
const log2 = (x) => {
	let up = 0;
	if (typeof x === "bigint") {
		while (x > 0xFFFFFFFFn) x >>= 1n, up++;
		x = Number(x);
	} else while (x > 0xFFFFFFFF) x = Math.floor(x / 2), up++;
	if (!x) return -(64 << 11);
	const e = 31 - Math.clz32(x), m = e >= 16 ? x >>> (e - 16) : x << (16 - e), fr = m & 0xFFFF, i = fr >> 10;
	return ((e + up) << 11) + ((LOG2[i] + (((LOG2[i + 1] - LOG2[i]) * (fr & 1023)) >> 10)) >> 4);
};
const rand = (r) => {
	r ^= r << 13;
	r ^= r >>> 17;
	return u32(r ^ (r << 5));
};

function cfft(z, inv) {
	for (let i = 1, j = 0; i < FFT; i++) {
		let bit = FFT >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j |= bit;
		if (i < j) for (let k = 0; k < 2; k++) {
			const t = z[2 * i + k];
			z[2 * i + k] = z[2 * j + k];
			z[2 * j + k] = t;
		}
	}
	const turn = (a, b, tr, ti) => {
		z[b] = z[a] - tr;
		z[b + 1] = z[a + 1] - ti;
		z[a] += tr;
		z[a + 1] += ti;
	};
	for (let len = 2, step = 512; len <= FFT; len <<= 1, step >>= 1) {
		const half = len >> 1;
		for (let i = 0; i < FFT; i += len) turn(2 * i, 2 * (i + half), z[2 * (i + half)], z[2 * (i + half) + 1]);
		if (half < 2) continue;
		for (let i = half >> 1; i < FFT; i += len) {
			const b = 2 * (i + half);
			turn(2 * i, b, inv ? -z[b + 1] : z[b + 1], inv ? z[b] : -z[b]);
		}
		for (let k = 1; k < half; k++) {
			if (2 * k === half) continue;
			const c = sinIdx(k * step + 256), s = inv ? sinIdx(k * step) : -sinIdx(k * step);
			for (let i = k; i < FFT; i += len) {
				const b = 2 * (i + half);
				turn(2 * i, b, q15(z[b], c) - q15(z[b + 1], s), q15(z[b], s) + q15(z[b + 1], c));
			}
		}
	}
}

function rfft(z) {
	cfft(z, false);
	const r = z[0], i = z[1];
	z[0] = r + i;
	z[1] = r - i;
	for (let k = 1; k <= FFT / 2; k++) {
		const p = 2 * k, q = 2 * (FFT - k);
		const sr = (z[p] + z[q]) >> 1, si = (z[p + 1] - z[q + 1]) >> 1, dr = (z[p] - z[q]) >> 1, di = (z[p + 1] + z[q + 1]) >> 1;
		const c = sinIdx(2 * k + 256), s = -sinIdx(2 * k);
		const er = q15(dr, c) - q15(di, s), ei = q15(dr, s) + q15(di, c);
		z[p] = sr + ei;
		z[p + 1] = si - er;
		if (p !== q) {
			z[q] = sr - ei;
			z[q + 1] = -si - er;
		}
	}
}

function irfft(z) {
	const x0 = z[0], xn = z[1];
	z[0] = x0 + xn;
	z[1] = x0 - xn;
	for (let k = 1; k <= FFT / 2; k++) {
		const p = 2 * k, q = 2 * (FFT - k);
		const sr = z[p] + z[q], si = z[p + 1] - z[q + 1], dr = z[p] - z[q], di = z[p + 1] + z[q + 1];
		const c = sinIdx(2 * k + 256), s = sinIdx(2 * k);
		const er = q15(dr, c) - q15(di, s), ei = q15(dr, s) + q15(di, c);
		z[p] = sr - ei;
		z[p + 1] = si + er;
		if (p !== q) {
			z[q] = sr + ei;
			z[q + 1] = -si + er;
		}
	}
	cfft(z, true);
}

// --- The spectral amplitudes' enhancement ---
function enhance(a, L, w0) {
	let amax = -32768, R0 = 0, R1 = 0;
	for (let l = 0; l < L; l++) amax = Math.max(amax, a[l]);
	for (let l = 0; l < L; l++) {
		const m = exp2(a[l] - amax + 12 * 2048), m2 = m * m;
		R0 += m2;
		R1 += mulshr(m2, cos(Math.imul(w0, l + 1)), 15);
	}
	const r0 = BigInt(R0), r1 = BigInt(R1), R00 = r0 * r0, D2 = R00 - r1 * r1;
	if (R0 <= 0 || D2 <= R00 >> 30n) return;
	const base = 24 * 2048 + 3262 - (log2(w0) - 32 * 2048 + 5430 + log2(R0) + log2(D2));
	const r0r1 = (r0 * r1) >> 15n, s2 = R00 + r1 * r1;
	let R0p = 0;
	const silent = Array.from({ length: L }, (_, l) => a[l] === -32768);
	for (let l = 0; l < L; l++) {
		if (silent[l]) continue;
		let lw = 0;
		if (8 * (l + 1) > L) {
			let num = s2 - 2n * r0r1 * BigInt(cos(Math.imul(w0, l + 1)));
			if (num < 1n) num = 1n;
			lw = clamp(((a[l] - amax) >> 1) + mulshr(log2(num) + base, 512, 11), -2048, 539);
		}
		a[l] = clamp(a[l] + lw, -32767, 32767);
		const m = exp2(a[l] - amax + 12 * 2048);
		R0p += m * m;
	}
	if (R0p <= 0) return;
	const lg = (log2(R0) - log2(R0p)) >> 1;
	for (let l = 0; l < L; l++) if (!silent[l]) a[l] = clamp(a[l] + lg, -32767, 32767);
}

const ampLin = (a) => Math.min(exp2(a + (4 << 11)), 1 << 20);
const shq = (v, qs) => (qs >= 4 ? v >> (qs - 4) : v << (4 - qs));
const JUMP = [[32767, 27968, 16383, 4798, 0], [0, 4799, 16384, 27969, 32767]];

function osc(acc, ph, inc, dinc, k) {
	ph = (ph + 0x200000) | 0;
	for (let j = 0, n = 0; j < N / SEG; j++) {
		let a = k[j] * 256;
		const da = mulshr((k[j + 1] - k[j]) * 256, 53687091, 31);
		for (const e = n + SEG; n < e; n++) {
			a += da;
			ph = (ph + inc) | 0;
			inc = (inc + dinc) | 0;
			acc[n] += q15(a >> 8, cosIdx(ph >>> 22));
		}
	}
}

const frameOf = () => ({ L: 0, w0: 0, a: new Int16Array(MAXL), v: new Uint8Array(MAXL), th: new Uint16Array(MAXL) });

export class ImbeDecoder {
	constructor() {
		// what the quantizer predicts from
		this.pl = 30;
		this.lg = new Int16Array(MAXL + 2);
		// the synthesis
		this.psi = 0;
		this.rng = 0x2545F491;
		this.tail = new Int16Array(N);
		this.dc = [0, 0];
		this.run = 0;
		this.last = null;
		this.prev = frameOf();
		this.prev.w0 = 0x04000000;
	}

	forget() {
		this.pl = 30;
		this.lg.fill(0);
	}

	// The frame's parameters: null for a pitch code that isn't used, "silence"
	unpack(f) {
		const bit = (i) => (f[i >> 3] >> (7 - (i & 7))) & 1;
		const b0 = (((f[0] >> 2) & 0x3F) << 2) | (bit(85) << 1) | bit(86);
		if (b0 >= 208) return b0 >= 216 && b0 <= 219 ? "silence" : null;
		const w0 = u32(Math.floor(0xFFFFFFFF / (2 * b0 + 79)) << 2), L = Math.floor((9254 * ((b0 + 40) >> 2)) / 10000), L9 = L - 9;
		const K = L < 37 ? Math.floor((L + 2) / 3) : 12, nb = new Uint8Array(MAXL + 2), val = new Uint16Array(MAXL + 2);
		for (let m = 0; m < 5; m++) nb[3 + m] = BA_BITS[L9 * 5 + m];
		for (let b = 8, off = (L9 * (L9 + 5)) / 2; b <= L + 1; b++, off++) nb[b] = (HOBA[off >> 1] >> ((off & 1) * 4)) & 15;
		let at = 6, n = 0;
		const take = (b, pos) => (val[b] |= bit(at++) << pos);
		take(2, 5), take(2, 4), take(2, 3);
		for (let pos = 9; pos >= 0; pos--) for (let b = 3; b <= L + 1; b++) {
			if (nb[b] <= pos) continue;
			take(b, pos);
			if (++n === 39) {
				for (let k = K - 1; k >= 0; k--) take(1, k);
				take(2, 2), take(2, 1);
			}
		}
		take(2, 0);
		const p = { L, w0, a: new Int16Array(MAXL), v: new Uint8Array(MAXL) };
		for (let l = 0; l < L; l++) p.v[l] = (val[1] >> Math.max(0, K - 1 - Math.floor(l / 3))) & 1;
		const G = [0, (B2[val[2]] - 3 * 4096) * 16], R = [0], T = [0];
		for (let m = 2; m <= 6; m++) G[m] = mulshr((2 * val[m + 1] - (1 << BA_BITS[L9 * 5 + m - 2]) + 1) * BA_STEP[L9 * 5 + m - 2], 21475, 16);
		for (let i = 1; i <= 6; i++) {
			let sm = 0;
			for (let m = 1; m <= 6; m++) sm += (m === 1 ? 1 : 2) * mulshr(G[m], cosI(u32(Math.imul(178956971, (m - 1) * (2 * i - 1)))), 15);
			R[i] = sm;
		}
		for (let i = 1, e = 0; i <= 6; i++) {
			const J = Math.floor(L / 6) + (i > 6 - (L % 6) ? 1 : 0), C = [0, R[i]], unit = Math.floor((1 << 30) / J);
			for (let k = 2; k <= J; k++, e++) {
				const bits = nb[8 + e];
				C[k] = bits ? mulshr((2 * val[8 + e] - (1 << bits) + 1) * QSTEP[bits - 1] * SDEV[k - 2], 21475, 16) : 0;
			}
			for (let j = 1; j <= J; j++) {
				let sm = 0;
				for (let k = 1; k <= J; k++) sm += (k === 1 ? 1 : 2) * mulshr(C[k], cosI(u32(Math.imul(unit, (k - 1) * (2 * j - 1)))), 15);
				T.push(sm);
			}
		}
		// what the last frame predicts
		const rho = L <= 15 ? 13107 : L <= 24 ? Math.floor(((30 * L - 50) * 32768 + 500) / 1000) : 22938;
		for (let l = this.pl + 1; l <= L; l++) this.lg[l] = this.lg[this.pl];
		const rcp = Math.floor((1 << 30) / L), ya = [0];
		let rem = 0, ik = 0, sum = 0;
		for (let l = 1; l <= L; l++) {
			rem += this.pl;
			while (rem >= L) rem -= L, ik++;
			const p0 = this.lg[ik], p1 = this.lg[ik + 1];
			ya[l] = p0 * 32 + mulshr((p1 - p0) * 32, mulshr(rem, rcp, 15), 15);
			sum += ya[l];
		}
		const S = mulshr(mulshr(sum, rho, 15), rcp, 30);
		for (let l = 1; l <= L; l++) p.a[l - 1] = clamp((T[l] + mulshr(ya[l], rho, 15) - S + 16) >> 5, -32767, 32767);
		this.pl = L;
		this.lg[0] = 0;
		for (let l = 1; l <= L; l++) this.lg[l] = p.a[l - 1];
		return p;
	}

	// One frame of 20 ms: its 11 bytes, or null for a lost one, to 160 samples at 8 kHz
	frame(bytes) {
		const p = bytes ? this.unpack(bytes) : null;
		if (p === "silence") {
			this.forget();
			this.run = 0;
			this.last = { L: 0 };
			return this.synth(this.still());
		}
		if (p) {
			const { a, L } = p;
			enhance(a, L, p.w0);
			let am = 0;
			for (let l = 0; l < L; l++) am += exp2(clamp(a[l] + 4 * 2048, -32768, 24 * 2048));
			am = u32(am);
			if (20480 * 16 <= am) {
				const lg = log2(20480 * 16) - log2(am);
				for (let l = 0; l < L; l++) a[l] = clamp(a[l] + lg, -32767, 32767);
			}
			for (let l = 0; l < L; l++) a[l] = clamp(a[l] + OUT_GAIN, -32767, 32767);
			this.run = 0;
			this.last = p;
			return this.synth(this.phased(p));
		}
		if (this.run <= REPEAT_MAX) this.run++;
		const again = this.last && this.run <= REPEAT_MAX && this.last.L > 0 ? this.phased(this.last) : this.still();
		if (this.run > REPEAT_MAX) this.forget();
		return this.synth(again);
	}

	still() {
		const f = frameOf();
		f.w0 = this.prev.w0;
		return f;
	}

	phased(p) {
		const f = { L: p.L, w0: clamp(p.w0, 0x00400000, 0x1FFFFFFF), a: p.a.slice(), v: p.v.slice(), th: new Uint16Array(MAXL) };
		let uv = 0, r = rand(u32((this.rng ^ 0x5BD1E995) | 1));
		for (let l = 0; l < f.L; l++) uv += f.v[l] !== 1 ? 1 : 0;
		for (let l = 1; l <= f.L; l++) {
			r = rand(r);
			f.th[l - 1] = 4 * l <= f.L ? 0 : Math.trunc(((r >> 16) * uv) / f.L);
		}
		return f;
	}

	synth(f) {
		const p = this.prev, L0 = p.L, L1 = f.L, W0 = p.w0, W1 = f.w0, buf = new Int32Array(2 * FFT), acc = new Int32Array(N);
		let qs = 0;
		this.rng = u32(this.rng + 0x9E3779B9);
		let r = rand(rand(u32(this.rng | 1))), lmax = -32768, any = false;
		for (let l = 0; l < L1; l++) if (f.v[l] !== 1) any = true, lmax = Math.max(lmax, f.a[l]);
		if (any) {
			const bwq = W1 >>> 8, edge = (l) => Math.min(FFT, Math.floor(((2 * l + 1) * bwq + 65535) / 65536));
			let done = 1;
			const blank = (to) => { for (; done < to; done++) buf[2 * done] = buf[2 * done + 1] = 0; };
			qs = clamp((15 * 2048 - (lmax + 1751)) >> 11, 0, 12);
			for (let n = 0; n < N; n++) {
				const w = Math.min(32767, (32768 - cosI(n * 13421773)) >> 1);
				r = rand(r);
				buf[n] = ((r >> 20) * w) >> 15;
				r = rand(r);
				buf[2 * N - 1 - n] = ((r >> 20) * w) >> 15;
			}
			rfft(buf);
			buf[0] = buf[1] = 0;
			for (let l = 1; l <= L1; l++) {
				const hi = edge(l), lo = Math.max(1, Math.floor(((2 * l - 1) * bwq + 65535) / 65536));
				if (f.v[l - 1] === 1) {
					blank(hi);
					continue;
				}
				if (hi <= lo) continue;
				const wide = log2(hi - lo), la = f.a[l - 1] + 1751 - (wide >> 1) - 1024 + (qs << 11);
				let e = 0;
				blank(lo);
				for (let b = 2 * lo; b < 2 * hi; b++) e += buf[b] * buf[b];
				const g = exp2(clamp(la - 2144 - ((log2(e + 1) - wide) >> 1) + 15 * 2048, 0, 30 * 2048));
				for (let b = 2 * lo; b < 2 * hi; b++) buf[b] = mulshr(buf[b], g, 15);
				done = hi;
			}
			blank(FFT);
			irfft(buf);
		}
		for (let n = 0; n < N; n++) {
			acc[n] = shq(buf[n], qs) + this.tail[n] * 16;
			this.tail[n] = clamp((shq(buf[N + n], qs) + 8) >> 4, -32768, 32767);
		}
		const D = (W1 - W0) | 0;
		if (L0 > 0 && L1 > 0 && Math.abs(D) < Math.floor(W1 / 10)) {
			const dd = Math.trunc(D / N);
			for (let l = 1; l <= Math.max(L0, L1); l++) {
				const h0 = l <= L0 && p.v[l - 1] === 1, h1 = l <= L1 && f.v[l - 1] === 1, k = [];
				if (!h0 && !h1) continue;
				const A0 = h0 ? ampLin(p.a[l - 1]) : 0, A1 = h1 ? ampLin(f.a[l - 1]) : 0;
				for (let j = 0; j <= 4; j++) k[j] = h0 && h1 ? A0 + Math.trunc(((A1 - A0) * j) / 4) : Math.trunc(h1 ? (A1 * j) / 4 : (A0 * (4 - j)) / 4);
				const th0 = (l <= L0 ? p.th[l - 1] : f.th[l - 1]) << 16, th1 = l <= L1 ? f.th[l - 1] << 16 : th0;
				const dinc = Math.imul(l, dd), inc = (Math.imul(l, W0) + Math.trunc(((th1 - th0) | 0) / N)) | 0;
				osc(acc, (Math.imul(l, this.psi) + th0) | 0, (inc + dinc) | 0, dinc, k);
			}
			this.psi = u32(this.psi + Math.imul(W0, N) + mulshr(D, N + 1, 1));
		} else {
			const end = u32(this.psi + Math.imul(W0, N / 2) + Math.imul(W1, N / 2));
			for (const [pass, q] of [p, f].entries()) {
				const W = pass ? W1 : W0, from = pass ? (end - Math.imul(W, N)) | 0 : this.psi;
				for (let l = 1; l <= q.L; l++) {
					if (q.v[l - 1] !== 1) continue;
					const A = ampLin(q.a[l - 1]);
					osc(acc, (Math.imul(l, from) + (q.th[l - 1] << 16)) | 0, Math.imul(l, W), 0, JUMP[pass].map((x) => mulshr(A, x, 15)));
				}
			}
			this.psi = end;
		}
		const pcm = new Int16Array(N);
		let [x1, y1] = this.dc;
		for (let n = 0; n < N; n++) {
			const x = clamp(acc[n], -(1 << 20), 1 << 20);
			y1 = ((x - x1) * 256 + y1 - (y1 >> 7)) | 0;
			x1 = x;
			pcm[n] = clamp((y1 + 2048) >> 12, -32768, 32767);
		}
		this.dc = [x1, y1];
		this.prev = f;
		return pcm;
	}
}
