# skills
Collection of skills

Skills for coding agents.

| Skill | What it does |
| --- | --- |
| [sprint-review-prep](skills/sprint-review-prep/SKILL.md) | Builds the page a presenter shows in the sprint review, from merged merge requests, their issues and screenshots. |
| [sprint-review-prep-team](skills/sprint-review-prep-team/SKILL.md) | Builds the same page for a whole team: the merge requests of all its developers in all its repos, with the frontend and backend issue of one feature shown as one entry. |

To install a skill for Claude Code, copy or symlink its folder into `~/.claude/skills/`.

The two sprint review skills share one page template, build script and image script, which live in `sprint-review-prep`; the team skill links to them. Install both, and copy with `cp -RL` so the links become files.
