import { describe, expect, it } from 'vitest';
import { readSkillFactPlugins, STOCK_SKILL_FACT_PLUGINS } from './skillFacts.ts';

describe('readSkillFactPlugins', () => {
  it('reads the calc columns and switches of the loader configs', () => {
    expect(
      readSkillFactPlugins({
        srcDamCalc: '[srcdam]\nenabled = true\ncalc_column = 10\n',
        dynamicEtype: '[dynamic_etype]\nenabled = true\ncalc_column = 9\n',
        restrictStateBlock: '[restrict_state_block]\nenabled = true\n',
        weaponBlockRules: 'enabled = true\n',
      })
    ).toEqual({ srcDamColumn: 10, etypeColumn: 9, restrictBlock: true, weaponBlockRules: true });
  });

  it('is the stock behaviour without the files or with a plugin off', () => {
    expect(readSkillFactPlugins({ srcDamCalc: null, dynamicEtype: null, restrictStateBlock: null, weaponBlockRules: null })).toEqual(
      STOCK_SKILL_FACT_PLUGINS
    );
    expect(
      readSkillFactPlugins({
        srcDamCalc: '[srcdam]\nenabled = false\ncalc_column = 10\n',
        dynamicEtype: null,
        restrictStateBlock: '[restrict_state_block]\nenabled = false\n',
        weaponBlockRules: 'enabled = false\n',
      })
    ).toEqual(STOCK_SKILL_FACT_PLUGINS);
  });
});
