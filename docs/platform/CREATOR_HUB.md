# Creator Hub

Open [/creator-hub](/creator-hub) in Toolkit. The existing Studios route now links eight workspaces in a single page. The writing draft stays in memory while the Hub is open.

## Discovery

The library has 182 original openings in 12 niches, including the 38 previous entries. New writing lives in modules/studios/src/creator/originals.ts. Keep IDs stable so saved plans continue to work. Each opening has a platform set, tone and objective. Editor guidance and calls to action are shared by objective. The 1,000-opening target needs further editorial work. Translations, filters and template substitutions do not count as additional hooks.

Search by word or phrase, choose filters, or open **Find hooks for my brand**. Industry, platform and objective select compatible prompts. Words in the audience and product fields help order them. Pick one of three content ideas to seed the draft. Anyone can revise the hook, context, main content and call to action. The matcher runs locally and has no performance or trend data.

The grid, list and horizontal swipe views share results and favorites. The first six entries render immediately. Load six more on demand. Each card links to a three-part illustrated preview with playback and manual stepping. The hero uses original SVG illustrations, navy, teal and amber. The CSS motion stops after two cycles, pauses when off screen or hidden, and can be paused manually. Reduced motion suppresses the hero animation and starts the preview paused. Editing areas have no decorative animation.

## Production

1. Start with an idea, hook, brand brief or one of ten editable script templates. Review the guidance, suggested length and any product claims before recording.
2. Turn populated script sections into shots. Reorder up to 50 scenes and specify framing, seconds, on-screen text, visual notes, voice-over and recording status. Open the teleprompter from the storyboard to rehearse the edited voice-over. Switch between the script and the edited voice-over. The recorder displays the version selected for rehearsal. Speed, type size, mirroring, keyboard playback and browser-supported fullscreen are available.
3. Open **Record & edit** to load the existing recorder. Capture begins only after an explicit start. Choose **Edit this recording** to put the take on the Video Studio timeline. Pause on a suitable frame and choose **Use preview frame** to send a PNG to Design Studio. Photo Studio can also open that source frame. The frame has preview resolution. Editor changes are independent. Download media and projects before switching workspaces or leaving the page.
4. Write the caption, adapt suggested tags, download the text draft and plan a date in the monthly calendar. Export media from the respective studio. Posts are planned manually. Toolkit does not publish or schedule background work.

## Local data and languages

Only the optional studio.creator.planner key retains favorites and up to 366 posts on the device. It appears in My Data. Disabling retention removes the copy after confirmation. Import validates bounded, versioned JSON and asks before replacement. Brand briefs, draft writing and recorded files are excluded from that preference. Including a product in a planned post saves the post title when retention is enabled.

English, Telugu, Hindi, Spanish and Arabic each have all 182 openings across 12 niches. The 728 translated openings are drafts. Language selection uses the shared Toolkit locale. Select **Show English originals** to compare the original wording alongside the translation. English, localized and customized text are searchable. Arabic follows the RTL shell. Some instructions and technical controls remain in English. Native editorial review is outstanding.

## Verification

Run the studio unit suite and the creator-hub and hook-explorer Playwright specs with the built web app. Checks include unique keys, all 728 translated lines and their placeholders, all 192 industry, platform and objective combinations, clipboard, filters, reduced motion, leap-day planning, invalid imports, optional retention, script and storyboard edits, teleprompter controls, exported text and actual PNG dimensions and colors after recording a synthetic stream. The media and premium-video specs test recording and encoded media separately. Browser emulation cannot establish physical camera behavior, native screen-reader usability or universal codec support.
