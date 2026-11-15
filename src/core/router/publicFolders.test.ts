import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * GitHub Pages serves a folder's index file (index.html, index.json, ...) for the folder URL instead of falling back to 404.html,
 * so a deep link such as /patch-notes would show that file instead of the app. No folder under public/ may contain one.
 */
const PUBLIC_DIR = join(process.cwd(), 'public');

function findIndexFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...findIndexFiles(path));
    } else if (dir !== PUBLIC_DIR && /^index\./i.test(entry.name)) {
      found.push(relative(PUBLIC_DIR, path));
    }
  }
  return found;
}

describe('public/ static folders', () => {
  it('contain no index.* file (it would shadow an app route on GitHub Pages)', () => {
    expect(findIndexFiles(PUBLIC_DIR)).toEqual([]);
  });
});
