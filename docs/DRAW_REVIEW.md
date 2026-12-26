# Draw experience and permissions

25 December 2026 · [Interactive guide](https://heydraw.onrender.com/try) · [Selection specification](API.md)

## Decision

Use one equally weighted winning receipt per practice campaign. Close at capacity or on the first relevant data request at or after the deadline. A pause stops new entries and preserves the deadline. A partial draw selects from accepted receipts. A single receipt is selected automatically. An empty expired or cancelled campaign has no winner.

The reel is the default because it fits both short lists and large rosters. It shows a short sequence of positions ending at the recorded position. The wheel offers a spatial view for two to twelve receipts. Instant display is suitable for all sizes. A single entrant or a reduced-motion preference skips movement. Skipping and replaying never submit entries or select a different winner. A verified result always remains readable without animation.

The guide simulates full, partial, single-entry, empty, paused and cancelled states. It uses local numbered samples and the selection function. A fresh scenario may generate a new sample. It never writes campaign records. Real replays become available only after successful proof verification.

## Permissions and protections

| Action | Guest | Member | Administrator |
| --- | --- | --- | --- |
| Browse, inspect rules, run guide, view published results and verify a file locally | Yes | Yes | Yes |
| Read drafts, counts, recent events and support queue | No | No | Yes |
| Manage settings, rotate credentials, end sessions, save draws | No | Own only | Own only |
| Read or send a private support question | No | Own only | Own plus reply to queue |
| Join an open draw | No | Once per account after accepting rules | No |
| See a personal receipt and acknowledge a selected result | No | Own only | No participation |
| Create, publish, pause or resume | No | No | Yes, when state permits |
| Cancel an empty draw with a reason | No | No | Yes |
| Change a cover, add or remove photos | No | No | Drafts only |
| Become original owner | No | One-time setup with password, private operator code and no prior entries | No |
| Grant or revoke admin access | No | No | Original owner only, with password confirmation |
| Close own account | No | Password and username confirmation, receipts retained | No self-removal |
| Edit accepted tickets, change fixed terms, cancel after entry, choose a winner or reroll | No | No | No |

Role checks run on the server. Public result proofs reveal random receipt IDs. Keep the mapping to members private. Owner enrollment is separate from registration. Only the account recorded by the original setup can manage other administrators. Open **Admin → Admin access**, check the exact username with the account holder and choose **Review access**. Use a separate account with no entries. Confirm the change with the owner's password. Each change is logged and signs the affected account out on every device. After revocation that account can only enter draws created after the revocation. Delegation gives full operational access, including private support and claims. A future production team should separate publishing, support and independent review and require MFA.

## Alternatives considered

| Format | Decision |
| --- | --- |
| One receipt per account | Selected for practice. Identity and eligibility still need independent verification before prizes. |
| Weighted entries or paid boosts | Excluded. They change the published equal-chance rule. |
| Several winners without replacement | Defer until a sponsor defines inventory, ranking, acceptance and alternate policies. |
| Live operator stop button | Excluded. The operator would control timing. |
| Wheel, ticket reel and instant display | Available as views of one result. Never sources of new randomness. |

## Reference review

The review compared public source files and documentation. It did not benchmark or run the external projects. The design and implementation are original. The GitHub booth project derives from icelam and was reviewed separately for the event workflow.

| GitHub source inspected | Observed approach | Heydraw decision |
| --- | --- | --- |
| [thefiend/reactjs-lucky-draw](https://github.com/thefiend/reactjs-lucky-draw/blob/HEAD/src/components/DrawForm/index.jsx) | A draw form offers a skip control. | Expose Skip animation and respect reduced motion. |
| [alsatianco/spin-the-wheel](https://github.com/alsatianco/spin-the-wheel/blob/HEAD/wheel-engine.js) | The wheel filters participating segments and applies easing. | Use the final roster and decelerate toward a known index. |
| [backmeupplz/randymbot](https://github.com/backmeupplz/randymbot/blob/HEAD/src/helpers/raffle.ts) | Raffle state and winner publication are handled separately. | Keep entry, final selection and replay separate. |
| [SimonHoiberg/twitter-winner-picker](https://github.com/SimonHoiberg/twitter-winner-picker/blob/HEAD/src/components/wheel/Wheel.tsx) | The presentation tracks wheel movement and selected participant. | Resolve the roster position before starting motion. |
| [icelam/random-name-picker](https://github.com/icelam/random-name-picker/blob/HEAD/src/assets/js/Slot.ts) | A reel supports lifecycle callbacks and winner removal. | Use a bounded strip. Preserve every receipt for review. |
| [pyko/random-name-picker](https://github.com/pyko/random-name-picker/blob/HEAD/js/main.js) | A projector effect slows down between names. | Decelerate anonymous numbers without displaying personal details. |
| [GH-Event-Demos/random-name-picker](https://github.com/GH-Event-Demos/random-name-picker/blob/HEAD/src/assets/js/app.ts) | A booth interface connects a draw button to an animation lifecycle. | Make start and skip explicit. Keep visual effects short. |
| [fralonra/lottery-wheel](https://github.com/fralonra/lottery-wheel/blob/HEAD/src/index.js) | The wheel has configurable labels, duration and a draw action. | Constrain wheel labels to twelve legible positions. |
| [realDarkCode/raffle-draw-api](https://github.com/realDarkCode/raffle-draw-api/blob/HEAD/routes/ticket.js) | Ticket routes permit individual lookup and edits. | Keep receipts stable and prevent changes to accepted entries. |
| [vitozyf/lucky-draw](https://github.com/vitozyf/lucky-draw/blob/HEAD/src/components/LotteryConfig.vue) | An operator configures awards and counts. | Keep one result and explain capacity before publication. |
| [geekeren/Magpie-LuckyDraw](https://github.com/geekeren/Magpie-LuckyDraw/blob/HEAD/cypress/integration/user_journey.js) | A Cypress journey walks through setup and repeated starts and stops. | Test real operator flows and stable replay in Chromium. |
| [muzqi/canvas-luckyDraw](https://github.com/muzqi/canvas-luckyDraw/blob/HEAD/src/ES6/Sudoku.js) | Grid animation separates timing, item drawing and the landing index. | Prefer one-dimensional movement for small screens and long rosters. |
| [jwenjian/lucky-you](https://github.com/jwenjian/lucky-you/blob/HEAD/src/App.vue) | Drawing and roll call share a timed presentation. | Provide visual status without relying on audio. |
| [CrazyTim/spin-wheel](https://github.com/CrazyTim/spin-wheel/blob/HEAD/src/wheel.js) | Wheel rendering supports target angles and frame cancellation. | Align the winning segment at the pointer and stop cleanly on skip. |
| [momander/wheel-spinner](https://github.com/momander/wheel-spinner/blob/HEAD/static/winnerdialog.vue) | A dedicated winner dialog separates the announcement from the wheel. | Keep the receipt, verification and replay on one page. |
| [Androz2091/discord-giveaways](https://github.com/Androz2091/discord-giveaways/blob/HEAD/src/Giveaway.js) | A persisted giveaway holds duration, winner IDs and pause state. | Keep deadlines binding during pauses and prevent rerolls. |
| [jagrosh/GiveawayBot](https://github.com/jagrosh/GiveawayBot/blob/HEAD/src/main/java/com/jagrosh/giveawaybot/GiveawayManager.java) | Scheduled processing loads entries, selects winners and builds a summary. | Persist one result now. Add a monitored scheduler before real promotions. |

Additional comparisons include [DanKNishimori/picker](https://github.com/DanKNishimori/picker) for reversible winner exclusion, [ToolAdda](https://github.com/tooladda-online/random-name-picker) for live odds and [SwiftFortuneWheel](https://github.com/sh-khashimov/SwiftFortuneWheel) for adaptive labels. Heydraw keeps the original result, separates at-capacity odds from final odds and uses numbered positions.

[Awwwards on mobile performance](https://www.awwwards.com/brainfood-mobile-performance-vol3.pdf#page=20) informed short feedback on saves and transitions. [The Awwwards PWA guide](https://pwa-book.awwwards.com/chapter-4) informed contextual prompts. [Resn’s presentation](https://assets.awwwards.com/awards/gallery/2020/10/resn-vanmoof.pdf#page=8) informed the sequence from introduction to interactive exploration. Heydraw uses CSS transforms and local illustrations with no third-party media or animation library.
