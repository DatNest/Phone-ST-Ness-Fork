# Phone-ST-Ness-Fork
## Ness v2.58.0 — RP SMS ↔ phone synchronization

- On **every phone open**, rescan saved roleplay posts (including narrator cards)
  for explicitly sent or received text messages. No new model requests or
  injections into the RP context are required.
- Both directions use the existing unified contact/SMS store: an NPC texting
  the player appears **incoming**, a user-authored RP post texting an NPC
  appears **outgoing**. NPC-to-NPC messages remain private.
- Recognizes quoted SMS, simple text after a colon, nearby named recipients,
  and a limited previous-RP-turn phone conversation. Ambiguous situations,
  unsent drafts, voice dialogue, and text within `<think>`/code blocks are
  deliberately ignored.
- Preserves explicit `tel:sms`/`tel:out` tags without duplicating them. RP text
  is not rewritten. Reactions/hiding for inferred SMS live in chat metadata;
  source RP posts are never deleted by phone UI actions.
- No invented phone numbers, manual new-account registration, or messages
  authored on the user's behalf by a narrator.
- Automated source-only tests: `node --test tests/rp-sms.test.mjs`.


### RP → Social synchronisation (v2.59.0)

Opening the phone or receiving/editing RP messages re-scans **saved RP posts** for
confirmed social activity. In addition to existing `tel:tweet`, `tel:insta`,
`tel:chan` tags, explicitly published or seen posts can be recognized from
ordinary prose. X, Instagram and named news/channel sources share their
existing app data stores. Quoted content is preferred; a concretely described
photo or an attributed news summary can also be imported. Vague references
with no identifiable author/source or content are skipped, not invented.

The same source post is only imported once, including after restarting or
re-opening the phone. Substantially similar content by the same author on the
same platform is suppressed. RP-established posts survive regular feed refresh;
AI-generated posts are also compared against existing ones.

Phone contacts and RP SMS still use the canonical identity/thread store;
confirmed prose SMS and `tel:sms` duplicates are reconciled. The player is not
made to post by narrator-authored text. No main-chat prompt injection is
required. This parser does not automatically draw images from descriptions.

### Ness 2.60.0-ness.18 — on-demand AI story clock

The phone reads the latest five RP posts and available external HTML metadata only on opening after a content change. Manual refresh reads eight posts. Cached results (including unknown date/time) live in chat metadata. Edits/swipes invalidate the signature; switching chats or closing discards pending responses. No background clock requests. Choose an optional clock connection profile or inherit the phone profile. Historical per-message SMS timestamp tags remain independent. Transport cancellation depends on the selected provider.

### Ness 2.60.0-ness.19 — clock transport fix

Clock uses the existing phone generation transport, inherits the phone connection or a selected clock profile, bypasses social prefill and low output caps, and uses a 2048-token ceiling (including provider reasoning) with a single compact line response. Empty and incomplete responses get explicit errors. No automatic retries or new request triggers.

### Ness 2.60.0-ness.20 — HUD clock integration

Extracts the HUD scene record before truncating long messages, drops unrelated HUD data from the model context, and reads complete current HUD date/time locally without a model call. Later RP posts without complete HUD still use AI, with the last explicit HUD as evidence. Invalidates previous clock cache schema. If AI returns no clock, labels the last known HUD separately.

### Ness 2.60.0-ness.21 — clock context depth and inherited budget

Choose 1–50 recent RP posts (default five) in clock settings; automatic and manual sync use the same count. A depth change invalidates the clock cache on next explicit sync. The response budget comes from the Connection Manager profile's completion preset, or live SillyTavern generation settings when no preset budget is available. HUD shortcut and no-background behavior remain unchanged.


### Ness 2.60.0-ness.22 — upstream port, part 1

Ports notes with drawing/search, CSS palette editor, battery/viewport, calendar/birthdays, multi-reactions with local emoji, image aspect and incomplete external-block safeguards. Existing Ness story clock and per-chat appearance remain. This is a partial upstream port; stickers, media, NPC reactions, polls, Stories questions and other remaining upstream features are not included yet. No SP Imagen-specific phone integration.


### Ness 2.60.0-ness.23 — local story clock

Default mode reads literal start/end markers for time and optional date in the latest two actual RP posts, including supported raw/ExtBlocks metadata. Numeric 24-hour time only, no AI requests or stale AI cache. Legacy AI/HUD mode is opt-in. Clock settings are extension-wide; values are resolved separately per chat. No artificial clock advancement.

### Ness 2.60.0-ness.40 — hand over the phone

During a connected call, hand the phone to a nearby non-player character by name (suggestions from the current cast/contacts; manual input allowed). Optionally set a topic. The first handoff and each Continue click generate a single bounded exchange (2–6 spoken turns) between the holder and remote contact; Take back restores manual player speech. No background loop, no generated player speech, no new contacts or automatic bank actions in delegated mode. Speaker identities and handoff markers persist in call history, private RP journal and current-call injection. Old call transcripts remain readable. Actor-specific phone activity includes only the portions of calls in which the actor participated.

Source tests: `node --experimental-default-type=module --test tests/call-handoff.test.mjs`.


### Ness 2.60.0-ness.41 — Atelier

Per-chat creative blog, adopt/YCH/digital storefront, commission queue, audience activity and earnings. Create a listing manually (image or description); set commission price, typical tip, monthly support and optional funding goal in page settings. Payments use the existing bank, including currency conversion. Story-day checks run only while opening/refreshing Atelier. Recurring income and time-based orders require a known RP date. No real money, automatic player-authored posts or background polling. AI writes bounded fictional audience feedback, not prices or payments. Manual, semi-automatic and automatic commission completion. Initial release uses a small stable fictional audience and Russian UI; image-only feedback uses the title unless a description is provided. Source test: `node --experimental-default-type=module --test tests/atelier-core.test.mjs`.

### Ness 2.60.0-ness.42 — Atelier image generation

Atelier entries now store a separate editable visual description. Draw or regenerate an existing artwork using the phone's shared image queue, selected image connection, style, text-to-tags mode and external image block; external block retries use the existing image-only / block+image picker. The prompt describes the artwork itself, not a photograph of its author. Manual image uploads remain available. No automatic image requests, automatic outfit injection, or extra sale/income on generation. Stop cancels or discards the pending result, and chat/app changes cannot attach an image to another chat. Older entries can use their caption as the initial visual description.