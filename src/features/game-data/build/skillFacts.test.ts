import { describe, expect, it } from 'vitest';
import { readSkillFactPlugins, STOCK_SKILL_FACT_PLUGINS } from './skillFacts.ts';

describe('readSkillFactPlugins', () => {
  it('reads the calc columns and switches of the loader configs', () => {
    expect(
      readSkillFactPlugins({
        restrictStateBlock: '[restrict_state_block]\nenabled = true\n',
        weaponBlockRules: 'enabled = true\n',
        castOnCast: '[celestialrayone.cast-on-cast]\nenabled = true\ncast_trigger = true\n',
      })
    ).toEqual({ restrictBlock: true, weaponBlockRules: true, castOnCast: true });
  });

  it('is the stock behaviour without the files or with a plugin off', () => {
    expect(readSkillFactPlugins({ restrictStateBlock: null, weaponBlockRules: null, castOnCast: null })).toEqual(STOCK_SKILL_FACT_PLUGINS);
    expect(
      readSkillFactPlugins({
        restrictStateBlock: '[restrict_state_block]\nenabled = false\n',
        weaponBlockRules: 'enabled = false\n',
        castOnCast: '[celestialrayone.cast-on-cast]\nenabled = false\ncast_trigger = true\n',
      })
    ).toEqual(STOCK_SKILL_FACT_PLUGINS);
    // The master switch on, the trigger itself off
    expect(
      readSkillFactPlugins({
        restrictStateBlock: null,
        weaponBlockRules: null,
        castOnCast: '[celestialrayone.cast-on-cast]\nenabled = true\ncast_trigger = false\n',
      }).castOnCast
    ).toBe(false);
  });
});
