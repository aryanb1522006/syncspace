# SyncSpace visual implementation spec

This spec was extracted from the three accepted concept images in `docs/design/` before React implementation.

## Color lock

The landing page, sign-in screens, and signed-in app share the color tokens in `client/src/styles.css`. The landing page references those tokens in `client/src/landing/hybrid.css`.

| Token | Value | Role |
|---|---:|---|
| Page | `#101310` | Page background |
| Surface | `#181c18` | Cards, sidebar, and sign-in panels |
| Raised | `#202620` | Form fields and nested cards |
| Line | `#353e34` | Dividers and card borders |
| Ink | `#f0f3eb` | Headings and primary text |
| Copy | `#d0d8cd` | Body text |
| Muted | `#aab6a9` | Secondary text |
| Lime | `#e3f16a` | Primary actions, scores, focus, brand mark |
| Green | `#a2e3be` | Accepted applications and completed tasks |
| Amber | `#f3ce86` | Pending applications |
| Violet | `#c7ccff` | In-progress tasks and forming projects |
| Red | `#ffb5a9` | Errors, rejected applications, and destructive actions |

The original light concept in `docs/design/` is superseded by this theme.

## Typography

- Manrope variable family, with system sans-serif fallback.
- Display: 56–68px / 0.98, weight 800 on landing; 42px / 1.08 in app headers.
- Section: 28–36px / 1.15, weight 750–800.
- Body: 15–18px / 1.55, weight 400–500.
- App controls: 13–15px / 1.2, weight 600–700; never browser-default control type.

## Layout and containers

- Landing: centered headline and account actions, with a three-step overview beneath.
- App: 224px fixed sidebar, flexible content, optional 264px right rail.
- Recommendation cards reflow to keep the project action and deadline visible on narrow screens.
- At 1000px and below, right rails move beneath the content. At 760px and below, a top bar provides account actions and the bottom navigation includes Post.

## Components

- Primary button: lime fill with dark text and a 9px corner radius.
- Secondary button: outlined surface with light text.
- Project row: thin outline, 14px radius, horizontal anatomy; expanded breakdown separated by a single line.
- Match ring: code-native conic progress ring with centered score.
- Orbit mark: small code-native circular brand/skill motif; no rasterized UI.
- Sidebar: dark rail with a lime indicator for the selected route.
- Task board: neutral To do, violet In progress, and green Done column accents.
- Icons: Lucide outline family at 18–22px, stroke 1.8–2, currentColor.

## Allowed first-viewport copy

Landing and dashboard visible copy is limited to the text specified in the concept prompts and user brief. No eyebrow, kicker, badge, pricing claim, testimonial, or invented metric is added.

## Motion

- 160–220ms hover/expand transitions.
- The landing background uses a static CSS grid.
- All motion stops under `prefers-reduced-motion`.
