---
name: sprint-review-prep
description: Use when preparing the weekly sprint review. Turns the current git user's work since the last review into a published presentation page.
disable-model-invocation: true
---

# Sprint review prep

Build the page the presenter shows in the sprint review. Each **entry** lets them say one sentence: "I made a major change where X happened, and the value for us is Y."

The page opens on a cover: a click on the presenter plays the three figures in, then it fades to the list of entries. The page design is fixed: [`page/index.html`](page/index.html) is a finished template that reads everything from a `data.json` beside it. Your work is the data; the template is copied as it is.

The team's **settings** live in `~/.claude/sprint-review-prep.json`, outside this skill: `reviewEnds` (when the last review ended, as a git date), `devUrl` (where merged work runs) and `routeDirs` (the folders that hold the app routes). When the file is missing, copy [`settings.example.json`](settings.example.json) there and ask the presenter for the three values.

The **window** runs from `reviewEnds` until now. The repo stays untouched: every download and generated file goes to a temp directory.

## 1. Collect the work

```bash
git fetch --all --prune --quiet
~/.claude/skills/sprint-review-prep/collect-commits.sh "<reviewEnds>"
glab mr list --author=@me --all --order updated_at --per-page 100 -F json
```

Keep the merge requests merged inside the window. The script prints the presenter's commits in the window, one per line; most subjects start with their issue key.

Done when every commit subject belongs to a merge request, or is listed as a direct commit or as unmerged work in progress.

## 2. Enrich each piece

- **Issue**: look up every issue key in Linear for its title, description, project, state and estimate. `list_issues` with assignee "me", `updatedAt` "-P10D" and the `estimate` field returns most of them in one call. A key Linear does not know (`UTF-8`) is not an issue.
- **Merge request**: read its description with `glab mr view <iid> -F json`. The Summary says what changed; the Evidence section holds the before/after screenshots.
- **Screenshots**: download every `/uploads/<secret>/<file>` embed into `img/`, keeping which is before and which is after, and read each one's pixel size:

  ```bash
  glab api "projects/:fullpath/uploads/<secret>/<file>" > "$OUT/img/<iid>-<file>"
  ~/.claude/skills/sprint-review-prep/image-size.mjs "$OUT"/img/*
  ```

- **Route**: find the app route each screenshot shows in the `routeDirs` folders. Leave it out when you cannot confirm it.

Done when every merge request in the window has its issue, its summary and all of its screenshots on disk, and you have looked at each screenshot.

## 3. Shape the entries

An **entry** is one outcome the audience can follow. It is usually one issue; several merge requests behind one effort (a lint burndown, a migration in slices) form a single entry.

Write three texts per entry, in the audience's words and in sentence case:

| Field     | What it says                                      | Shape                                                   |
| --------- | ------------------------------------------------- | ------------------------------------------------------- |
| `what`    | The change, as the title in the list              | A few words: "Customers manage their own creditors"     |
| `did`     | What happened, as the headline on the stage       | One sentence, two lines at most                         |
| `benefit` | The business value: what a user or the team gains | One sentence that fits on one line, about 90 characters |

Take the benefit from the issue. When the issue gives none and you infer it from the merge request, say so in the final report.

Give each entry a **size**:

- **major**: a new capability a user can see, or a change that touches the whole codebase.
- **minor**: everything else.

What an entry shows on the stage follows from what it carries:

- **A demo link** (`demo`): the route on DEV where the change can be shown live. Add it when the change is merged and is visible behaviour in the app at `devUrl`. The stage links to the first route only, so put the route where the demo starts first; further routes are listed in the notes.
- **Images** (`media`): a before/after pair becomes a slider; a single screenshot is shown as it is. Give each a short `name`, a `caption` that starts with `<b>Notice:</b>` and tells the audience where to look, and its `route` when confirmed.
- **Neither**: the page shows a "No visual change" illustration. This fits tooling, refactoring, tests and agent instructions.

Put what only the presenter needs into `prep`. The notes view shows it in three columns:

| Field    | Column                    | What it holds                                                                                                                                                                                                                                                                                                             |
| -------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `done`   | What was done             | Three to five lines, each one thing that was built or changed and starting with a past-tense verb: "Added the list with server-side paging and sorting." Put the decisions and caveats the presenter may be asked about last. Take them from the merge requests' Summary.                                                 |
| `path`   | Click path                | The steps of a demo. Each is `<b>Control.</b> Details`: the control or menu path to click in bold, then one sentence on what to do and what appears. The page puts the details on their own, dimmer line. Take the route and labels from the code and the merge request, and set `notVerified` unless you drove the path. |
| `before` | Have ready, below the path | What must be in place before the demo: the account, the data, an open tab.                                                                                                                                                                                                                                                |
| `work`   | Issues and merge requests | One group per issue: `issue` (`key`, `title`, `url`) and under it `mrs` (`ref` such as `!412`, `title` without the issue key, `url`). A merge request belongs to the issue whose key is in its branch name. Merge requests without an issue form one last group that has no `issue`.                                      |

The page picks the icon of each link from its host: Linear, GitLab or GitHub. Give a pull request on GitHub the `ref` `#412`.

Done when every piece from step 1 sits in exactly one entry, and every entry has its three texts, a size and its prep notes.

## 4. Build and publish the page

Assemble a folder in the temp directory:

```
data.json    this review's data
img/         the screenshots and avatar.png
```

`data.json` follows the shape of [`page/data.example.json`](page/data.example.json), a made-up review; read it before writing yours. Beyond the entries it holds:

- `date`: the review date as `DD.MM.YY`.
- `cycle`: the number of the current Linear cycle, from `list_cycles` with type "current" for the team most of the issues belong to.
- `name`: the presenter's first name, from `git config user.name`.
- `avatar`: `img/avatar.png`, downloaded from the `avatar_url` of `glab api user` with its size parameter set to `s=512`.
- `dev`: the `devUrl` setting.
- `kpis`: three figures, as whole numbers; the cover counts each one up. **PRs** is the count of merge requests merged in the window, **Issues** the count of distinct Linear issues behind them, **Story points** the sum of those issues' estimates.

Image paths in `media` are file names inside `img/`; `w` and `h` are the pixel size.

Then build the page:

```bash
~/.claude/skills/sprint-review-prep/build-page.mjs "$OUT"
```

The script checks `data.json` against what the template reads, copies the template in as `index.html`, and prints the files to publish. Fix every error it reports and run it again; weigh each warning.

Publish with the Artifact tool: `index.html` as the page and the printed files as supporting files, with a description that names the review date. Where no Artifact tool is available, run the script with `--inline`, which puts the data inside `index.html` so the page opens from disk, and copy the folder to `sprint-review/<date>/` in the home directory.

Done when the script exits clean and the page is published with every file it printed.

## 5. Report

Finish with:

- the link;
- the entries in one line each, grouped as major and minor;
- every click path still marked not verified;
- every benefit you inferred because the issue gave none;
- issues without an estimate, since they make the story points a lower bound.
