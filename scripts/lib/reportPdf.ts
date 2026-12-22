/**
 * Shared by the report commands (esr-changelog-check.ts, esr-changes.ts): HTML escaping, and printing a written HTML
 * page to PDF with headless Chrome (CHROME_PATH, the macOS app, or `google-chrome` / `chromium` on the PATH).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function findChrome(): string | null {
  const configured = process.env['CHROME_PATH'];
  if (configured !== undefined && configured !== '') return configured;
  if (existsSync(MAC_CHROME)) return MAC_CHROME;
  for (const command of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      execFileSync(command, ['--version'], { stdio: 'ignore' });
      return command;
    } catch {
      // not installed: try the next name
    }
  }
  return null;
}

/** Prints the page with a throwaway Chrome profile, so a running browser and its profile are not touched */
export function printPdf(chrome: string, htmlPath: string, pdfPath: string, timeoutMs = 60_000): void {
  const profile = mkdtempSync(join(tmpdir(), 'esr-report-chrome-'));
  try {
    execFileSync(
      chrome,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-pdf-header-footer',
        `--user-data-dir=${profile}`,
        `--print-to-pdf=${pdfPath}`,
        pathToFileURL(htmlPath).href,
      ],
      { stdio: 'ignore', timeout: timeoutMs }
    );
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
}

/** `report.pdf` → `report.html` (the page the PDF is printed from sits beside it) */
export function htmlPathOf(pdfPath: string): string {
  return pdfPath.replace(/\.pdf$/i, '') + '.html';
}

/**
 * Prints `htmlPath` to `pdfPath` when Chrome is found. Returns 'pdf', 'no-chrome' (only the HTML exists) or 'failed'
 * (Chrome ran and wrote nothing).
 */
export function printReport(htmlPath: string, pdfPath: string, timeoutMs?: number): 'pdf' | 'no-chrome' | 'failed' {
  const chrome = findChrome();
  if (chrome === null) return 'no-chrome';
  printPdf(chrome, htmlPath, pdfPath, timeoutMs);
  return existsSync(pdfPath) ? 'pdf' : 'failed';
}
