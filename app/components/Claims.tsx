import { useText } from "./Language";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, PackageCheck, ShieldCheck } from "lucide-react";
import {
  phases,
  awardOf,
  label,
  type Claim,
  type Phase,
  type Award,
} from "@/lib/awards";
import { form, when, type State, type Act } from "./common";

export function AwardDetails({ a }: { a: Award }) {
  const tr = useText();

  return (
    <section className="award">
      <strong>
        {a.mode === "prize"
          ? tr("Real prize · ") + a.value
          : tr("Rehearsal · nothing will ship")}
      </strong>
      <h2>{tr(a.prize)}</h2>
      <p>
        {tr("Sponsored by")} {tr(a.sponsor)} {tr("· Operated by")} {a.operator}
      </p>
      <p>
        {tr(a.eligibility)}
        <br />
        {tr(a.delivery)}
      </p>
      <p>
        {tr("Sign in and respond within")} {a.hours}{" "}
        {tr(
          "hours of selection. Eligibility is checked before dispatch. No payment or redraw.",
        )}
      </p>
      <a href={a.url} target="_blank" rel="noopener noreferrer">
        {tr("Official rules ·")} {a.version} ↗
      </a>
    </section>
  );
}
export function CampaignFields({
  enabled,
  mode,
  onModeChange,
}: {
  enabled: boolean;
  mode: string;
  onModeChange: (mode: string) => void;
}) {
  const tr = useText();

  return (
    <>
      <label>
        {tr("Draw type")}
        <select
          name="mode"
          value={mode}
          onChange={(e) => onModeChange(e.target.value)}
        >
          <option value="practice">{tr("Practice · result only")}</option>
          <option value="rehearsal">
            {tr("Rehearsal · test fulfillment")}
          </option>
          <option value="prize" disabled={!enabled}>
            {tr("Real prize")}
            {enabled ? "" : tr(" · disabled")}
          </option>
        </select>
      </label>
      {!enabled && (
        <small>
          {tr(
            "Real prizes require operator details, approved rules, email and scheduled processing.",
          )}
        </small>
      )}
      {mode !== "practice" && (
        <label>
          {tr("Claim window in hours")}
          <input
            name="hours"
            type="number"
            min={48}
            max={720}
            required
            defaultValue="168"
          />
        </label>
      )}
      {mode === "prize" && (
        <>
          <p>
            {tr(
              "Choose the currency and enter the official retail value below. Add a product photo before publication. Confirm the operator, market and rules version on the draft.",
            )}
          </p>
          {Object.entries({
            sponsor: "Sponsor name",
            prize: "Prize and quantity",

            eligibility: "Age, location and eligibility limits",
            delivery: "Sponsor delivery process and timeframe",
            url: "Approved rules URL (HTTPS)",
          }).map(([name, title]) => (
            <label key={name}>
              {tr(title)}
              <input
                name={name}
                type={name === "url" ? "url" : "text"}
                minLength={3}
                maxLength={name === "url" ? 400 : 160}
                required
              />
            </label>
          ))}
          <label className="check">
            <input type="checkbox" name="approved" required />
            {tr(
              "I verified the sponsor, reserved inventory, eligibility and approved rules.",
            )}
          </label>
        </>
      )}
    </>
  );
}
type Props = { state: State; act: Act };
function Contact({ state: { desk, draws }, act }: Props) {
  const back = draws.find(
    (d) =>
      d.id === new URLSearchParams(window.location.search).get("draw") &&
      d.state === "open" &&
      awardOf(d.rules)?.mode === "prize",
  );
  const tr = useText();

  return (
    <section id="email" className="box">
      <span className="eyebrow">
        <ShieldCheck size={16} />
        {tr("Email notifications")}
      </span>
      {desk.email ? (
        <>
          <p>
            {tr("Verified ·")} {desk.email}
          </p>
          {back && (
            <Link className="btn" href={"/draw/" + back.id + "#response"}>
              {tr("Return to draw")} · {back.title}
            </Link>
          )}
          <p className="fine">
            {tr(
              "Choose whether to receive rehearsal updates and support reply alerts. Real prize entries require separate transactional messages.",
            )}
          </p>
          <button
            className="outline"
            disabled={!desk.mailAvailable && !desk.optedIn}
            onClick={() =>
              act(
                "email-alerts",
                { enabled: !desk.optedIn },
                desk.optedIn
                  ? "Optional emails disabled."
                  : "Optional emails enabled.",
              )
            }
          >
            {desk.optedIn
              ? tr("Turn off optional emails")
              : tr("Turn on optional emails")}
          </button>
        </>
      ) : !desk.mailAvailable ? (
        <p>
          {tr(
            "Practice and rehearsal draws use this inbox. No email is required.",
          )}
        </p>
      ) : (
        <>
          <p>
            {tr(
              "Verify an address you control to opt into rehearsal and support alerts. Verification is optional for practice. Your address will be available to the operator during fulfillment. Contact support if you need a change.",
            )}
          </p>
          <form
            onSubmit={(e) =>
              act(
                "send-code",
                form(e),
                "Check your email for a six-digit code.",
              )
            }
          >
            <label>
              {tr("Email address")}
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <button>
              {desk.pending ? tr("Send new code") : tr("Send code")}
            </button>
          </form>
          {desk.pending && (
            <form
              onSubmit={(e) => act("verify-code", form(e), "Email verified.")}
            >
              <label>
                {tr("Confirmation code")}
                <input
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  required
                />
              </label>
              <small>
                {tr("Expires after 10 minutes. Only the newest code works.")}
              </small>
              <button>{tr("Verify email")}</button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
type Choice = [string, string, string, string?];
const operator: Partial<Record<Phase, Choice[]>> = {
  submitted: [
    [
      "approve",
      "Approve claim",
      "I checked the receipt, verified identity, eligibility and duplicate entries against the rules.",
      "Review reference",
    ],
    [
      "correct",
      "Request correction",
      "I will allow another full response window.",
      "What should the member correct?",
    ],
    [
      "reject",
      "Reject claim",
      "I reviewed the evidence and this decision is final.",
      "Reason under the published rules",
    ],
  ],
  approved: [
    [
      "ship",
      "Record dispatch",
      "The sponsor confirmed dispatch and this tracking reference.",
    ],
  ],
  disputed: [
    [
      "replace",
      "Record replacement",
      "The sponsor confirmed replacement dispatch.",
      "Resolution note",
    ],
    [
      "resolve",
      "Close dispute",
      "I checked the resolution with the sponsor and member.",
      "Resolution reference",
    ],
  ],
};
const member: Partial<Record<Phase, Choice[]>> = {
  invited: [
    [
      "submit",
      "Submit claim",
      "I meet the rules and agree to operator review and sponsor fulfillment.",
    ],
    ["decline", "Decline claim", "I understand this is final."],
  ],
  correction: [
    [
      "submit",
      "Resubmit claim",
      "I corrected my information and meet the rules.",
      "Correction reference",
    ],
    ["decline", "Decline claim", "I understand this is final."],
  ],
  shipped: [
    ["receive", "Confirm receipt", "I received the item in good condition."],
    [
      "dispute",
      "Report delivery issue",
      "I need help with this delivery.",
      "Describe the issue",
    ],
  ],
};
function Case({ c, state, act }: { c: Claim } & Props) {
  const tr = useText();

  const d = state.draws.find((x) => x.id === c.campaign);
  if (!d) return null;
  const a = awardOf(d.rules)!;
  const admin = state.user?.role === "admin";
  const choices = (admin ? operator : member)[c.phase] || [];
  const events = state.desk.history.filter((e) => e.campaign === c.campaign);
  return (
    <article className="box case" id={"case-" + c.campaign}>
      <div className="row wrap">
        <span className="eyebrow">{tr(label(d.rules))}</span>
        <span className="tag">{tr(phases[c.phase])}</span>
      </div>
      <h2>
        <Link href={"/draw/" + d.id}>{d.title}</Link>
      </h2>
      {a.mode === "rehearsal" ? (
        <p>
          {tr("Simulation only. Use sample references. Nothing is shipped.")}
        </p>
      ) : (
        <p>
          {tr(a.prize)} · {tr(a.sponsor)}
          <br />
          {tr(a.delivery)} ·{" "}
          <a href={a.url} target="_blank" rel="noopener noreferrer">
            {tr("Rules ↗")}
          </a>
        </p>
      )}
      <small>{tr("Selected receipt")}</small>
      <code>{d.winner}</code>
      {["invited", "correction"].includes(c.phase) && (
        <p className="notice">
          {tr("Respond by")} {when(c.deadline)} {tr("local time")}
        </p>
      )}
      {c.contact && (
        <p>
          {tr("Verified contact ·")} {c.contact}
        </p>
      )}
      {c.tracking && (
        <p>
          {tr("Dispatch reference ·")} <strong>{c.tracking}</strong>
        </p>
      )}
      <ol className="history">
        {events.map((e) => (
          <li key={e.version}>
            <strong>{tr(phases[e.phase])}</strong>{" "}
            <small>{when(e.at_time)}</small>
            {e.note && <div>{tr(e.note)}</div>}
          </li>
        ))}
      </ol>
      {choices.length > 0 && (
        <small>
          {tr(
            "Use a reference only. Keep IDs, addresses, passwords and payment details out of notes. Both parties can read them.",
          )}
        </small>
      )}
      {choices.map(([step, title, confirm, note]) => (
        <details key={step}>
          <summary>{tr(title)}</summary>
          <form
            onSubmit={(e) =>
              act(
                "claim",
                {
                  ...form(e),
                  id: c.campaign,
                  version: c.version,
                  step,
                  confirmed: true,
                },
                "Claim updated.",
              )
            }
          >
            {a.mode === "prize" &&
              (admin || ["submit", "decline"].includes(step)) && (
                <>
                  <button
                    type="button"
                    className="outline"
                    onClick={() =>
                      act(
                        "decision-code",
                        { id: c.campaign, version: c.version, step },
                        "Check your email. This code is valid for this decision for 10 minutes.",
                      )
                    }
                  >
                    {tr("Send decision code")}
                  </button>
                  <label>
                    {tr("Email decision code")}
                    <input
                      name="code"
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                    />
                  </label>
                </>
              )}
            {note && (
              <label>
                {tr(note)}
                <input name="note" required minLength={3} maxLength={160} />
              </label>
            )}
            {["ship", "replace"].includes(step) && (
              <label>
                {tr("Carrier and tracking reference")}
                <input
                  name="tracking"
                  placeholder={tr("Carrier ABC123")}
                  minLength={4}
                  maxLength={80}
                  required
                />
              </label>
            )}
            <label className="check">
              <input type="checkbox" required />
              {tr(confirm)}
            </label>
            <label>
              {tr("Current password")}
              <input
                type="password"
                name="current"
                required
                autoComplete="current-password"
              />
            </label>
            <button
              className={["reject", "decline"].includes(step) ? "danger" : ""}
            >
              {tr(title)}
            </button>
          </form>
        </details>
      ))}
      {!choices.length && (
        <small>
          {tr("Updated")} {when(c.updated)} ·{" "}
          <Link href="/contact">{tr("Get help")}</Link>
        </small>
      )}
    </article>
  );
}
function report(state: State) {
  const rows = state.desk.claims.map((c) => {
    const d = state.draws.find((x) => x.id === c.campaign)!;
    const a = awardOf(d.rules)!;
    const history = state.desk.history.filter((x) => x.campaign === d.id);
    const elapsed = (phase: Phase) => {
      const event = history.find((x) => x.phase === phase);
      return event && d.closed ? event.at_time - d.closed : null;
    };
    return {
      campaign: d.id,
      mode: a.mode,
      sponsor: a.sponsor,
      title: d.title,
      entries: d.count,
      capacity: d.capacity,
      selectedAt: d.closed,
      phase: c.phase,
      claimSeconds: elapsed("submitted"),
      dispatchSeconds: elapsed("shipped"),
      receiptSeconds: elapsed("received"),
      disputes: history.filter((x) => x.phase === "disputed").length,
      commitment: d.commitment,
    };
  });
  const url = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          { generatedAt: new Date().toISOString(), rows },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "heydraw-fulfillment.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export default function Claims({ state, act }: Props) {
  const tr = useText();

  const { desk, user } = state;
  const admin = user?.role === "admin";
  const [filter, set] = useState("All");
  useEffect(() => {
    if (user?.id && location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [user?.id]);
  const claims = desk.claims.filter(
    (c) =>
      filter === "All" ||
      (filter === "Needs action"
        ? !!(admin ? operator : member)[c.phase]
        : filter === c.phase),
  );
  return (
    <>
      <span className="eyebrow">
        <PackageCheck size={17} />{" "}
        {admin ? tr("Operator workspace") : tr("Winner center")}
      </span>
      <h1>{admin ? tr("Fulfillment") : tr("Claims & updates")}</h1>
      {!user ? (
        <section className="box prose">
          <h2>{tr("How claims work")}</h2>
          <p>
            {tr(
              "Practice draws end with a result. A rehearsal lets you try every step without receiving a real prize.",
            )}
          </p>
          <h2>{tr("1. Check the selected receipt")}</h2>
          <p>
            {tr(
              "Use Verify result on your draw. Only the account holding the selected entry can respond here.",
            )}
          </p>
          <h2>{tr("2. Respond before the deadline")}</h2>
          <p>
            {tr(
              "Check the rules and submit your claim with your password. An operator reviews eligibility. If a correction is requested, check your new deadline here.",
            )}
          </p>
          <h2>{tr("3. Track delivery")}</h2>
          <p>
            {tr(
              "For real prizes, follow the published sponsor instructions. Confirm receipt or report an issue here. Never pay a fee or send passwords, personal documents or card details to support.",
            )}
          </p>
          <Link
            href={
              "/login?next=claims" +
              (/^#case-[0-9a-f-]{36}$/.test(location.hash) ? location.hash : "")
            }
            className="btn"
          >
            {tr("Sign in to view claims")}
          </Link>
        </section>
      ) : (
        <div className="split claims">
          <div>
            <div className="row wrap">
              <h2>{admin ? tr("Review queue") : tr("My claims")}</h2>
              <select
                aria-label={tr("Filter claims")}
                value={filter}
                onChange={(e) => set(e.target.value)}
              >
                <option value="All">{tr("All")}</option>
                <option value="Needs action">{tr("Needs action")}</option>
                {Object.entries(phases).map(([id, t]) => (
                  <option key={id} value={id}>
                    {tr(t)}
                  </option>
                ))}
              </select>
            </div>
            {claims.map((c) => (
              <Case
                key={c.campaign + c.version}
                c={c}
                state={state}
                act={act}
              />
            ))}
            {!claims.length && (
              <section className="box">
                <h2>{tr("No matching claims")}</h2>
                <p>
                  {tr(
                    "Claims appear here after a prize draw or rehearsal selects a receipt. Practice results stay on the draw page.",
                  )}
                </p>
                <Link href={admin ? "/admin" : "/entries"}>
                  {admin ? tr("Manage campaigns") : tr("My entries")}
                </Link>
              </section>
            )}
          </div>
          <div>
            {admin ? (
              <section className="box">
                <h2>{tr("Fulfillment report")}</h2>
                <p>
                  {desk.claims.filter((c) => c.phase === "received").length}{" "}
                  {tr("confirmed received ·")}{" "}
                  {desk.claims.filter((c) => c.phase === "disputed").length}{" "}
                  {tr("open disputes")}
                </p>
                <button
                  className="outline"
                  disabled={!desk.claims.length}
                  onClick={() => report(state)}
                >
                  {tr("Download all cases")}
                </button>
                <p className="fine">
                  {tr(
                    "Campaign totals, timings and outcomes. Excludes contacts, notes and tracking.",
                  )}
                </p>
                <hr />
                <h2>{tr("Notification delivery")}</h2>
                <p>
                  {desk.mailAvailable
                    ? tr("Email configured")
                    : tr("In-app only")}{" "}
                  · {desk.queued} {tr("queued ·")} {desk.mailFailures}{" "}
                  {tr("failed")}
                </p>
                {desk.mailFailures > 0 && (
                  <button
                    onClick={() => act("retry-mail", {}, "Retry queued.")}
                  >
                    {tr("Retry failed emails")}
                  </button>
                )}
              </section>
            ) : (
              <Contact state={state} act={act} />
            )}
            <section className="box">
              <h2>
                <Bell size={18} /> {tr("Inbox")}
              </h2>
              {desk.notices.some((n) => !n.seen) && (
                <button
                  className="outline"
                  onClick={() => act("seen", {}, "Inbox marked as read.")}
                >
                  {tr("Mark all as read")}
                </button>
              )}
              {!desk.notices.length && (
                <p>
                  {tr("Claim updates and support replies will appear here.")}
                </p>
              )}
              {desk.notices.map((n) => (
                <div key={n.id}>
                  <hr />
                  <small>
                    {!n.seen ? tr("● New · ") : ""}
                    {when(n.at_time)}
                  </small>
                  <p>{tr(n.message)}</p>
                  {n.campaign && !n.has_case ? (
                    <Link href={"/draw/" + n.campaign}>
                      {state.draws.find((d) => d.id === n.campaign)?.title ||
                        tr("View draw")}
                    </Link>
                  ) : n.campaign ? (
                    <a href={"#case-" + n.campaign} onClick={() => set("All")}>
                      {state.draws.find((d) => d.id === n.campaign)?.title}
                    </a>
                  ) : (
                    <Link href="/contact">{tr("View reply")}</Link>
                  )}
                </div>
              ))}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
