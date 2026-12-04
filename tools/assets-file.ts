import { existsSync, readFileSync, writeFileSync } from 'node:fs';

export const ASSETS_INTRO = ['# Assets', '', 'Everything else in this repository is made in code. These files are not.', ''] as const;

export function withSection(text: string, heading: string, lines: readonly string[]): string {
  const title = `## ${heading}`;
  const all = text.trim() === '' ? [...ASSETS_INTRO] : text.replace(/\n+$/, '').split('\n');
  const start = all.indexOf(title);
  const section = [title, '', ...lines, ''];
  if (start < 0) return [...all, ...(all.at(-1) === '' ? [] : ['']), ...section].join('\n').replace(/\n*$/, '\n');
  const next = all.findIndex((line, i) => i > start && line.startsWith('## '));
  const after = next < 0 ? [] : all.slice(next);
  return [...all.slice(0, start), ...section, ...after].join('\n').replace(/\n*$/, '\n');
}

export function writeAssetSection(path: string, heading: string, lines: readonly string[]): void {
  const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
  writeFileSync(path, withSection(text, heading, lines));
}
