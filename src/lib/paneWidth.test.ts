import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clampPaneWidth,
  paneBounds,
  paneValueText,
  paneWidthForDrag,
  paneWidthForKey,
  paneWidthStyle,
  parseStoredPaneWidth,
  readStoredPaneWidth,
  writeStoredPaneWidth,
} from './paneWidth';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('paneBounds', () => {
  it('takes a maximum as a share of the row', () => {
    expect(paneBounds(1200, 16, { minRem: 18, maxFraction: 0.6 })).toEqual({ min: 288, max: 720 });
  });

  it('takes a maximum in rem', () => {
    expect(paneBounds(2000, 16, { minRem: 16, maxRem: 36 })).toEqual({ min: 256, max: 576 });
  });

  it('takes the smaller of the two maximums', () => {
    const limits = { minRem: 16, maxRem: 36, maxFraction: 0.5 };
    expect(paneBounds(2000, 16, limits).max).toBe(576);
    expect(paneBounds(1000, 16, limits).max).toBe(500);
  });

  it('lets the minimum win when the maximum is less', () => {
    expect(paneBounds(400, 16, { minRem: 18, maxFraction: 0.6 })).toEqual({ min: 288, max: 288 });
    expect(paneBounds(2000, 16, { minRem: 20, maxRem: 10 })).toEqual({ min: 320, max: 320 });
  });

  it('allows the whole row without a maximum', () => {
    expect(paneBounds(900, 16, { minRem: 10 })).toEqual({ min: 160, max: 900 });
  });

  it('follows the root font size', () => {
    expect(paneBounds(2000, 20, { minRem: 16, maxRem: 36 })).toEqual({ min: 320, max: 720 });
  });
});

describe('clampPaneWidth', () => {
  it('keeps a width in bounds', () => {
    const bounds = { min: 288, max: 720 };
    expect(clampPaneWidth(100, bounds)).toBe(288);
    expect(clampPaneWidth(500, bounds)).toBe(500);
    expect(clampPaneWidth(900, bounds)).toBe(720);
  });
});

describe('paneWidthForDrag', () => {
  const bounds = { min: 256, max: 576 };

  it('grows a start pane when dragged right', () => {
    expect(paneWidthForDrag(448, 40, 'start', bounds)).toBe(488);
    expect(paneWidthForDrag(448, -40, 'start', bounds)).toBe(408);
  });

  it('grows an end pane when dragged left', () => {
    expect(paneWidthForDrag(448, -40, 'end', bounds)).toBe(488);
    expect(paneWidthForDrag(448, 40, 'end', bounds)).toBe(408);
  });

  it('stays in bounds', () => {
    expect(paneWidthForDrag(448, 1000, 'start', bounds)).toBe(576);
    expect(paneWidthForDrag(448, 1000, 'end', bounds)).toBe(256);
  });
});

describe('paneWidthForKey', () => {
  const bounds = { min: 288, max: 720 };

  it('steps a start pane with the arrows (Shift: bigger) and stays in bounds', () => {
    expect(paneWidthForKey('ArrowRight', false, 400, bounds, 16)).toBe(416);
    expect(paneWidthForKey('ArrowLeft', false, 400, bounds, 16)).toBe(384);
    expect(paneWidthForKey('ArrowRight', true, 400, bounds, 16)).toBe(464);
    expect(paneWidthForKey('ArrowLeft', true, 300, bounds, 16)).toBe(288);
    expect(paneWidthForKey('ArrowRight', true, 710, bounds, 16)).toBe(720);
  });

  it('moves the divider the same way for an end pane, so the arrows work the other way round on its width', () => {
    expect(paneWidthForKey('ArrowLeft', false, 400, bounds, 16, 'end')).toBe(416);
    expect(paneWidthForKey('ArrowRight', false, 400, bounds, 16, 'end')).toBe(384);
    expect(paneWidthForKey('ArrowLeft', true, 710, bounds, 16, 'end')).toBe(720);
  });

  it('takes custom steps', () => {
    const steps = { stepRem: 2, bigStepRem: 8 };
    expect(paneWidthForKey('ArrowRight', false, 400, bounds, 16, 'start', steps)).toBe(432);
    expect(paneWidthForKey('ArrowRight', true, 400, bounds, 16, 'start', steps)).toBe(528);
  });

  it('jumps to the ends with Home and End on either side and ignores other keys', () => {
    for (const side of ['start', 'end'] as const) {
      expect(paneWidthForKey('Home', false, 400, bounds, 16, side)).toBe(288);
      expect(paneWidthForKey('End', false, 400, bounds, 16, side)).toBe(720);
      expect(paneWidthForKey('ArrowUp', false, 400, bounds, 16, side)).toBeNull();
    }
  });
});

describe('paneValueText', () => {
  it('names the width in rem and as a share of the row', () => {
    expect(paneValueText(384, 1232, 16)).toBe('24 rem, 31% of the row');
    expect(paneValueText(0, 0, 16)).toBe('0 rem, 0% of the row');
  });
});

describe('parseStoredPaneWidth', () => {
  const limits = { minRem: 16, maxRem: 36, maxFraction: 0.5 };

  it('reads a number of rem in range', () => {
    expect(parseStoredPaneWidth('24', limits)).toBe(24);
    expect(parseStoredPaneWidth('31.5', limits)).toBe(31.5);
  });

  it('clamps a usable value to the rem limits', () => {
    expect(parseStoredPaneWidth('10', limits)).toBe(16);
    expect(parseStoredPaneWidth('50', limits)).toBe(36);
    expect(parseStoredPaneWidth('300', { minRem: 16 })).toBe(300);
  });

  it('ignores missing and corrupt values', () => {
    for (const raw of [null, '', '  ', 'wide', 'NaN', 'Infinity', '0', '-30', '401', '1e9']) {
      expect(parseStoredPaneWidth(raw, limits)).toBeNull();
    }
  });
});

describe('readStoredPaneWidth and writeStoredPaneWidth', () => {
  const parse = (raw: string | null) => parseStoredPaneWidth(raw, { minRem: 16, maxRem: 36 });

  it('round-trips the width and removes it on reset', () => {
    expect(readStoredPaneWidth('pane', parse)).toBeNull();
    writeStoredPaneWidth('pane', 30.123);
    expect(localStorage.getItem('pane')).toBe('30.12');
    expect(readStoredPaneWidth('pane', parse)).toBe(30.12);
    writeStoredPaneWidth('pane', null);
    expect(localStorage.getItem('pane')).toBeNull();
  });

  it('works without storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readStoredPaneWidth('pane', parse)).toBeNull();
    expect(() => {
      writeStoredPaneWidth('pane', 30);
    }).not.toThrow();
  });
});

describe('paneWidthStyle', () => {
  it('sets the variable for a chosen width and nothing for the default', () => {
    expect(paneWidthStyle('--doll', 22.5)).toEqual({ '--doll': '22.5rem' });
    expect(paneWidthStyle('--doll', null)).toBeUndefined();
  });
});
