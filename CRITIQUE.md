# Koottu — Maximum Criticism and the Relevance Pass

Written 11 December 2026, at Amal's request: criticise Koottu as hard as the
world's best product critics would, then fix what the criticism proves.
No flattery. Every criticism below is paired with the concrete solution
implemented in this pass, or honestly marked as planned/deferred.

## The verdict

The problem is real. The product, before this pass, was not yet necessary.

Pet loneliness, finding a safe playmate, and trusting a stranger with your
animal are genuine problems in every city on Earth. But Koottu answered them
with "Instagram, but for pets" plus "a dating app, but for pets". Nobody
needs another feed. A pet parent already has Instagram for photos and a
WhatsApp group for local pet people. If Koottu had disappeared, nobody's
week would have broken. That is the relevance gap this pass exists to close.

**The wedge, from now on: "Find a safe walk / play buddy near you this
week."** Walks happen daily, so the loop can be daily. The feed stops being
entertainment and becomes proof and trust: real pet, real parent, real life.
Success is no longer downloads or likes. Success is **walks and playdates
actually completed per week**.

## The criticisms, and the solutions

### 1. No sharp wedge — ten features, no reason to switch
Feed, stories, likes and comments are commodities. They are table stakes,
not a reason to install anything.
**Solution (implemented):** Home now leads with a Today / walk-first hero and
one primary action — find a walk buddy — with the feed below it as proof.
Discover is renamed in spirit to walk buddies, ranked by compatibility, not
recency. Landing copy leads with the wedge, not "a social world".

### 2. Matching is low-frequency, so retention dies
Nobody needs a *new* pet match every day. Dating apps survive on daily hope;
pet matching has no such loop, so a match-only app is opened monthly and
deleted.
**Solution (implemented):** a daily walk log with a streak, a weekly playdate
prompt, and walk plans as a first-class plan type. The habit is the walk;
the match is how the walk gets company. Push notifications would help and
are honestly deferred — they need hosting and are not faked.

### 3. Cold start is brutal, and "for the world" makes it worse
A social app in an empty city is a dead app. A thousand users spread across
the planet is zero users anywhere. Density beats geography, always.
**Solution (implemented + planned):** the product now asks for area-level
location and walk-time, so even a small local group can find each other this
week. The operating rule, written into ROADMAP.md: win one neighbourhood
(about 100 real pet parents, offline meetups, vet/groomer partners), then
repeat the playbook city by city. Global is the result of winning locally
many times, not the starting point. No code can manufacture density; this
part is operations, and pretending otherwise would be dishonest.

### 4. AI companions hide the cold-start problem; they do not solve it
Labelled companions make the app feel alive, but a user who chats with an AI
and never meets a real pet parent still churns. Worse, over-relying on them
teaches users that Koottu is where pets are not real.
**Solution (kept, bounded):** companions stay labelled everywhere, stay out
of Discover, can never match or meet, and are visually demoted below the
walk hero on Home. They are a welcome mat, not the house.

### 5. Trust is the real product, and it was the thinnest part
Fake pets, breeding misuse, stolen photos, location privacy, a woman meeting
a stranger "for the dogs" — safety is the product. A cute UI over weak trust
is a liability, not a brand.
**Solution (implemented):** vaccination status and temperament / good-with /
walk-time fields on every pet; a staff-only verified-parent badge (only a
moderator can set it — users cannot self-verify); area-only location copy
everywhere ("exact location is never shown"); public-place defaults and a
safety check-in on confirmed plans; block/report remain one tap away on
profiles, posts and chat. Moderation is still human and still free-cost,
which caps how fast this can scale — stated plainly, not hidden.

### 6. The design was pleasant, not unique
Forest/sage/coral and the paw-heart are a good identity, but colours are not
uniqueness. Uniqueness is an interaction nobody else has. Generic cards plus
a generic bottom bar read as "another social app" in three seconds.
**Solution (implemented):** a signature visual language — the walk-trail hero
with a dashed trail and arch-framed pet photo, the playdate **ticket card**
(perforated edge, both pets, public place, check-in), compatibility reasons
as honest chips on a full-bleed pet card, a floating pill bottom nav, and
empty states that always offer the one action that fills them. Familiar
gestures stay (stories tray, double-tap like, tabs) so nobody relearns
anything. 44px targets, skeletons, fade-in images and reduced-motion
respect are kept and extended.

### 7. Compatibility was claimed, not shown
"Why you see this pet" existed, but ranking was mostly same-city plus
recency, and the fields that actually decide whether two pets get along —
temperament, size, energy, walk time, vaccination — were partly missing.
**Solution (implemented):** migration 0007 adds temperament, good-with,
walk-time, vaccination and walk-buddy fields; Discover ranks by an honest
compatibility score (area, energy, size, walk time, temperament, trust
signals) and shows the reasons in plain words. No black-box "98% match"
theatre: every reason shown is a fact the parent entered.

### 8. Two audiences, split focus
Passive scrollers and active match-seekers want different apps. Serving both
weakly loses to serving one completely.
**Solution (implemented):** the active parent is now the primary user. Every
screen answers "what is the one thing I do here?" — find a buddy, log the
walk, confirm the plan. Browsing still works, but it serves the wedge.

### 9. Free cost fights world-class, and nobody said so
Hosting, push, maps, image bandwidth, moderation time and app-store presence
all cost money or labour. "World-class at zero cost" is a slogan, not a plan.
**Solution (honest limits):** this pass stays inside the free stack (Supabase
free tier, installable web app, no maps SDK, no push) and names what is
deferred and why in ROADMAP.md: push notifications, distance search, native
apps, payments. Monetisation is undecided and must be decided before scale —
the credible options are local partner listings (vets, groomers, pet
cafés) and a supporter tier, never selling pets or breeding.

### 10. The name does not travel, and the app was unproven where it counts
"Koottu" is beautiful in Malayalam and hard to spell, search and pronounce
elsewhere. And before this pass the app had still never run on the real
Supabase project, on Windows, or on a real phone — a world-class claim
cannot survive that gap.
**Solution (planned, not faked):** keep the name and the കൂട്ട് mark — identity
is an asset — but pair it everywhere with the plain-English wedge line so a
stranger understands it in five seconds. Verification in this pass is local
(typecheck, build, security tests, browser flows, screenshots); real
Supabase, Windows and real-phone checks remain Amal's steps, listed in
README.md. They are blockers for launch, not footnotes.

## What "good" looks like from here

- A new parent in a served neighbourhood finds a compatible walk buddy and
  completes a first walk within a week.
- Weekly completed walks/playdates per active parent rises; likes are a
  vanity metric and are treated as one.
- Every meeting starts in a public place, with area-only location and a
  check-in. Safety incidents are reviewed by a human, fast.
- The app feels like Koottu and nothing else within three seconds: trail,
  ticket, pet-first cards, honest reasons.

If those do not happen in the first neighbourhood, the honest move is to
change the wedge — not to add more features.
