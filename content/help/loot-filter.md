# Loot filter

The [loot filter editor](/loot-filters) follows the loot filter plugin's guide (plugin 1.8.2, ESR 3.3). Where the guide is silent, the editor's Test tab and the previews make an assumption. A test filter with one rule and a screenshot of the item on the ground is the quickest check; the editor's "Check in game" button writes such a rule for you.

## Plugin 1.8.2

### Level names in the game language

id: lf-localised-level-names
status: open
setup: The QoL filter template, with the game set to another language.
look: Are the level names in its chat lines in the game language?
app: Assumed yes (the plugin reads the level key and the launcher's language).

### "show" above a broad hide

id: lf-show-rule
status: open
setup: A `show` rule above a rule that hides the same items (also with `hideIfOtherConditionsFail` and `hideUnmatchedItems`).
look: Is the item kept? Do the later hide rule's colours, chat line and sound still apply, and do the rules after it still run?
app: Kept; the later colours, chat line and sound apply, later rules run, and its `chatMessageWhenHidden` does not print. Show and hide in one rule is an error and the rule is off.

### The formula condition

id: lf-formula
status: open
setup: The guide's example on magic rings, plus a few rules of your own.
look: Operator precedence (`1+2*3==7`, `!0+1`); skill names in any case (`'Teleport'`, `'teleport'`) and any level on charged and on-hit skills; `statMax` / `statSum` on skill tab bonuses; whether double quotes and `StatMax` in another case are rejected; a bad stat name switches the rule off.
app: As the editor's formula preview shows it.

### Stat values read by rules

id: lf-stat-values
status: open
setup: Items with known stats.
look: `{stat:7}` on a +40 Life item reads 40; a per-level stat at two character levels; `{stat:112}` (howl) gives the percent; `{stat:204,<layer>}` on charges gives the skill level; durability replenish as stored.
app: The Test tab reads them that way.

### Enhanced Damage and Enhanced Defense

id: lf-enhanced-damage
status: open
setup: A weapon with Enhanced Damage and an armor with Enhanced Defense.
look: Do rules on those stats still read 0, now that stats read tooltip numbers?
app: Treated as 0 (checked with an older plugin version only).

### A stat check without a param

id: lf-omitted-param
status: open
setup: A rule on a stat with a param (a skill, a skill tab) written without `param`.
look: Does it still read param 0?
app: Yes.

### Unidentified items

id: lf-unidentified
status: open
setup: Unidentified magic items and a hide rule with stat exceptions.
look: The rule does not hide them; rules on sockets or quantity still work; player stat rules still run.
app: As described.

### Chat lines and sounds once per item

id: lf-chat-once
status: open
setup: A rule with a chat line and a sound; walk away from the item and come back.
look: Do the line and the sound come only once per item? Does the launcher's "Enable chat notifications" off silence item lines but not the level change line?
app: Once per item; the setting silences only the item lines.

### "activeInLevels" as a bare number, comments, trailing commas

id: lf-json-leniency
status: open
setup: A filter with `"activeInLevels": 4`, comments and trailing commas.
look: Does the game accept it?
app: Accepted.

### The ÿcM colour

id: lf-colour-m
status: open
setup: A label coloured with `ÿcM` (and N to V).
look: The colour in game.
app: Light purple (192, 128, 242), and N to V as the editor lists them.

## Label name colours

The previews and the Test tab draw label text without its own colour code in the item's name colour. These rules are worked out, not seen in game.

### Which colour wins

id: lf-name-colour-precedence
status: open
setup: Items that are several things at once: a socketed or ethereal unique, a broken rare, a quest item.
look: The colour of the item's name on the ground.
app: The name's own colour code, then quest gold, rune orange, potion and gold white, broken red, socketed gray, ethereal gray, then the quality colour. Socketed and ethereal gray only on inferior, normal and superior items: an ethereal unique stays gold.

### Uber keys, organs and the Token of Absolution

id: lf-white-quest-items
status: open
setup: Pandemonium keys, organs and a Token of Absolution on the ground.
look: Are their names white?
app: White (only the misc.txt `quest` column gives quest gold).

### A prefix before the name

id: lf-prefix-colour
status: open
setup: A rule with a name prefix without a colour code (for example `>> ` before a rune's name).
look: The colour of the prefix.
app: The name's colour; the game may use rune orange.

### Multi-line names

id: lf-multi-line-names
status: open
setup: A label with a colour code and a line break, such as `ÿc4(I -> El)` above "Ancient Decal".
look: Does the colour reach the second line?
app: Yes.

### {name} and {qualityColor}

id: lf-name-placeholder
status: open
setup: Rules using `{name}` on ESR runes and gems, and `{qualityColor}` on runes.
look: Does `{name}` keep the name's own colour code? Does `{qualityColor}` give `ÿcJ` for runes?
app: Both assumed yes.

### White text on a white box

id: lf-currency-style
status: open
setup: The QoL filter template's Currency style (white text on an opaque white box).
look: Is the label readable in game?
app: Drawn as written.

## Icons

### The generated minimap icons

id: lf-generated-icons
status: open
setup: A filter that uses one of the editor's generated icons (shape and colour), loaded in game.
look: Does the icon show on the minimap, in the right shape and colour?
app: The icon files follow the format of the plugin's own icons byte by byte.
