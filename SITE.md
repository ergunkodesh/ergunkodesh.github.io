---
published: false
---

# Ergun Kodesh

Live: https://ergunkodesh.org   Repo: ErgunKodesh/website (public)   Stack: plain HTML and CSS on GitHub Pages, no build step

## What this site is for

Someone comes across the name Ergun Kodesh and needs to find the right congregation, the right day and the way there. The home page settles that and hands them to the congregation's own site.

## Audience

A first-time visitor on a phone, often on the way, who does not yet know that two congregations share the building.

## Brand relationship

Separate brand. The Ergun Kodesh Design System, Foundation tier. No HarpElle look or attribution.

## Voice

Warm, plain and sincere, the way someone at the door would say it. "We" and "you". Beth Messiah is always Shabbat or Saturday, never Sunday, with Yeshua, Tanakh, tallit and the other words it uses for itself, explained the first time. No emoji.

## Pages and their jobs

| Page | Visitor task | Success |
|---|---|---|
| `/` | Choose a congregation and a day | Opens a congregation's "I'm New" page, calls, or gets directions |
| `/404.html` | Recover from a wrong address. Also returns `/sed/...` addresses to the SED Dashboard | Reaches a congregation or the home page |
| `/prayer-video/` | Leave a name and email for a prayer clip. Unlisted | Sees the thank-you message |
| `/speaker/` | Send in a sermon presentation | Sees "Upload complete" only when the files were saved |
| `/sed/` | The SED Dashboard. Generated from SEDDashboard-v2, never edited here | |

## Where each fact comes from

Change a fact here only after it changes there.

| Fact | Source |
|---|---|
| Services start at 10 AM, Saturday and Sunday. Never give an ending time: Anchor Falls is usually done closer to 11, Beth Messiah closer to noon | Events pages of both sites for the start; Jason, 2026-12-23, for the ending |
| What the service is like, children, what to wear, parking, ramp | "I'm New" pages of both sites |
| 1981, North Milwaukee Christian Center, 2006, sister congregation | anchorfalls.org/about |
| Phones and address | Both sites and the design system |

Read on 2026-12-23. The day and time also appear in `404.html`, the description and share tags in `index.html`, and the share picture.

## A cancelled or special service

The notice at the top of `index.html` is hidden until needed; the comment beside it says how to show it. It takes itself down after its last day. `data-except` keeps "Next:" from naming a day with no service.

## Recorded decisions

- Analytics: none.
- Structured data: none until someone at Beth Messiah confirms the right type, so it is not labeled a church.
- `robots.txt` and `sitemap.xml`: none. See `prayer-video/README.md`.
- Page weight: under 100 KB for the home page, checked.
- Without scripts, the page loses only the "Next:" date.
- Dark mode: no. The design system has none for the websites.
- Portfolio audits: left out (Jason, 2026-11-26).

## Do not

- Use a stock or generated person to stand in for either congregation.
- Invent a mark for Ergun Kodesh. Its name is set in type.
- Give one congregation more room than the other.
- Put secrets, sermon text or people's contact details in this repo. It is public.

## History

- 2026-12-23: home page redesigned, SITE.md and DESIGN.md written.
