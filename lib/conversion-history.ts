"use client";

import { useSyncExternalStore } from "react";
import type { LinkMetadata, MusicItemType, MusicService, ServiceLink } from "@/lib/link-converter";

export interface ConversionResponse {
  kind: "conversion";
  type: MusicItemType;
  sourceService: MusicService;
  source: LinkMetadata;
  links: ServiceLink[];
  primary: ServiceLink | null;
  /** Universal landing page listing every service */
  pageUrl?: string;
}

export interface HistoryItem {
  timestamp: number;
  result: ConversionResponse;
}

// v2: multi-service result shape (old single-target entries are discarded)
const HISTORY_KEY = "linkConversionHistory.v2";
const HISTORY_LIMIT = 10;
const EMPTY: HistoryItem[] = [];

const listeners = new Set<() => void>();
let cache: HistoryItem[] | null = null;

function load(): HistoryItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return EMPTY;
    return parsed.filter(
      (item) => item && typeof item.timestamp === "number" && item.result?.source
    );
  } catch {
    return EMPTY;
  }
}

function read(): HistoryItem[] {
  cache ??= load();
  return cache;
}

function update(next: HistoryItem[]) {
  cache = next;
  try {
    if (next.length) localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    else localStorage.removeItem(HISTORY_KEY);
  } catch {
    // storage full/unavailable: history is best-effort
  }
  listeners.forEach((listener) => listener());
}

export function addToHistory(result: ConversionResponse) {
  update([{ timestamp: Date.now(), result }, ...read()].slice(0, HISTORY_LIMIT));
}

export function clearHistory() {
  update(EMPTY);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Recent conversions, stored only in this browser. */
export function useConversionHistory(): HistoryItem[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
