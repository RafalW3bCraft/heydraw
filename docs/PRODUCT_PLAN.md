# Heydraw release plan

## Free preview

The current release supports anonymous browsing, member registration, seven-day sessions, one-time recovery, profile changes, sign-out on other devices, support, saved items, practice entries and downloadable receipts with local comparison. Administrators create, publish, pause and resume campaigns. Results can be checked from the browser using the public roster. The [live preview](https://heydraw.onrender.com) runs on Render Free in Singapore with a separate Neon Free project. Confirm DNS and TLS for heydraw.cv before advertising the custom address. Verify mailbox delivery separately.

## Product and account release · 26 December 2026

The entry path starts on a product page and ends with a receipt. Keep the entry fee, product value, deadline and draw type separate. The four existing samples have illustrative prices in INR and original artwork. They represent no stock or brand partnerships. The [video guide](https://heydraw.onrender.com/guide) uses disposable accounts and sample receipts.

| Review | Application to Heydraw |
| --- | --- |
| [Amazon product listings](https://sell.amazon.com/blog/new-product-success) | Lead with the item, use multiple views, then give a concise description, specifications and clear price labels. Never infer a discount from two prices. |
| [Omaze draw rules](https://dream.omaze.co.uk/experience-rules) | Show eligibility, closing conditions and the entry limit before acceptance. Heydraw keeps free entry. |
| [Gleam winner handling](https://gleam.io/faq/competitions/post-campaign/can-i-repick-winners) | Separate selection, eligibility, notification and dispatch. Retain the selected receipt even if a claim fails. |
| [Raffler](https://github.com/Windsdon/raffler) and [Discord Giveaways](https://github.com/Androz2091/discord-giveaways) | Keep a reproducible record and persist lifecycle state across restarts. Never let a UI animation or retry choose a different winner. |

### How to publish a practice product

1. Open Admin and choose Practice for a result only or Rehearsal for the private claims workflow.
2. Add a descriptive title and summary. Include the model, condition, package contents and any exclusions. Add the brand and one specification per line. Only use imagery that you have permission to publish.
3. Select up to six photos. Choose **Set cover** to move a photo to the first position. Remove unwanted thumbnails before saving. Enter a currency and supported prices, or leave values empty. For a prize use the same retail value as the official sponsor terms.
4. Add Hindi text in the translated fields. Untranslated custom copy and original sponsor terms remain in their source language. Review the two versions before launch. The stored terms include both versions.
5. Choose capacity and closing time. Create a draft and open its title to check the gallery and terms. Use **Edit photos** or **Add photos** to change a draft gallery, then **Save photos**. Review the updated cover and photos before publication. Recreate drafts to change fixed terms. Published photos stay locked, including while paused. Publish only when correct. Closing at capacity is automatic.
6. Check Results and verify a downloaded receipt. For a rehearsal use two separate member accounts, then check the selected account's bell, test corrections, approval, dispatch and receipt. Use sample references only.

### Data and rollout

The additive tables are profiles, products and photos. They are created automatically under the existing initialization lock. Updating the app does not rewrite old campaigns, commitments or receipts. A profile holds a private name, address, photo and language. Closing an account removes that row. Do not collect real addresses in a rehearsal or use profile data for sponsor shipping. Test data may remain in database backups until those expire.

Uploaded photos are normalized to WebP. The state response contains identifiers only for product images. Check database usage before scaling this preview. A larger deployment should move immutable product media to an object store and retain the existing digest checks. Monitor media requests, storage, application memory and provider outcomes.

Verify both health endpoints, catalog counts, a previously published proof, playback and one signed-in profile after deploying. If a regression occurs after accepting a new product entry, retain the new proof format and tables in any rollback. An older client cannot recompute commitments that contain product data. Never reset the database or replace a result to address a display problem.

## Fulfillment release

Private claim processing, operator review, delivery records, in-app alerts, deadlines and disputes are available for rehearsals. Members can verify email for optional alerts once the provider is configured. Real prize decisions require separate confirmation. The hourly preview schedule is independent of commercial maintenance. See [Prize operations](FULFILLMENT.md) for the activation checklist and boundaries.

## Before public prize campaigns

1. Confirm the legal operator, eligible markets, sponsor, inventory, shipping terms and contact mailbox. Obtain review of rules, odds disclosures, winner verification, privacy, age and tax handling in each target market. The current 18+ rule is a preview policy only.
2. Add verified identity and eligibility evidence, operator MFA, independent review of draw logs, externally recorded commitments and an escalation process. An account limit alone cannot enforce one person per draw.
3. Connect the protected scheduler, verify transactional delivery and bounces, rehearse sponsor dispatch and approve the no-alternate policy. Never silently reroll a result.
4. Test recovery from an isolated backup and rollback to the previous compatible revision. Measure concurrent capacity across multiple servers, exercise provider outages and configure operational alerts and retention limits.
5. Run a funded pilot only after approvals. Prefer a fixed sponsor service fee while keeping entry free. Track conversion, eligible entries, delivery time, complaints, operating cost and renewal intent.

Do not import historical demo entries or use the practice service as an award system.
