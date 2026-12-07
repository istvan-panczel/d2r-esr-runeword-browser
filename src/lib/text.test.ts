import { describe, expect, it } from 'vitest';
import { upperFirst } from './text';

describe('upperFirst', () => {
  it('upper-cases the first letter only', () => {
    expect(upperFirst('jewel socket 2')).toBe('Jewel socket 2');
    expect(upperFirst('Already')).toBe('Already');
    expect(upperFirst('')).toBe('');
  });
});
