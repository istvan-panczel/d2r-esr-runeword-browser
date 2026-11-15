import { describe, expect, it } from 'vitest';
import { readSkillFactPlugins, STOCK_SKILL_FACT_PLUGINS } from './skillFacts.ts';

describe('readSkillFactPlugins', () => {
  it('reads the calc columns and switches of the loader configs', () => {
    expect(
      readSkillFactPlugins({
        restrictStateBlock: '[restrict_state_block]\nenabled = true\n',
        weaponBlockRules: 'enabled = true\n',
      })
    ).toEqual({ restrictBlock: true, weaponBlockRules: true });
  });

  it('is the stock behaviour without the files or with a plugin off', () => {
    expect(readSkillFactPlugins({ restrictStateBlock: null, weaponBlockRules: null })).toEqual(STOCK_SKILL_FACT_PLUGINS);
    expect(
      readSkillFactPlugins({
        restrictStateBlock: '[restrict_state_block]\nenabled = false\n',
        weaponBlockRules: 'enabled = false\n',
      })
    ).toEqual(STOCK_SKILL_FACT_PLUGINS);
  });
});
