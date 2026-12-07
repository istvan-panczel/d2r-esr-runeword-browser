/**
 * Share code of a planned item: `ESRI1-` + base64url of the item's UTF-8 JSON. The link form is
 * `/item-planner?item=<code>`; {@link decodePlannedItem} accepts the bare code or a pasted link.
 */
import { asPlannedItem, PLANNED_ITEM_VERSION, type PlannedItem } from '../model/plannedItem';

export const PLANNED_ITEM_CODE_PREFIX = 'ESRI1-';
/** Longest text decodePlannedItem looks at; a real item's code is well under 2 000 characters */
export const PLANNED_ITEM_CODE_MAX_LENGTH = 8000;

/**
 * Why a code does not load: `format` no item code at all (no `ESRI<n>-` prefix), `damaged` the prefix is there but the
 * rest cannot be read (cut off, mistyped, too long), `newer` a later code or item version, `invalid` it reads but the
 * item is not valid
 */
export type DecodeFailure = 'format' | 'damaged' | 'newer' | 'invalid';

export type DecodeResult = { ok: true; item: PlannedItem } | { ok: false; reason: DecodeFailure };

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array | undefined {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return undefined;
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  try {
    return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  } catch {
    return undefined;
  }
}

export function encodePlannedItem(item: PlannedItem): string {
  return PLANNED_ITEM_CODE_PREFIX + toBase64Url(new TextEncoder().encode(JSON.stringify(item)));
}

/** The link path of an item: `/item-planner?item=<code>` (the code is URL-safe as is). */
export function plannedItemLink(item: PlannedItem): string {
  return `/item-planner?item=${encodePlannedItem(item)}`;
}

/** The code inside a pasted link (`…?item=<code>`), or the trimmed text itself. */
function codeOf(text: string): string {
  const trimmed = text.trim();
  const match = /[?&]item=([^&#\s]*)/.exec(trimmed);
  if (match === null) return trimmed;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function decodePlannedItem(text: string): DecodeResult {
  const code = codeOf(text.slice(0, PLANNED_ITEM_CODE_MAX_LENGTH + 1));

  const prefix = /^ESRI(\d+)-/.exec(code);
  if (prefix === null) return { ok: false, reason: 'format' };
  if (Number(prefix[1]) > 1) return { ok: false, reason: 'newer' };
  if (!code.startsWith(PLANNED_ITEM_CODE_PREFIX)) return { ok: false, reason: 'format' };
  if (text.length > PLANNED_ITEM_CODE_MAX_LENGTH) return { ok: false, reason: 'damaged' };

  const bytes = fromBase64Url(code.slice(PLANNED_ITEM_CODE_PREFIX.length));
  if (bytes === undefined || bytes.length === 0) return { ok: false, reason: 'damaged' };
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, reason: 'damaged' };
  }

  if (payload !== null && typeof payload === 'object' && 'v' in payload) {
    const version = payload.v;
    if (typeof version === 'number' && version > PLANNED_ITEM_VERSION) return { ok: false, reason: 'newer' };
  }
  const item = asPlannedItem(payload);
  return item === undefined ? { ok: false, reason: 'invalid' } : { ok: true, item };
}
