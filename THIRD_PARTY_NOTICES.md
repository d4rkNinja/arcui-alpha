# Third party notices

## Arc (https://uiarc.dev)

The free Arc components and blocks are MIT licensed according to Arc's published terms ("123 components and 15 blocks are free and open source (MIT)"). Their source is stored in this repository in the files headed `Vendored from Arc`, and the token names and motion API follow Arc's. The `arc` agent skill under `.claude/skills/arc` also comes from Arc. Arc Pro source is not included.

Local changes to vendored files:

- Imports rewritten to this layout; `useReducedMotion` comes from the shared hook.
- Literal spacing, radius, type, colour, layering and timing values replaced with tokens. `npm run vendor` re-applies the CSS rewrite; edits to `.tsx` files have to be reapplied by hand.
- `calendar.module.css`: outside days keep full opacity for contrast.
- `context-menu.tsx`: the trigger wrapper has `role="group"` and no `aria-expanded`.
- `chat-thread.tsx`: the message list keeps list semantics (no `role="log"`), and the read receipt stack is `role="img"` so its label is allowed.
- `money-input.tsx`: the currency button name starts with the visible code.
- `logo-marquee.tsx`: fictional brands with generated marks replace remotely loaded third party logos.
- `v2-avatars.ts`, `notification-center.tsx`: avatars are generated locally (glossy orbs) instead of loading remote photos.
- `avatar-group.module.css`: the hidden name measurer is clipped so it cannot widen a narrow page.
- `json-viewer.module.css`, `treemap.module.css`: number and tile value colours raised to pass contrast.

MIT License, Copyright (c) Arc. Permission is granted to use, copy, modify, merge, publish, distribute, sublicense and sell copies, provided this notice is included. The software is provided "as is", without warranty of any kind.

## Original items that follow public previews

The components, blocks and screens written in this repository for Arc Pro use cases contain no Arc Pro source. Their layouts and much of their sample copy follow the public preview pages closely. Arc Pro is a paid product, so review this, and replace the sample content with your own, before publishing or redistributing these items.

## Map data

`src/blocks/analytics/region-map-states.ts` is derived from [us-atlas](https://github.com/topojson/us-atlas) (ISC, Copyright Mike Bostock), built from US Census Bureau cartographic boundaries.

## Skills installed for development

`animate` (emilkowalski/skills), `motion-design` (LottieFiles/motion-design-skill), `design-taste-frontend` and `taste-copywriting` (Leonxlnx/taste-skill). Each keeps its author's licence; they are development guidance and are not part of the registry.

All three sources are MIT licensed:

- Copyright (c) 2026 Emil Kowalski
- Copyright (c) 2025 LottieFiles
- Copyright (c) 2026 Leonxlnx

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE.

## Packages

See [documentation/LICENSE-AUDIT.md](documentation/LICENSE-AUDIT.md). Fonts Inter and Geist are under the SIL Open Font License through `@fontsource-variable`.
