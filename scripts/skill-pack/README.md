# UI system skills

Extract the whole ZIP. Keep the skill folders together so the agent can find the catalogues, component examples and shared checks. Installation runs offline with Node.js 22 or newer.

From the extracted directory, choose one command.

- For a single project, run `node install.mjs --cwd "/path/to/your/project"`. On Windows use a path such as `node install.mjs --cwd "C:\Projects\My app"`.
- For all your projects, run `node install.mjs --global`.

Both commands install into `.agents/skills` for Codex and `.claude/skills` for Claude Code under the project or your home directory. To install manually, copy the folders inside `skills/` into your agent's skills directory. Keep any local changes when merging.

Restart your agent and open your project. Try this prompt in Codex.

> $ui-system Choose components for a searchable multi-select filter toolbar with a calendar and expandable meeting cards. Show the props before editing.

In Claude Code start with `/ui-system`. In another editor, point the agent at `ui-system/SKILL.md` in the installed skills directory.

The pack provides guidance, examples and verification scripts. Adding components separately requires access to the [registry](https://d4rkninja.github.io/arcui-alpha/#/installation). Browser checks need a running app, Playwright, Chromium and, for accessibility, @axe-core/playwright.

For updates, extract a [fresh ZIP](https://d4rkninja.github.io/arcui-alpha/r/ui-system-skills.zip) into a new folder. Run the same command to add missing files and list differences. Back up customizations before adding `--overwrite` to replace differing files.
