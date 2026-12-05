# Roadmap: social features (Instagram-style) and matching features (Arike-style)

Koottu uses familiar patterns from these kinds of apps with its **own** design, name and artwork. It does not copy either app's screens, icons or branding.

## Already working (tested on the local stand-in)
Profiles, several pets per account, photo posts, likes, double-tap like, comments, quick reactions, emoji picker, follow and private accounts, notifications, discover with filters, interest with a note, mutual match, chat, playdates, block, report, moderation, stories (24 hours) with a stories bar, full-screen viewer and viewers list, AI companions (labelled, daily posts, welcome, companion chat; never matched).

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
