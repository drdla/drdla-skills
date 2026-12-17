#!/usr/bin/env node
// Collects the merge requests a team merged since the last sprint review, across all of its repos.
// A merge request counts when a team member wrote it, or when its branch or title carries an issue key of the team;
// the second rule brings in people outside the team who worked on one of its issues, as guests.
// Writes <out>/mrs.json and the authors' avatars into <out>/img/, and prints one line per merge request.
// Usage: collect-team.mjs <settings.json> <out>
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const [settingsFile, out] = process.argv.slice(2);
if (!settingsFile || !out) {
  console.error('Usage: collect-team.mjs <settings.json> <out>');
  process.exit(2);
}
const settings = JSON.parse(readFileSync(settingsFile, 'utf8'));
const members = new Map(settings.members.map((member) => [member.gitlab, member]));
const run = (cmd, args, options = {}) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...options });
const home = (path) => path.replace(/^~(?=\/)/, homedir());
const api = (path) => JSON.parse(run('glab', ['api', path]));

// git reads dates such as "last friday 15:00"; rev-parse turns one into "--max-age=<epoch seconds>".
const since = new Date(Number(run('git', ['rev-parse', `--since=${settings.reviewEnds}`]).trim().split('=')[1]) * 1000);
// Lock files and snapshots inflate a diff without anyone writing them.
const NOT_WRITTEN = [':(exclude,glob)**/*-lock.*', ':(exclude,glob)**/*.lock', ':(exclude,glob)**/*.snap'];

const kept = [];
for (const repo of settings.repos.map(home)) {
  // Tags are left out: a tag that moved on the remote makes a fetch fail, and no merge commit hangs on one.
  try {
    run('git', ['-C', repo, 'fetch', 'origin', '--no-tags', '--quiet', '+refs/heads/*:refs/remotes/origin/*'], { stdio: ['ignore', 'ignore', 'inherit'] });
  } catch {
    console.error(`warning: ${repo} could not be fetched; diff sizes of commits it lacks stay unknown`);
  }
  const project = run('git', ['-C', repo, 'remote', 'get-url', 'origin']).trim().replace(/^(git@[^:]+:|https?:\/\/[^/]+\/)/, '').replace(/\.git$/, '');
  const id = encodeURIComponent(project);
  for (let page = 1; ; page++) {
    const batch = api(`projects/${id}/merge_requests?state=merged&updated_after=${since.toISOString()}&order_by=updated_at&per_page=100&page=${page}`);
    for (const mr of batch) {
      if (new Date(mr.merged_at) < since) continue;
      // A branch starts with its issue key ("app-1722-invoice-2-…"; the "invoice-2" further in is no key), and a title names keys in capitals.
      // "release/2026-11-27" and "UTF-8" are no keys.
      const found = [mr.source_branch.match(/^[A-Za-z][A-Za-z0-9]*-\d+(?=-|$)/)?.[0], ...(mr.title.match(/\b[A-Z][A-Z0-9]*-\d+\b/g) ?? [])];
      const keys = [...new Set(found.filter(Boolean).map((key) => key.toUpperCase()).filter((key) => !/^UTF-/.test(key)))];
      const member = members.get(mr.author.username);
      if (!member && !keys.some((key) => key.startsWith(`${settings.team}-`))) continue;
      const row = { repo: project.split('/').at(-1), project, iid: mr.iid, ref: `!${mr.iid}`, url: mr.web_url, title: mr.title, branch: mr.source_branch, author: mr.author.username, authorName: member?.name ?? mr.author.name, avatarUrl: mr.author.avatar_url, guest: !member, mergedAt: mr.merged_at, sha: mr.merge_commit_sha ?? mr.squash_commit_sha, keys, description: mr.description ?? '' };
      try {
        const stat = run('git', ['-C', repo, 'diff', '--numstat', `${row.sha}^1`, row.sha, '--', '.', ...NOT_WRITTEN]).trim().split('\n').filter(Boolean);
        row.files = stat.length;
        row.lines = stat.reduce((sum, line) => { const [added, removed] = line.split('\t'); return added === '-' ? sum : sum + Number(added) + Number(removed); }, 0);
      } catch {
        row.files = row.lines = null;
      }
      kept.push(row);
    }
    if (batch.length < 100) break;
  }
}
kept.sort((a, b) => a.mergedAt.localeCompare(b.mergedAt));

mkdirSync(join(out, 'img'), { recursive: true });
// Every member is on the cover, also one without a merge request in the window (a product owner, someone on leave); guests follow.
const authors = [...new Set(kept.map((mr) => mr.author))];
const people = [];
for (const username of [...members.keys(), ...authors.filter((author) => !members.has(author))]) {
  const mr = kept.find((row) => row.author === username);
  const person = { id: username, name: mr?.authorName ?? members.get(username).name, guest: !members.has(username) };
  try {
    const url = new URL(mr?.avatarUrl ?? api(`users?username=${encodeURIComponent(username)}`)[0].avatar_url, 'https://gitlab.com');
    if (url.searchParams.has('s')) url.searchParams.set('s', '512'); else if (url.hostname.endsWith('gitlab.com')) url.searchParams.set('width', '512');
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    writeFileSync(join(out, 'img', `${username}.png`), Buffer.from(await response.arrayBuffer()));
    person.avatar = `img/${username}.png`;
  } catch {
    // The page shows initials for a person without an avatar file.
  }
  people.push(person);
}
writeFileSync(join(out, 'mrs.json'), JSON.stringify({ since: since.toISOString(), people, mrs: kept }, null, 2));

const line = (mr) => `${mr.repo} ${mr.ref}\t${mr.author}${mr.guest ? ' (guest)' : ''}\t${mr.keys.join(',') || '-'}\t${mr.files ?? '?'} files ${mr.lines ?? '?'} lines\t${mr.title}`;
console.log(`Window starts ${since.toISOString()}. ${kept.length} merge requests by ${authors.length} people, in ${join(out, 'mrs.json')}:`);
kept.forEach((mr) => console.log(line(mr)));
const silent = settings.members.filter((member) => !authors.includes(member.gitlab));
if (silent.length) console.log(`\nNo merged merge request from: ${silent.map((member) => member.gitlab).join(', ')}. They are on the cover; check the spelling of the GitLab username.`);
