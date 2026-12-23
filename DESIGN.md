---
published: false
name: Ergun Kodesh home
colors:
  navy: "#2C3E50"
  navy-800: "#24303F"
  navy-50: "#EEF2F6"
  mist: "#9BB5CF"
  mist-100: "#E4ECF4"
  orange-700: "#9E570F"
  orange-50: "#F9EFE3"
  sky: "#6AB5FF"
  ink: "#2B2A29"
  rule: "#CED2D6"
typography:
  display: { fontFamily: Montserrat, fontWeight: 700 }
  body: { fontFamily: Mulish, fontSize: 1.0625rem, lineHeight: 1.5 }
rounded:
  button: 3px
---

# Design

The Ergun Kodesh Design System decides color, type, shape and voice. This file records what this site does with it. `assets/site.css` holds the values; if the two disagree, the CSS is right.

## Overview

Calm, plain and welcoming. The one thing to remember is **the two doors**: one navy front, split down the middle, with "Saturday" on one side and "Sunday" on the other, set as large as each door allows. Below them runs a warm strip with the address, the step both doors open onto.

## Color

| Pair | Contrast | Use |
|---|---|---|
| ink on white | 14.3 | body text |
| white on navy | 11.0 | doors |
| mist on navy | 5.2 | the hour |
| navy on white | 11.0 | headings, links, buttons |
| orange-700 on orange-50 | 4.8 | "Get directions", the one orange action on the page |
| orange-700 on white | 5.5 | link hover |

Focus rings are navy on light surfaces and sky on navy. Brand orange `#C7711A` is not used: at these sizes it is too light to read.

## Type

Montserrat Bold for headings, the days and the address. Mulish 400 and 700 for the rest. Three WOFF2 files, Latin only, 21 KB together, served from this site (SIL Open Font License, texts beside them). Arial is adjusted to their size, so nothing moves when they arrive. The next date is written before pictures load, for the same reason.

The day is sized from the width of its door (`19cqi`), so "Saturday" nearly fills it at every width.

## Layout

One centered column, 1140 px at most, 20 px side margins. The doors run to the window's edges while their words stay on the column.

The doors stay **side by side on a phone**. That keeps both choices in the first screen, with neither congregation first in a list. They stack only when someone enlarges their text. In narrow doors both names take two lines, so the days line up.

"What a visit is like" answers the same questions in the same order for both. On wider screens the rows line up across the two columns.

## Shape and motion

3 px corners on buttons. No cards, shadows, gradients or patterns. Color fades of 200 ms on links, off under reduced motion.

## Imagery

The two official badge logos, white on navy, never redrawn. No photographs yet: this repo holds none of either congregation, and a stock photo of people may not stand in for them. A real photo of the building or of both congregations would fit between the doors and "What a visit is like". Keep it under 200 KB.

The share picture and icons are drawn by `_tools/images.mjs`. The tab icon is the letters EK in Montserrat, which is type and not a mark.

## Decisions

- **Two stacked white cards under a navy header** (the review draft) lost. On a phone the second congregation fell below the first screen, and it looked like any two-item list.
- **A photo-led header** lost for now, because there is no photo to use.
- **A menu** was left out. The page has one job and two exits.
