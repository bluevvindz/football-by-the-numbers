import { readFileSync } from 'node:fs';
import { join } from 'node:path';
export const DATA_DIR = process.env.FBN_DATA_DIR || '../data';
export const pub = f => join(DATA_DIR, 'public', 'v1', f);
export const loadSite = () => JSON.parse(readFileSync(pub('site.json'), 'utf8'));
