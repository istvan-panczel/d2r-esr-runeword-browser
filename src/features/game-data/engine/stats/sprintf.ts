/**
 * Minimal printf for the game's description strings: `%d`, `%+d`, `%i`, `%s`, `%%`, positional `%0`–`%9` and `%.Nf`
 * (fixed decimals, as C printf writes them: ESR 3.3's bleed line "over %.2f seconds" reads "over 2.00 seconds").
 * `sprintfSeconds` at the end is the descfunc 26 writer (frames shown as seconds, ESR 3.4).
 * Numeric arguments may be a `{ min, max }` range, written like the ESR docs pages (prefixes.htm / suffixes.htm):
 * `%+d` → `+(10 to 20)`, `%d` → `(10 to 20)`, negative ranges `-(10 to 20)`.
 */

export interface Range {
  min: number;
  max: number;
}

export type SprintfArg = number | string | Range;

const TOKEN = /%(\+d|d|i|s|%|[0-9]|\.[0-9]f)/g;

export function isRange(value: SprintfArg): value is Range {
  return typeof value === 'object';
}

/** Rounds away float noise (0.1 + 0.2) but keeps real fractions such as 0.625 per level. */
function num(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/** A number or range without a forced sign: `(10 to 20)`; a range of two negatives reads `-(10 to 20)`. */
export function formatValue(value: Range | number): string {
  if (typeof value === 'number') return num(value);
  const lo = Math.min(value.min, value.max);
  const hi = Math.max(value.min, value.max);
  if (lo === hi) return num(lo);
  if (hi <= 0) return `-(${num(-hi)} to ${num(-lo)})`;
  return `(${num(lo)} to ${num(hi)})`;
}

/** Like `formatValue` with a `+` in front of non-negative values (`+10`, `+(10 to 20)`). */
export function formatSigned(value: Range | number): string {
  const text = formatValue(value);
  const lo = typeof value === 'number' ? value : Math.min(value.min, value.max);
  return lo >= 0 ? `+${text}` : text;
}

/** `%.2f`: a number or range with that many decimals ("2.00", "(1.50 to 2.00)") */
function fixed(value: Range | number, decimals: number): string {
  if (typeof value === 'number') return value.toFixed(decimals);
  const lo = Math.min(value.min, value.max);
  const hi = Math.max(value.min, value.max);
  return lo === hi ? lo.toFixed(decimals) : `(${lo.toFixed(decimals)} to ${hi.toFixed(decimals)})`;
}

function formatArg(arg: SprintfArg | undefined, signed: boolean): string {
  if (arg === undefined) return '';
  if (typeof arg === 'string') return arg;
  return signed ? formatSigned(arg) : formatValue(arg);
}

/** True when the string contains a printf token (as opposed to a bare label like "to Fire Skills"). */
export function hasFormat(format: string): boolean {
  return /%(\+d|d|i|s|[0-9]|\.[0-9]f)/.test(format);
}

export function sprintf(format: string, args: readonly SprintfArg[]): string {
  let next = 0;
  return format.replace(TOKEN, (_match, token: string) => {
    if (token === '%') return '%';
    if (/^[0-9]$/.test(token)) return formatArg(args[Number(token)], false);
    const arg = args.at(next++);
    if (token.endsWith('f') && arg !== undefined && typeof arg !== 'string') return fixed(arg, Number(token.slice(1, -1)));
    return formatArg(arg, token === '+d');
  });
}

// --- descfunc 26: frames shown as seconds ------------------------------------------------------------------------------

/** The game's frames per second ("25 frames = 1 second") */
const FRAMES_PER_SECOND = 25;

/** A placeholder of a descfunc 26 string: flags, width, precision, conversion (`%1$…` is the same placeholder numbered) */
const SECONDS_TOKEN = /%(?:1\$)?([-+ #0]*)(\d*)(?:\.(\d+))?([diuoxXfFeEgG])|%%/g;
const WHOLE_CONVERSIONS = 'diuoxX';

/**
 * Seconds as a placeholder writes them, without sign: `%d` and the other integer conversions give whole seconds with
 * the fraction dropped (62 frames → 2); `%f` and the other float conversions give exact seconds without trailing zeros
 * (`%.2f`: 50 frames → 2, 62 → 2.48, 63 → 2.52).
 */
function secondsDigits(frames: number, precision: string | undefined, conversion: string): string {
  const seconds = Math.abs(frames) / FRAMES_PER_SECOND;
  if (WHOLE_CONVERSIONS.includes(conversion)) return String(Math.trunc(seconds));
  const fixed = seconds.toFixed(precision === undefined ? 6 : Number(precision));
  return fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
}

/** One number with the placeholder's flags and width, as C printf places them (`+`, space, `0`, `-`) */
function secondsField(frames: number, flags: string, width: string, precision: string | undefined, conversion: string): string {
  const digits = secondsDigits(frames, precision, conversion);
  const sign = frames < 0 && Number(digits) !== 0 ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '';
  const size = width === '' ? 0 : Number(width);
  if (flags.includes('-')) return `${sign}${digits}`.padEnd(size);
  if (flags.includes('0')) return `${sign}${digits.padStart(size - sign.length, '0')}`;
  return `${sign}${digits}`.padStart(size);
}

/**
 * A descfunc 26 line (ESR 3.4, the descfunc-seconds plugin): the stat counts frames and the text shows seconds, the
 * number going where the string's placeholder is (`%%` is a percent sign, any other placeholder is copied as written).
 * A range shows both ends in seconds in this app's range notation, with one sign in front of it: `+(1 to 2.48)`, and
 * `-(1 to 2)` when both ends are negative; ends that read the same collapse to one number.
 */
export function sprintfSeconds(format: string, frames: Range | number): string {
  const range = typeof frames === 'number' ? { min: frames, max: frames } : frames;
  const lo = Math.min(range.min, range.max);
  const hi = Math.max(range.min, range.max);
  return format.replace(
    SECONDS_TOKEN,
    (match, flags: string | undefined, width: string | undefined, precision: string | undefined, conversion: string | undefined) => {
      if (match === '%%') return '%';
      if (conversion === undefined) return match;
      const digits = (value: number) => secondsDigits(value, precision, conversion);
      if (digits(lo) === digits(hi) && Math.sign(lo) === Math.sign(hi))
        return secondsField(hi, flags ?? '', width ?? '', precision, conversion);
      if (hi <= 0) return `-(${digits(hi)} to ${digits(lo)})`;
      const sign = lo >= 0 && (flags ?? '').includes('+') ? '+' : '';
      return `${sign}(${lo < 0 ? '-' : ''}${digits(lo)} to ${digits(hi)})`;
    }
  );
}

/** The number the first placeholder of a descfunc 26 string shows for a frame count (62 frames: 2 with `%d`, 2.48 with `%.2f`) */
export function secondsShown(format: string, frames: number): number {
  for (const match of format.matchAll(SECONDS_TOKEN)) {
    const conversion = match.at(4);
    if (conversion !== undefined) return Math.sign(frames) * Number(secondsDigits(frames, match.at(3), conversion));
  }
  return frames / FRAMES_PER_SECOND;
}
