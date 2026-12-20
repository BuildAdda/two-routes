# TwoRoutes: UI analysis and v2 redesign

Compare side by side:

| | Original (`D:\two-routes`, branch `main`) | v2 (`D:\two-routes-redesign`, branch `ui-redesign`) |
|---|---|---|
| Website | http://localhost:3000 | http://localhost:3002 |
| API | http://localhost:4000 | http://localhost:4001 |
| Admin | http://localhost:3001 | (not started; `npx next dev -p 3003` in `apps/admin` if needed) |
| Database | `tworoutes` | `tworoutes_v2` (separate seed, separate Redis db 1) |

The redesign keeps all content in the CMS. Only components and styles changed, plus one new layout option ("Scroll journey") for the Steps block.

---

## 1. What holds the original back

**Visual hierarchy**
1. **Headings are light (weight 300/400).** Big headings have little presence, so every section looks equally important. The page reads like documentation, not a brand.
2. **The hero is a boxed, light banner.** It doesn't feel like the opening of a premium service; the first screen has no strong focal point or contrast.
3. **The page is almost all white/grey.** The only dark band is "Why TwoRoutes". Nothing creates rhythm as you scroll.
4. **Cards are flat** (thin border, no depth or hover), so there are no clear "click me" cues.

**Storytelling**
5. **"How it works" is a plain 4-card grid,** though it is the core sales story (address → shop → combine → ship). It is the most important section and the least memorable.
6. **The home FAQ showed account-support questions** (delete account, old records) instead of pre-sales ones ("Is the address really free?", "Which stores?").
7. **The testimonials block is hidden on home** (`visible: false`, sample names). That leaves no social proof on the page.

**Content and data issues (need client input)**
8. **The country count is inconsistent:** the hero and stats say **"190+ countries"**, the footer says **"248 countries"** (computed from lanes). Pick one source of truth.
9. **The footer shows placeholders:** "Office address will be added by the client", "+91 00000 00000", "[Legal entity name] · CIN [CIN] · GSTIN [GSTIN]". These must be filled before launch (legal requirement for an Indian business).
10. **Store cards are text only** (no logos uploaded). The grid looks empty.
11. **The orange CTA band is thin** and doesn't feel like a closing moment.
12. **The cookie bar covers content** on mobile (about a quarter of the screen); consider a compact version.

---

## 2. What v2 changes

### Design system (web app only, admin untouched)
- **Type:** headings are now extra-bold with tight tracking and fluid sizes. `h1` scales 32→60px, `h2` 28→44px.
- **Colour:** kept the client's teal / ink / amber palette, adding:
  - deeper "midnight" tones (`#06141b`) for dark sections;
  - a teal-to-amber gradient for highlights.
- **Surfaces:** `bg-mesh-dark` (midnight + soft teal/amber glows + faint grid), rounded-3xl cards, soft/float shadows, and hover lift on cards.
- **Buttons:** the primary CTA is a teal gradient with glow and a slight lift on hover. Secondary buttons are outline.
- **Eyebrows** are pill labels with an amber dot.
- **Scroll reveal:** sections fade up as they enter the screen. This uses the Web Animations API, so:
  - nothing is hidden without JS;
  - it is fully disabled for "reduced motion" users;
  - it causes no hydration issues.

### Sections
| Section | Original | v2 |
|---|---|---|
| Header | white bar | frosted glass, shadow appears on scroll, pill active link, gradient "Sign up free" |
| Hero (banner slider) | boxed light slider | full-bleed dark hero, image fades into the background, extra-bold headline, 2 CTAs, trust chips, progress-bar dots. All slider logic kept (swipe, keyboard, pause, a11y, click tracking) |
| Calculator | plain card | elevated card on a soft gradient strip |
| **How it works** | 4-card grid | **New: scroll journey** (see below) |
| Image + text | flat | glow behind the image, rounded, reveal |
| Services cards | flat cards | rounded-3xl, numbered badges, image zoom on hover, lift |
| Why TwoRoutes | dark band | mesh background, glass tiles, glowing icons |
| Stores | text-only cards | coloured monogram per store (until real logos are uploaded), hover lift, ↗ on external |
| Stats | light row | dark band with large gradient numbers |
| Countries | simple tiles | gradient code badges, hover |
| FAQ | flat list | rounded accordion, round +/× icon; **home now shows "Getting started" questions** |
| Final CTA | thin orange band | big rounded gradient card with a dashed "route" motif |
| Inner pages hero (`PageHero`) | light breadcrumb header | dark mesh hero, pill breadcrumb, glowing image |
| Footer | kept light (logo and BuildAdda credit are dark); more spacing only |

### Round 2 additions
- **Store ticker:** two rows of all store names scroll endlessly in opposite directions above the store grid. They pause on hover and stop for reduced motion.
- **Count-up stats:** numbers count from 0 to the CMS value when the band scrolls into view. The real text stays in the HTML for SEO.
- **Cookie notice:** a small floating card (bottom-left) instead of a full-width bar that covered content.

### The scroll journey ("How it works")
New Steps layout, **"Scroll journey (animated)"**. It is selectable in Admin → Pages → Steps block → Layout, and is set on the home page in the v2 seed.

The section pins a "live" scene on screen while the 4 step cards scroll past one per screen. Each card that reaches the middle completes the next part of the real process in the background:

1. **Sign up:** your Indian address card with Suite ID appears at the India warehouse node.
2. **Shop:** store chips (Amazon India, Flipkart, Myntra…) appear and parcels travel to the warehouse.
3. **We receive and combine:** the locker panel lists each parcel as photographed and weighed, and three parcels merge into one box.
4. **Ship and track:** the route draws from India to "Your home abroad", a plane flies along it, the tracking timeline ticks through to **Delivered**, and the destination pin lights up.

Also included:
- a progress bar (0→100%) and a "Step x of 4" label;
- the active card highlighted, others dimmed;
- on mobile, the scene pinned at the top and cards at the bottom.

How it is built:
- Card titles, text and images come from the CMS. The HowTo SEO schema and the CTA are kept.
- No new dependencies: a small rAF scroll hook plus CSS/SVG transitions.

Files: `apps/web/src/components/blocks/JourneySteps.tsx`, `StepsBlock.tsx`; the schema option is in `packages/shared/src/storefront.ts`; the admin option is in `apps/admin/.../BlockFields.tsx`.

---

## 3. Decisions for you / the client
1. **Style guide departure:** the preset says "Minimalism UI v2.2" (weights 300/400/600, flat). v2 deliberately uses heavier type, dark sections and glow. If the client wants to stay closer to minimal, the easiest dial-backs are:
   - lighter heading weight (`.h1-fluid` / `.h2-fluid` in `globals.css`);
   - `TONES.dark` back to plain navy (`blocks/shared.tsx`).
2. **Hero trust chips** ("Ships to N countries", "Free Indian address", "Pay in ₹ or $") and the "Check rates" secondary button are hard-coded in `BannerSliderBlock.tsx`. Confirm the wording, or I'll move them into the CMS.
3. **190+ vs 248 countries:** which one is correct?
4. **Footer legal/contact placeholders** need real data (Admin → Settings).
5. **Store logos:** upload them and the monograms are replaced automatically.
6. **Testimonials:** real reviews are needed before switching the block on (the v2 card design is ready).
7. **Journey scene sample text** ("Your name · Suite TR10001", store names, sample weights) is illustrative. Confirm it is OK.

---

## 4. Checks run
- `tsc` for web + admin: clean. `eslint` for web: 0 warnings.
- No hydration or console errors on v2 home (one pre-existing Next `<Image>` SVG size warning that the original also has).
- Screenshots: `D:\two-routes-ui\shots-orig\` (original) and `D:\two-routes-ui\shots-v2\` (v2, incl. `flow\stage-0..3-*.png` for each journey stage, desktop + mobile).

---

## Round 3: white theme + 3D journey (after feedback)
- **White, minimal theme (the client's choice):** every dark band is gone.
  - Hero, inner-page heroes, "Why TwoRoutes", stats, CTA and the journey are all light now, with soft teal/amber light (`bg-mesh-light`).
  - Headings are semibold (600, within the style guide's weights) instead of extra-bold.
- **Hero images are no longer cropped into.** The banner art is 3:1 on desktop (left third is empty white for text) and 4:5 on phones.
  - The hero now shows them at their own ratio.
  - On desktop it is at least 30rem tall; any extra crop comes only off the empty white left side.
- **3D journey:** rebuilt as a pure-CSS 3D diorama (no WebGL / extra library, light on memory). Scrolling slowly orbits the camera.
  - Sign up: the India warehouse and a floating address card.
  - Shop: store labels in the sky, parcels drop onto the floor.
  - Combine: a scanner sweeps, parcels merge into one box, and a result card appears.
  - Ship: the route draws, the box lifts off with a plane, flies and lands at the house door. The house lights up and tracking shows "Delivered".
  - Step rail above the stage. Motion is off for reduced-motion users.
