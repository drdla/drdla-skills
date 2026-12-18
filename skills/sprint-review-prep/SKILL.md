---
name: sprint-review-prep
description: Use when preparing the weekly sprint review. Turns the current git user's work since the last review into a published presentation page.
disable-model-invocation: true
---

# Sprint review prep

Build the page the presenter shows in the sprint review. Each **entry** lets them say one sentence: "I made a major change where X happened, and the value for us is Y."

The page opens on a cover: the space key plays the three figures in, then it fades to the list of entries. The page design is fixed: [`page/index.html`](page/index.html) is a finished template that reads everything from a `data.json` beside it. Your work is the data; the template is copied as it is.

The team's **settings** live in `~/.claude/sprint-review-prep.json`, outside this skill: `reviewEnds` (when the last review ended, as a git date), `devUrl` (where merged work runs) and `routeDirs` (the folders that hold the app routes). When the file is missing, copy [`settings.example.json`](settings.example.json) there and ask the presenter for the three values.

The **window** runs from `reviewEnds` until now. The repo stays untouched: every download and generated file goes to a temp directory.

## 1. Collect the work

First ask the presenter, in these words: "Is there anything important you have done in the current cycle that is not visible to me from the git log?" Research, a presentation or a workshop are typical answers. For each piece they name, ask what came out of it, who gains from it, and whether there is an issue, an image or a file to show. Wait for the answer; "nothing" is one. Skip the question when the presenter already said it when starting the skill.

Then collect what git shows:

```bash
git fetch --all --prune --quiet
~/.claude/skills/sprint-review-prep/collect-commits.sh "<reviewEnds>"
glab mr list --author=@me --all --order updated_at --per-page 100 -F json
```

Keep the merge requests merged inside the window. The script prints the presenter's commits in the window, one per line; most subjects start with their issue key.

Done when the presenter has answered, and every commit subject belongs to a merge request, or is listed as a direct commit or as unmerged work in progress.

## 2. Enrich each piece

- **Issue**: look up every issue key in Linear for its title, description, project, state, estimate, priority and labels. `list_issues` with assignee "me", `updatedAt` "-P10D" and the `estimate`, `priority`, `labels` and `project` fields returns most of them in one call. A key Linear does not know (`UTF-8`) is not an issue.
- **Merge request**: read its description with `glab mr view <iid> -F json`. The Summary says what changed; the Evidence section holds the before/after screenshots.
- **Screenshots**: download every `/uploads/<secret>/<file>` embed into `img/`, keeping which is before and which is after, and read each one's pixel size:

  ```bash
  glab api "projects/:fullpath/uploads/<secret>/<file>" > "$OUT/img/<iid>-<file>"
  ~/.claude/skills/sprint-review-prep/image-size.mjs "$OUT"/img/*
  ```

- **Diff size**: read how many files and lines each merge request changed, from its `merge_commit_sha` (or `squash_commit_sha`):

  ```bash
  ~/.claude/skills/sprint-review-prep/diff-size.sh <sha>...
  ```

- **Route**: find the app route each screenshot shows in the `routeDirs` folders. Leave it out when you cannot confirm it.

Done when every merge request in the window has its issue, its summary, its diff size and all of its screenshots on disk, and you have looked at each screenshot.

## 3. Agree the line-up

The **line-up** is which entries the page shows, each one's size, and their order. You recommend it; the presenter decides it.

An **entry** is one outcome the audience can follow. It is usually one issue; several merge requests behind one effort (a lint burndown, a migration in slices) form a single entry. Give each entry its `what`: the change in a few words, as the title in the list.

### Score each entry

Add up the points of every signal that applies. An entry's diff is the sum over its merge requests.

| Signal                                                                                             | Points |
| -------------------------------------------------------------------------------------------------- | ------ |
| **Kind**: users can do something they could not do before (a new page, action, filter or export)    | +3     |
| **Kind**: users see an existing screen look or behave differently (a fix, an improvement, a restyle) | +1     |
| **Kind**: nothing a user sees (refactoring, tooling, tests, CI, agent instructions)                 | 0      |
| **Kind**: a dependency update that changes little outside the lock file                             | −2     |
| The issue belongs to a Linear project                                                              | +1     |
| Estimate of 5 points or more / of 3 / of 1                                                         | +2 / +1 / −1 |
| Diff of at least 300 files or 5000 lines / 100 files or 2000 lines / 30 files or 800 lines          | +3 / +2 / +1 |
| Diff of at most 5 files and 100 lines                                                              | −1     |
| Three or more merge requests behind the entry                                                      | +1     |
| Priority urgent, or a security fix                                                                 | +1     |
| A label that marks the issue as relevant to customers or to support                                | +1     |
| A screenshot or a demo route to show                                                               | +1     |
| A topic the presenter asked to focus on                                                            | +2     |

Take one step less for a diff that is mostly tests, generated files or a mechanical rewrite (a rename, a codemod): its size overstates the work.

Work outside git has no diff, so score it on its issue, its estimate and what it has to show, and mark it a close call whatever the score: the presenter knows its weight better than the signals do.

An entry with **3 points or more is major**; the rest are **minor**. A score of 2 or 3 is a **close call**.

### Order the entries

Majors and minors are separate lists on the page; each keeps the order of `data.json`.

- Keep entries of one topic together, in the order they build on each other.
- Open the majors with the topic that scores highest and can be demonstrated, and close them with the second strongest. The weaker ones go in the middle.
- In the minors, put what users see first and tooling last.

### Ask the presenter

Show the line-up as two numbered lists, majors then minors, one line per entry: number, `what`, and the signals that decided the size in a few words ("new page, 54 files, 3 points"). Mark every close call. Then ask for changes and wait for the answer.

The presenter answers in their own words: make an entry major or minor, move it, merge or split entries, leave one out, or name a topic to focus on. Apply the answer, show the changed line-up, and ask again until they approve. What they decide wins over the score. An entry left out stays in the figures on the cover.

Skip the question when the presenter asked for a run without it (`/sprint-review-prep auto`), and report the close calls in step 6 instead.

Done when every piece from step 1 sits in exactly one entry or is left out by the presenter, and the presenter has approved the line-up.

## 4. Write the entries

Write three texts per entry, in the audience's words and in sentence case:

| Field     | What it says                                      | Shape                                                   |
| --------- | ------------------------------------------------- | ------------------------------------------------------- |
| `what`    | The change, as the title in the list              | A few words: "Customers manage their own creditors"     |
| `did`     | What happened, as the headline on the stage       | One sentence, two lines at most                         |
| `benefit` | The business value: what a user or the team gains | One sentence that fits on one line, about 90 characters |

Take the benefit from the issue. When the issue gives none and you infer it from the merge request, say so in the final report.

Set each entry's `size` to `major` or `minor` and put the entries in the order of the approved line-up.

What an entry shows on the stage follows from what it carries:

- **A demo link** (`demo`): the route on DEV where the change can be shown live. Add it when the change is merged and is visible behaviour in the app at `devUrl`. The stage links to the first route only, so put the route where the demo starts first; further routes are listed in the notes.
- **Images** (`media`): a before/after pair becomes a slider; a single screenshot is shown as it is. Give each a short `name`, a `caption` that starts with `<b>Notice:</b>` and tells the audience where to look, and its `route` when confirmed.
- **Neither**: the page shows a "No visual change" illustration. This fits tooling, refactoring, tests and agent instructions.

For work outside git, copy the images the presenter named into `img/` and use them as `media`; write `done` from what the presenter told you, and leave `work` empty when there is no issue.

Put what only the presenter needs into `prep`. The notes view shows it in three columns:

| Field    | Column                    | What it holds                                                                                                                                                                                                                                                                                                             |
| -------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `done`   | What was done             | Three to five lines, each one thing that was built or changed and starting with a past-tense verb: "Added the list with server-side paging and sorting." Put the decisions and caveats the presenter may be asked about last. Take them from the merge requests' Summary.                                                 |
| `path`   | Click path                | The steps of a demo. Each is `<b>Control.</b> Details`: the control or menu path to click in bold, then one sentence on what to do and what appears. The page puts the details on their own, dimmer line. Take the route and labels from the code and the merge request, and set `notVerified` unless you drove the path. |
| `before` | Have ready, below the path | What must be in place before the demo: the account, the data, an open tab.                                                                                                                                                                                                                                                |
| `work`   | Issues and merge requests | One group per issue: `issue` (`key`, `title`, `url`) and under it `mrs` (`ref` such as `!412`, `title` without the issue key, `url`). A merge request belongs to the issue whose key is in its branch name. Merge requests without an issue form one last group that has no `issue`. Work outside git that has an issue gets a group with the `issue` alone.                                      |

The page picks the icon of each link from its host: Linear, GitLab or GitHub. Give a pull request on GitHub the `ref` `#412`.

Done when every entry of the line-up has its three texts, its size and its prep notes, in the approved order.

## 5. Build and publish the page

Assemble a folder in the temp directory:

```
data.json    this review's data
img/         the screenshots and avatar.png
```

`data.json` follows the shape of [`page/data.example.json`](page/data.example.json), a made-up review; read it before writing yours. Beyond the entries it holds:

- `date`: the review date as `DD.MM.YY`.
- `cycle`: the number of the current Linear cycle, from `list_cycles` with type "current" for the team most of the issues belong to.
- `name`: the presenter's first name, from `git config user.name`.
- `people`: the presenter alone, as `id` (their GitLab username), `name` and `avatar`: `img/avatar.png`, downloaded from the `avatar_url` of `glab api user` with its size parameter set to `s=512`. The cover shows the avatar, and the list shows it beside the name.
- `dev`: the `devUrl` setting.
- `kpis`: three figures, as whole numbers; the cover counts each one up. Write their labels in title case, as below. **PRs** is the count of merge requests merged in the window, **Issues** the count of distinct Linear issues behind the entries, **Story Points** the sum of those issues' estimates.

Image paths in `media` are file names inside `img/`; `w` and `h` are the pixel size.

Then build the page:

```bash
~/.claude/skills/sprint-review-prep/build-page.mjs "$OUT"
```

The script checks `data.json` against what the template reads, copies the template in as `index.html`, and prints the files to publish. Fix every error it reports and run it again; weigh each warning.

Publish with the Artifact tool: `index.html` as the page and the printed files as supporting files, with a description that names the review date. Where no Artifact tool is available, run the script with `--inline`, which puts the data inside `index.html` so the page opens from disk, and copy the folder to `sprint-review/<date>/` in the home directory.

Done when the script exits clean and the page is published with every file it printed.

When the presenter changes the line-up after that, change `size` and the order in `data.json`, build again and publish to the same link.

## 6. Report

Finish with:

- the link;
- the entries in one line each, grouped as major and minor, with the close calls marked when the presenter did not review the line-up;
- every click path still marked not verified;
- every benefit you inferred because the issue gave none;
- issues without an estimate, since they make the story points a lower bound.
