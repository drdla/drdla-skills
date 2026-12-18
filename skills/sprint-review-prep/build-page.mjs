#!/usr/bin/env node
// Checks a review folder's data.json against what the page template reads, then copies the template in as index.html.
// Usage: build-page.mjs <folder> [--inline]
//   <folder> holds data.json and img/. --inline embeds the data in index.html, for a page opened straight from disk.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [folder, flag] = process.argv.slice(2);
if (!folder) {
  console.error('Usage: build-page.mjs <folder> [--inline]');
  process.exit(2);
}

const template = join(dirname(fileURLToPath(import.meta.url)), 'page', 'index.html');
const errors = [];
const warnings = [];
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const hasImage = (name) => isText(name) && existsSync(join(folder, 'img', name));

let data;
try {
  data = JSON.parse(readFileSync(join(folder, 'data.json'), 'utf8'));
} catch (error) {
  console.error(`data.json cannot be read: ${error.message}`);
  process.exit(1);
}

if (!/^\d{2}\.\d{2}\.\d{2}$/.test(data.date ?? '')) errors.push('date must look like 06.03.26');
if (!isText(data.name)) errors.push('name is missing');
if (!(Number.isInteger(data.cycle) && data.cycle > 0)) warnings.push('cycle is missing, so the cover shows no cycle number');
if (!/^https:\/\//.test(data.dev ?? '')) errors.push('dev must be an https URL');
if (!Array.isArray(data.people) || data.people.length === 0) errors.push('people is empty');
const people = new Set();
for (const person of data.people ?? []) {
  if (!isText(person.id) || !isText(person.name)) errors.push('every person needs id and name');
  if (person.avatar && !existsSync(join(folder, person.avatar))) errors.push(`avatar file ${person.avatar} is missing`);
  people.add(person.id);
}
// A review of one person needs no presenters on its entries.
const members = (data.people ?? []).filter((person) => !person.guest).length;
if (!Array.isArray(data.kpis) || data.kpis.length !== 3) errors.push('kpis must hold three figures');
else data.kpis.forEach((kpi, n) => { if (kpi.value === undefined || !isText(kpi.label)) errors.push(`kpis[${n}] needs value and label`); });
if (!Array.isArray(data.items) || data.items.length === 0) errors.push('items is empty');

const ids = new Set();
for (const item of data.items ?? []) {
  const at = `item "${item.id ?? item.what ?? '?'}"`;
  if (!/^[a-z0-9-]+$/.test(item.id ?? '')) errors.push(`${at}: id must use lowercase letters, digits and hyphens`);
  if (ids.has(item.id)) errors.push(`${at}: id is used twice`);
  ids.add(item.id);
  if (!['major', 'minor'].includes(item.size)) errors.push(`${at}: size must be major or minor`);
  for (const field of ['what', 'did', 'benefit']) if (!isText(item[field])) errors.push(`${at}: ${field} is missing`);
  if (isText(item.benefit) && item.benefit.length > 110) warnings.push(`${at}: benefit has ${item.benefit.length} characters and will wrap to two lines`);
  for (const text of [item.what, item.did, item.benefit]) {
    if (isText(text) && /\b[A-ZÄÖÜ]{2,}\b/.test(text.replace(/\b(DEV|CI|API|IBAN|XLSX|CSV|PDF|URL|UI|MUI|PO|ID)\b/g, ''))) warnings.push(`${at}: "${text.slice(0, 40)}…" contains a word in capitals`);
  }
  if (members > 1 && (!Array.isArray(item.by) || item.by.length === 0)) warnings.push(`${at}: by is empty, so the stage does not say who presents it`);
  for (const id of item.by ?? []) if (!people.has(id)) errors.push(`${at}: by names "${id}", who is not in people`);
  for (const route of item.demo ?? []) if (!route.startsWith('/')) errors.push(`${at}: demo route "${route}" must start with /`);
  for (const media of item.media ?? []) {
    const pair = media.before || media.after;
    if (pair && !(hasImage(media.before) && hasImage(media.after))) errors.push(`${at}: before/after files ${media.before} / ${media.after} are not both in img/`);
    if (!pair && !hasImage(media.src)) errors.push(`${at}: image ${media.src} is not in img/`);
    if (!(media.w > 0 && media.h > 0)) errors.push(`${at}: image "${media.name}" needs w and h in pixels`);
    if (!isText(media.name) || !isText(media.caption)) errors.push(`${at}: every image needs a name and a caption`);
    if (media.route && !media.route.startsWith('/')) errors.push(`${at}: image route "${media.route}" must start with /`);
  }
  const prep = item.prep ?? {};
  const isLink = (link, name) => isText(link?.[name]) && /^https:\/\//.test(link?.url ?? '');
  if (!Array.isArray(prep.work)) errors.push(`${at}: prep.work must be a list; it is empty only for work outside git`);
  else if (prep.work.length === 0) warnings.push(`${at}: prep.work is empty, which fits only work outside git`);
  else prep.work.forEach((group) => {
    if (group.issue && !isLink(group.issue, 'key')) errors.push(`${at}: each prep.work issue needs key and an https url`);
    if (!group.issue && !group.mrs?.length) errors.push(`${at}: a prep.work group needs an issue or merge requests`);
    for (const mr of group.mrs ?? []) if (!isLink(mr, 'ref') || !isText(mr.title)) errors.push(`${at}: each prep.work merge request needs ref, title and an https url`);
    if (group.issue && !isText(group.issue.title)) warnings.push(`${at}: issue ${group.issue.key} has no title`);
  });
  for (const field of ['tech', 'links']) if (prep[field] !== undefined) errors.push(`${at}: prep.${field} is not read by the page; use prep.${field === 'tech' ? 'done' : 'work'}`);
  for (const field of ['done', 'path', 'before']) if (prep[field] !== undefined && !Array.isArray(prep[field])) errors.push(`${at}: prep.${field} must be a list`);
  if (!prep.done?.length) warnings.push(`${at}: prep.done is empty, so the notes have no "What was done" column`);
  for (const step of prep.path ?? []) if (!/^<b>[^<]+<\/b>\s+\S/.test(step)) warnings.push(`${at}: click path step "${String(step).slice(0, 30)}…" should be "<b>Control.</b> What to do and expect."`);
}

warnings.forEach((warning) => console.warn(`warning: ${warning}`));
if (errors.length) {
  errors.forEach((error) => console.error(`error: ${error}`));
  process.exit(1);
}

const page = readFileSync(template, 'utf8');
const slot = '<script id="inline-data" type="application/json"></script>';
if (!page.includes(slot)) {
  console.error('The template has no inline-data slot.');
  process.exit(1);
}
if (flag === '--inline') {
  const json = JSON.stringify(data).replaceAll('</', '<\\/');
  writeFileSync(join(folder, 'index.html'), page.replace(slot, () => slot.replace('></script>', `>${json}</script>`)));
} else {
  copyFileSync(template, join(folder, 'index.html'));
}

const images = new Set();
for (const person of data.people) if (person.avatar) images.add(person.avatar);
for (const item of data.items) for (const media of item.media ?? []) for (const name of [media.src, media.before, media.after]) if (name) images.add(`img/${name}`);
const major = data.items.filter((item) => item.size === 'major').length;
console.log(`OK: ${data.items.length} entries (${major} major, ${data.items.length - major} minor), ${images.size} images.`);
console.log(flag === '--inline' ? 'index.html holds the data; open it from disk.' : 'Publish index.html with these supporting files:');
if (flag !== '--inline') ['data.json', ...images].forEach((file) => console.log(`  ${file}`));
