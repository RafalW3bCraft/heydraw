import { useText } from "./Language";
import Link from "next/link";
const pages: Record<string, [string, string][]> = {
  terms: [
    [
      "Using Heydraw",
      "Heydraw offers free entry. Check the label and rules on each draw before joining. By registering you confirm you are at least 18, are allowed to participate where you live, and agree to these terms and the draw rules. Practice and rehearsal draws offer nothing of value. Only a draw marked Real prize offers the stated item, subject to its published rules, eligibility checks and response deadlines. Product illustrations are examples. No brand sponsorship is implied.",
    ],
    [
      "Your account",
      "Use one account, a private password and a pseudonym. Keep your recovery code secure. Never share a password or recovery code with support. Do not impersonate others, automate entries, interfere with the service or create multiple accounts to increase your chances.",
    ],
    [
      "Availability and disputes",
      "The preview may be interrupted or reset. We may pause entry to investigate problems. While the database is intact, accepted entries remain in the roster even after account deletion. Report a discrepancy with the draw link and your receipt. We will compare them with the recorded result. These terms do not limit rights that cannot be waived.",
    ],
    [
      "Changes",
      "We will publish revisions here with a new version. The recorded version and commitment on each draw identify its terms. A real campaign also identifies its operator, sponsor, eligibility, prize, delivery terms and official rules. Keep a copy of those terms.",
    ],
  ],
  privacy: [
    [
      "Information you provide",
      "We store a username, nickname, salted password hash, recovery code digest, role, sign-up time, terms version and notification preference. We also keep session digests, saved draws, entry receipts, support messages and replies. Use a pseudonym. Language, name, photo and address are optional profile settings. Only you can see them in the app. They are not used for shipping. Clear and save to remove them, or close the account. Use sample data in this preview. Never provide payment details or identity documents.",
    ],
    [
      "Claims and contact details",
      "Prize campaigns require a unique verified email address. When configured, Resend sends verification codes, entry confirmations and real claim messages. You may separately turn on email alerts for rehearsals and support replies and turn them off in Claims at any time. We record when you opt in. Codes expire in ten minutes. For claim alerts, we record the email provider’s message identifier and delivery status so the operator can follow up on problems. We discard the raw delivery report. We store a private claim timeline, review notes, deadlines, dispatch references and decisions. The operator can see the verified address during active prize review and delivery. The sponsor coordinates delivery under the campaign rules. Use non-sensitive references here. Never put identification documents or a postal address in support or claim notes.",
    ],
    [
      "How we use it",
      "These records let you sign in, recover access, see entries and outcomes, contact support and verify draws. Hashed rate-limit keys help restrict excessive requests. Hosting providers process network requests and may log technical information such as IP addresses. We use Render for web hosting and Neon for hosted PostgreSQL.",
    ],
    [
      "Who can see what",
      "Visitors can see counts, commitments and final anonymous receipt lists. A receipt can identify your entry if you share it. We do not publish your username or nickname in results. Operators can process support requests and access operational records. This preview has no advertising or third-party analytics.",
    ],
    [
      "Retention and control",
      "Sessions expire after seven days. Expired rate counters and sessions are cleaned during later activity. After pending prize and rehearsal entries and claims are settled, closing your account removes credentials, sessions, verified contact, inbox, case notes, tracking references, favorites and support threads. Contact support if you need help sooner. Random account references, entries, selection records and administrative history remain for the life of the preview database to preserve results. Temporary storage may reset earlier. Contact us for access, correction or deletion requests.",
    ],
  ],
  cookies: [
    [
      "Essential cookie",
      "When you sign in, Heydraw sets a first-party HTTP-only session cookie for up to seven days. On the hosted site its name is __Host-heydraw and it is sent over HTTPS. It holds a random session identifier. Your password and profile are never placed in the cookie.",
    ],
    [
      "Your choices",
      "Sign out to invalidate this session or revoke other sessions in Profile. Blocking cookies prevents login and entry. You can still browse public pages. This browser remembers your language in local storage. We do not set advertising cookies or store entries in browser storage.",
    ],
  ],
  rules: [
    [
      "Free entry",
      "No purchase or entry fee. Practice draws and rehearsals have no prize. Participants must be 18 or older and permitted to take part where they live. Each member account can submit one receipt per draw. Multiple accounts per person are prohibited. A verified email alone does not establish identity. The operator must review eligibility for real prizes. Admins cannot enter.",
    ],
    [
      "Closing conditions",
      "A draw closes at the advertised capacity or deadline, whichever comes first. The first visit or server request after the deadline finalizes an underfilled draw. Pausing stops new entries but leaves the deadline unchanged. A draw with no entries can be cancelled. A draw with accepted entries cannot be cancelled by an administrator.",
    ],
    [
      "Selection and odds",
      "Each accepted receipt has one chance in the final number of receipts. One anonymous winning receipt is selected when the roster closes. With zero entries there is no winner. Entries already accepted stay in the draw after account deletion. No rerolls or paid boosts are available.",
    ],
    [
      "Finding your result",
      "Check My entries after the close. Practice winners can acknowledge the result there. This action has no cash value and does not initiate shipping. Use Support for questions and include your receipt, never your recovery code.",
    ],
    [
      "Claims and deadlines",
      "Only the account holding the selected receipt may respond in Claims. Real campaigns require a verified contact, eligibility agreement, password and email confirmation. The claim period starts when selection is recorded. Submit or decline before the stated deadline. A requested correction starts a new full window. Missing the deadline, declining or a final rejection closes the claim without a redraw. Contact support promptly to contest an error. Check your inbox even if an email is delayed.",
    ],
    [
      "Delivery and disputes",
      "The operator verifies eligibility against the published terms. After approval, the sponsor arranges delivery. Check the dispatch reference and confirm receipt or report a problem in Claims. Operators can record a replacement or document a resolution. No fee is due to claim. Rehearsals simulate these steps without delivery.",
    ],
  ],
  fairness: [
    [
      "Before you join",
      "The server creates a private random seed and publishes a SHA-256 commitment covering that seed, the draw ID, title, description, capacity, deadline, category and rules version. Use Download receipt after entering. New product listings also commit to product details and photo identifiers. Sample prices and illustrations on legacy previews are outside the commitment. Keep your receipt private.",
    ],
    [
      "When entries close",
      "Each receipt is a randomly generated identifier. The server sorts all receipts, hashes the list, and uses a deterministic calculation with the seed, commitment, roster hash and a counter. It discards values outside the largest complete multiple of the roster size before choosing a position.",
    ],
    [
      "Verify a result",
      "Open Results, choose a draw and run Verify result. Your browser checks the commitment, list length, receipt uniqueness, roster hash, position, winner and your receipt if signed in. To compare the original commitment and confirm inclusion, open Compare a saved receipt, select your saved file and choose Verify result. The file is read locally. A successful check unlocks a replay of the recorded result. Changing the animation never changes the winner.",
    ],
    [
      "What this establishes",
      "Verification checks that the disclosed data matches the published calculation. It cannot prove that accounts belong to distinct people, that every eligible person was admitted or that an operator never changed the underlying data. No independent certification is claimed.",
    ],
  ],
  about: [
    [
      "A draw you can check",
      "Heydraw lets you try an entire draw, from picking an item to checking an anonymous receipt. Use a nickname, save your recovery code and browse the preview catalog.",
    ],
    [
      "Practice first",
      "We are testing how people understand odds, receipts and result verification. Use a practice draw or fulfillment rehearsal to try the process for free. Your feedback is welcome.",
    ],
  ],
  contact: [
    [
      "Heydraw support",
      "Send a question or report an issue. Include the draw title and receipt if relevant. Please leave out your password, recovery code, personal documents and financial details.",
    ],
  ],
};
export default function Policies({
  page,
  email,
}: {
  page: string;
  email: string;
}) {
  const tr = useText();

  const names: Record<string, string> = {
    privacy: "Privacy notice",
    rules: "Draw rules",
    terms: "Terms of use",
    cookies: "Cookie notice",
    fairness: "How verification works",
    about: "About Heydraw",
    contact: "Contact us",
  };
  return (
    <article className="box prose">
      <span className="eyebrow">{tr("Service v3 · 26 December 2026")}</span>
      <h1>{tr(names[page])}</h1>
      {pages[page]?.map(([title, text]) => (
        <section key={title}>
          <h2>{tr(title)}</h2>
          <p>{tr(text)}</p>
        </section>
      ))}
      <hr />
      <p>
        {tr("Heydraw team ·")} <a href={"mailto:" + email}>{email}</a>
      </p>
      <Link href="/rules">{tr("Draw rules")}</Link> ·{" "}
      <Link href="/fairness">{tr("Verification")}</Link> ·{" "}
      <Link href="/claims">{tr("Claims")}</Link> ·{" "}
      <Link href="/contact">{tr("Support")}</Link>
    </article>
  );
}
