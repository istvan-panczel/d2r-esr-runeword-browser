/** The fields of a runeword or gemword row the slot picker tells its variants apart by */
export interface WordVariant {
  readonly name: string;
  readonly allowedItems: readonly string[];
  readonly sockets: number;
  readonly socketsMax?: number;
  readonly ingredients: readonly string[];
  readonly jewelInfo?: string;
}

/** "4 sockets", "4-6 sockets", "1 socket" */
export function socketCountText(variant: Pick<WordVariant, 'sockets' | 'socketsMax'>): string {
  const { sockets, socketsMax } = variant;
  if (socketsMax !== undefined && socketsMax > sockets) return `${String(sockets)}-${String(socketsMax)} sockets`;
  return `${String(sockets)} socket${sockets === 1 ? '' : 's'}`;
}

/** The recipe in short: rune names without " Rune", repeats counted ("Ko Metal Mu Shi", "Chipped Diamond ×3") */
export function recipeText(ingredients: readonly string[]): string {
  const parts: { name: string; count: number }[] = [];
  for (const ingredient of ingredients) {
    const name = ingredient.replace(/ Rune$/, '');
    const last = parts.at(-1);
    if (last?.name === name) last.count += 1;
    else parts.push({ name, count: 1 });
  }
  return parts.map(({ name, count }) => (count > 1 ? `${name} ×${String(count)}` : name)).join(' ');
}

/** "(0-2) Jewels" → "0-2 jewels", "(1) Jewel" → "1 jewel", other texts in lower case; empty without jewels */
export function jewelCountText(jewelInfo: string | undefined): string {
  if (jewelInfo === undefined || jewelInfo === '') return '';
  const match = /^\((\d+(?:-\d+)?)\)\s*(Jewels?)$/i.exec(jewelInfo.trim());
  if (match === null) return jewelInfo.trim().toLowerCase();
  return `${match[1]} ${match[2].toLowerCase()}`;
}

/**
 * The muted text after a runeword or gemword name in the slot picker, per row of `rows` (the rows the picker shows).
 * A name with more than one variant in `all` gets its allowed items. Rows of one name that would still read the same get
 * the socket count, plus the recipe and the jewel count where those differ between them. Rows that need nothing have no
 * entry.
 */
export function wordVariantDetails<T extends WordVariant>(rows: readonly T[], all: readonly WordVariant[]): Map<T, string> {
  const variantCounts = new Map<string, number>();
  for (const variant of all) variantCounts.set(variant.name, (variantCounts.get(variant.name) ?? 0) + 1);

  const details = new Map<T, string>();
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    if ((variantCounts.get(row.name) ?? 0) < 2) continue;
    const allowed = row.allowedItems.join(', ');
    details.set(row, allowed);
    const key = `${row.name}\u0000${allowed}`;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [row]);
    else group.push(row);
  }

  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const recipes = new Set(group.map((row) => recipeText(row.ingredients)));
    const jewels = new Set(group.map((row) => jewelCountText(row.jewelInfo)));
    for (const row of group) {
      const parts = [details.get(row) ?? '', socketCountText(row)];
      if (recipes.size > 1) parts.push(recipeText(row.ingredients));
      if (jewels.size > 1) {
        const jewelText = jewelCountText(row.jewelInfo);
        parts.push(jewelText === '' ? 'no jewels' : jewelText);
      }
      details.set(row, parts.filter((part) => part !== '').join(' · '));
    }
  }
  return details;
}
