# Roadmap

## The wedge (Relevance Pass, December 2026)
Koottu's job is now one thing first: **find a safe walk / play buddy near you
this week**. The feed is proof and trust, not entertainment. Success is walks
and playdates actually completed per week, not downloads or likes. See
CRITIQUE.md for the full criticism this answers. Operating rule: win one
neighbourhood (about 100 real pet parents, offline meetups, vet/groomer
partners), then repeat city by city. Global is the result, not the start.

Koottu uses familiar patterns from these kinds of apps with its **own** design, name and artwork. It does not copy either app's screens, icons or branding.

## Already working (tested on the local stand-in)
Profiles, several pets per account, photo posts, likes, double-tap like, comments, quick reactions, emoji picker, follow and private accounts, notifications, discover with filters, interest with a note, mutual match, chat, playdates, block, report, moderation, stories (24 hours) with a stories bar, full-screen viewer and viewers list, AI companions (labelled, daily posts, welcome, companion chat; never matched), Relevance Pass (Today walk hero, daily walk log + streak, temperament/good-with/walk-time/vaccination fields, honest compatibility ranking, walk/playdate ticket card with safety check-in, staff-only verified-parent badge, area-only location copy; migration 0007).

## Planned, in this order
| Stage | What | Database change |
|---|---|---|
| 1 | ~~Stories (24 hours), story viewer, viewers list~~ Done (migration 0004) | Yes |
| 2 | Saved posts, several photos per post, explore grid, search, hashtags, edit caption, follower lists | Yes |
| 3 | Chat: photos, reply to a message, reactions, read receipts, typing indicator, instant delivery | Yes |
| 4 | Matching: profile prompts, like a specific photo or prompt with a note, more preferences, photo verification by a moderator | Yes |
| 5 | Short videos (reels) with strict length and size limits | Yes |
| 6 | Communities and events | Yes |
| 7 | Push notifications, full Malayalam | Yes |

## Limits of doing this free
Supabase's free plan (checked December 2026): 500 MB database, 1 GB file storage, 5 GB egress plus 5 GB cached, 200 concurrent realtime connections, and projects pause after 1 week without activity. Photos and especially video use storage and egress quickly.

## Not planned
Voice and video calls, live streaming, shopping, ads, algorithmic recommendations, paid tiers or payments, and breeding listings. These need paid services or approval first.

## Deferred, honestly (need money, hosting or a decision first)
Push notifications, distance-based search/maps, native iOS/Android apps,
payments/supporter tier, partner listings (vets, groomers, pet cafés).
Monetisation must be decided before scale; never pet sales or breeding.
