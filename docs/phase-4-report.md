# Phase 4 report · Replies and follow-up

January 1, 2027 UTC · 0.6.72

## Changed

- **One set of rules** for email imported in Tracker and for the optional Gmail script. A test keeps them the same. People who already use the Gmail script need to copy it again.
- A "no" is checked before everything else. Mail with unclear wording stays unlabelled.
- **Follow-up.** Tracker suggests a date five weekdays after applying. **I sent it** records the follow-up, so it is not suggested again. The site never sends a message.

## Evidence

| Milestone | Result |
| --- | --- |
| At least 15 messages, 90% precision | 21 of 22 labels right (95%) on 30 made-up messages written after the last rewrite. One rule changed afterwards, for the subject of a reply, and the result stayed the same. 21 of 22 messages that needed a label got the right one |
| 5 repeated or threaded messages | Passed. A repeat counts once, and a quoted receipt is not a new receipt |
| 5 follow-up cases | 7 passed |
| No false Applied | A receipt confirms an application only when one open application at that company fits |

The first rules were weak. They reached 63 to 71% on messages they had not been written for. They were rewritten, reached 85% on a third set, and were corrected again before the last set. All messages are made up by the same author as the rules, so real mail can do worse.

## Not done

- No real mailbox was read.
- Follow-up sending is manual by design.
