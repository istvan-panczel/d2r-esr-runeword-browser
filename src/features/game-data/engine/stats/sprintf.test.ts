import { describe, it, expect } from 'vitest';
import { formatSigned, formatValue, hasFormat, secondsShown, sprintf, sprintfSeconds } from './sprintf.ts';

describe('sprintf', () => {
  it('formats %d, %+d, %i, %s and %%', () => {
    expect(sprintf('%+d to Strength', [15])).toBe('+15 to Strength');
    expect(sprintf('%+d to Strength', [-5])).toBe('-5 to Strength');
    expect(sprintf('%d%% Chance to Cast Level %d %s on Striking', [10, 5, 'Nova'])).toBe('10% Chance to Cast Level 5 Nova on Striking');
    expect(sprintf('Socketed (%i)', [4])).toBe('Socketed (4)');
    expect(sprintf('Fire Resist %+d%%', [30])).toBe('Fire Resist +30%');
  });

  it('formats positional %0..%9', () => {
    expect(sprintf('%0%% Reanimate as: %1', [25, 'Zombie'])).toBe('25% Reanimate as: Zombie');
    expect(sprintf('%1 before %0', ['a', 'b'])).toBe('b before a');
  });

  it('formats ranges like the docs: +(10 to 20), (10 to 20)%, -(10 to 20)', () => {
    expect(sprintf('%+d to Life', [{ min: 10, max: 20 }])).toBe('+(10 to 20) to Life');
    expect(sprintf('%d%% Target Defense', [{ min: 10, max: 20 }])).toBe('(10 to 20)% Target Defense');
    expect(sprintf('%+d to Life', [{ min: -20, max: -10 }])).toBe('-(10 to 20) to Life');
    expect(sprintf('%d to Life', [{ min: -20, max: -10 }])).toBe('-(10 to 20) to Life');
    expect(sprintf('%+d to Life', [{ min: 7, max: 7 }])).toBe('+7 to Life');
  });

  it('keeps per-level fractions and drops float noise', () => {
    expect(formatSigned(0.625)).toBe('+0.625');
    expect(formatValue(0.1 + 0.2)).toBe('0.3');
  });

  it('leaves missing arguments empty and tells printf strings from bare labels', () => {
    expect(sprintf('%d and %d', [1])).toBe('1 and ');
    expect(hasFormat('to Fire Skills')).toBe(false);
    expect(hasFormat('100%% sure')).toBe(false);
    expect(hasFormat('%+d to Strength')).toBe(true);
    expect(hasFormat('.%1%0')).toBe(true);
  });

  it('writes %.Nf with fixed decimals, as C printf does (ESR 3.3 bleed duration)', () => {
    expect(sprintf('Adds %d%%-%d%% Bleed Damage over %.2f seconds', [400, 500, 2])).toBe('Adds 400%-500% Bleed Damage over 2.00 seconds');
    expect(sprintf('over %.2f seconds', [{ min: 1.5, max: 2 }])).toBe('over (1.50 to 2.00) seconds');
    expect(hasFormat('Reload Time: %.2f seconds')).toBe(true);
  });

  it('writes frames as seconds for descfunc 26 (the descfunc-seconds config rules)', () => {
    // %d %i %u …: whole seconds, the fraction dropped
    expect(sprintfSeconds('%d s', 62)).toBe('2 s');
    expect(sprintfSeconds('%i s / %u s', 24)).toBe('0 s / 0 s');
    // %f …: exact seconds without trailing zeros
    expect(sprintfSeconds('%.2f', 50)).toBe('2');
    expect(sprintfSeconds('%.2f', 62)).toBe('2.48');
    expect(sprintfSeconds('%.2f', 63)).toBe('2.52');
    expect(sprintfSeconds('%.1f', 63)).toBe('2.5');
    // the numbered placeholder, %% and a placeholder of another kind
    expect(sprintfSeconds('%1$.2f seconds, 100%% of %s', 62)).toBe('2.48 seconds, 100% of %s');
    // flags and width as in C
    expect(sprintfSeconds('%+.2f', 62)).toBe('+2.48');
    expect(sprintfSeconds('%+.2f', -62)).toBe('-2.48');
    expect(sprintfSeconds('%5.2f|%-5d|%05d', 50)).toBe('    2|2    |00002');
  });

  it('writes a descfunc 26 range with both ends in seconds and one sign in front', () => {
    expect(sprintfSeconds('%+.2f Seconds', { min: 25, max: 62 })).toBe('+(1 to 2.48) Seconds');
    expect(sprintfSeconds('%.2f', { min: -50, max: -25 })).toBe('-(1 to 2)');
    // ends that read the same are one number
    expect(sprintfSeconds('%d', { min: 50, max: 62 })).toBe('2');
  });

  it('gives the number a descfunc 26 string shows', () => {
    expect(secondsShown('stun for %d seconds', 62)).toBe(2);
    expect(secondsShown('+%.2f Seconds', 62)).toBe(2.48);
    expect(secondsShown('+%.2f Seconds', -62)).toBe(-2.48);
    expect(secondsShown('no placeholder', 50)).toBe(2);
  });
});
