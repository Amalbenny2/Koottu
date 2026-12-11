# Koottu — Design and Product Playbook

Koottu's ambition: a pet-parent product people anywhere in the world open
every day, built to the standard of a world-class design and engineering
team. This document is the standard every screen is judged against. It is
a living document: when a screen changes, it changes to meet this, or this
changes with a written reason.

## What Koottu is, psychologically

Three well-understood human loops meet in one product:

1. **Pet parents think of their pet as family.** Photos of their pet are
   emotional objects, not content. Design consequence: the pet is the hero
   of every screen — big photos, the pet's name first, the parent second.
   Anything that makes a parent feel their pet is presented badly (bad
   crops, slow loads, lost photos) breaks trust instantly.
2. **Instagram taught the world a visual grammar.** Stories on top, a
   vertical feed, double-tap to like, tabs at the bottom, creators one tap
   away. Design consequence: never make a user relearn a gesture that
   already lives in their fingers. Use the grammar, with Koottu's own
   colours, type and artwork — familiarity without copying.
3. **Dating apps (Arike, Hinge, Bumble) run on hope plus safety.**
   Discovery is exciting; strangers are risky. Design consequence:
   interest is mutual before chat opens, declining is silent and private,
   reasons ("why you see Luna") are shown honestly, block/report is always
   one tap away, and meeting is steered to public places. For pets the
   stakes include an animal's welfare, so safety cues are part of the
   brand, not fine print.

## Principles

1. **The pet is the hero.** Photo first, chrome second. No UI element may
   compete with the pet's photo on a card or profile.
2. **One primary action per screen.** Every screen answers "what is the
   one thing I do here?" in under a second.
3. **Familiar grammar, own identity.** Gestures and layout patterns match
   what users already know; colours (forest, sage, coral on ivory),
   typography (Poppins/Inter/Manjari) and the paw-heart mark are Koottu's.
4. **Trust is a feature.** Show why a pet is recommended, what is private,
   who can see what, and what happens next — before the user has to ask.
5. **Kind by default.** Declines are silent, blocks are total, reports are
   easy, and no design may shame, pressure or dark-pattern a user.
6. **Fast is respectful.** First content fast on a cheap phone and a slow
   network; images fade in, never pop; skeletons instead of spinners.
7. **Global from day one, local in feel.** No hard-coded region lists, no
   idiom that only one state understands. Location is the user's own
   city/area in their own words; Kerala is home, not a boundary.
8. **Accessible is world-class.** 44px touch targets, visible focus,
   contrast that passes in sunlight, reduced-motion respected, Malayalam
   and English type both set properly.
9. **Every element earns its place.** If a label, chip or button does not
   help the user decide or feel something true, it is removed.
10. **Measure, then polish.** Each release is verified with automated
    browser flows and screenshots at phone width before it is called done.

## Per-surface standards

- **Feed:** stories bar first (people before posts), post header = avatar,
  name, place; like is one tap and double-tap; comment count always
  truthful; nothing in the feed the user cannot act on.
- **Discover:** one pet at a time, full-bleed photo, three actions only
  (Pass, Note, Interested), and an honest "why you see this pet" card.
- **Matches and chat:** a match is a celebration, once; chat opens with a
  safe first-step suggestion (a playdate in a public place), never with
  pressure to share personal details.
- **Profile:** the pet's personality (traits, looking-for) reads in five
  seconds; the parent is present but secondary.
- **Create:** one photo, one caption, one audience choice; metadata is
  stripped before upload and the user is told so.
- **Empty states:** every empty screen says what will appear there and
  offers the one action that fills it.

## Change log

- **AI companions (Dec 2026):** Koottu has AI companion characters for
  cold-start warmth. They are labelled everywhere ("AI companion" badge
  in the feed, strip and profile), they post once a day, welcome new
  members and chat in their own companion chat. The database itself
  refuses to match them, keeps them out of Discover, and their chat
  refuses meetings and contact sharing. Engagement never comes from
  deception.
- **Pass 1 (Dec 2026):** location is global — "City / area" is free text
  with suggestions everywhere it is asked, Discover matches it
  case-insensitively, and copy no longer says "district". Feed post
  headers show the pet's place under the name (the Instagram grammar).
  Press and image-fade micro-interactions added across buttons, tabs
  and cards.

## Relevance Pass (Dec 2026) — the wedge and the signature UI
- **Wedge:** "Find a safe walk / play buddy near you this week." Home leads
  with the Today hero and one primary action; the feed below is proof/trust.
- **Signature pieces:** walk-trail Today hero with arch-framed pet photo,
  playdate **ticket card** (perforated stub, both pets, public place,
  safety check-in), honest compatibility chips (facts only, never an
  invented match percentage), floating pill bottom nav on phones.
- **Trust is visible:** verified-parent badge is staff-set only, vaccination
  status is shown, location is area-only everywhere, plans default to public
  places. AI companions stay labelled and below the hero.
- **Habit loop:** daily walk log + streak, weekly playdate prompt, next plan
  on Home. No fake notifications; push is deferred until hosting exists.
- **Metric:** completed walks/playdates per week. Likes are vanity.
