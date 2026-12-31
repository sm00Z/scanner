// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// Whether the app's What's new page was opened for this version
const KEY = "sm00z-whatsnew";
export const releases = async () => (await (await fetch(new URL("../../../data/changes.json", import.meta.url))).json()).releases;
export const newest = async () => (await releases())[0];
export const newcomer = () => localStorage.getItem(KEY) === null;
export const seen = (rel) => localStorage.setItem(KEY, rel.id);
export const isNew = (rel) => localStorage.getItem(KEY) !== rel.id;
