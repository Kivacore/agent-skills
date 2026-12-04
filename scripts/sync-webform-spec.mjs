#!/usr/bin/env node
/*
 * The kiva-webform-design references are copies of the Webforms specification
 * in kiva-app-webforms (apps/webforms/specification), which is the source of
 * truth and is published at the schemas' `$id` URLs. This script copies it in,
 * spelling the brand KIVA as the skills do.
 *
 *   node scripts/sync-webform-spec.mjs [--check] [path/to/kiva-app-webforms]
 *
 * --check exits 1 when the copies differ, without writing. The webforms
 * checkout defaults to ../kiva-app-webforms or $WEBFORMS_REPO.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const check = args.includes('--check');
const repo = path.resolve(args.find(arg => !arg.startsWith('--')) ?? process.env.WEBFORMS_REPO ?? path.join(root, '../kiva-app-webforms'));
const source = path.join(repo, 'apps/webforms/specification');
const target = path.join(root, 'skills/kiva-webform-design/references');

if (!fs.existsSync(source)) {
  console.error(`Specification not found at ${source}. Pass the kiva-app-webforms path or set WEBFORMS_REPO.`);
  process.exit(2);
}

const files = [
  'webform-design-schema.md',
  ...['schemas', 'examples'].flatMap(dir => fs.readdirSync(path.join(source, dir))
    .filter(name => name.endsWith('.json'))
    .map(name => `${dir}/${name}`))
];

const stale = [];

for (const file of files) {
  const wanted = fs.readFileSync(path.join(source, file), 'utf8').replace(/\bKiva\b/gu, 'KIVA');
  const destination = path.join(target, file);
  const current = fs.existsSync(destination) ? fs.readFileSync(destination, 'utf8') : null;

  if (current === wanted) continue;

  stale.push(file);
  if (!check) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, wanted);
  }
}

if (check && stale.length) {
  console.error(`kiva-webform-design is out of date with ${source}:\n${stale.map(file => `  ${file}`).join('\n')}\nRun: node scripts/sync-webform-spec.mjs`);
  process.exit(1);
}

console.log(stale.length ? `${check ? 'Stale' : 'Updated'}: ${stale.join(', ')}` : 'kiva-webform-design references match the specification.');
