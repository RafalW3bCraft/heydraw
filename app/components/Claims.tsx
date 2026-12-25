import Link from "next/link";
import { useState } from "react";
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
  return (
    <section className="award">
      <strong>
        {a.mode === "prize"
          ? "Real prize · " + a.value
          : "Rehearsal · nothing will ship"}
      </strong>
      <h2>{a.prize}</h2>
      <p>
        Sponsored by {a.sponsor} · Operated by {a.operator}
      </p>
      <p>
        {a.eligibility}
        <br />
        {a.delivery}
      </p>
      <p>
        Sign in and respond within {a.hours} hours of selection. Eligibility is
        checked before dispatch. No payment or redraw.
      </p>
      <a href={a.url} target="_blank" rel="noopener noreferrer">
        Official rules · {a.version} ↗
      </a>
    </section>
  );
}
export function CampaignFields({ enabled }: { enabled: boolean }) {
  const [mode, set] = useState("practice");
  return (
    <>
      <label>
        Draw type
        <select name="mode" value={mode} onChange={(e) => set(e.target.value)}>
          <option value="practice">Practice · result only</option>
          <option value="rehearsal">Rehearsal · test fulfillment</option>
          <option value="prize" disabled={!enabled}>
            Real prize{enabled ? "" : " · disabled"}
          </option>
        </select>
      </label>
      {!enabled && (
        <small>
          Real prizes require operator details, approved rules, email and
          scheduled processing.
        </small>
      )}
      {mode !== "practice" && (
        <label>
          Claim window in hours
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
            Free entry for one sponsor-fulfilled item. Check the operator,
            market and rules version on the draft before publishing.
          </p>
          {Object.entries({
            sponsor: "Sponsor name",
            prize: "Prize and quantity",
            value: "Retail value, e.g. USD 150",
            eligibility: "Age, location and eligibility limits",
            delivery: "Sponsor delivery process and timeframe",
            url: "Approved rules URL (HTTPS)",
          }).map(([name, title]) => (
            <label key={name}>
              {title}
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
            <input type="checkbox" name="approved" required />I verified the
            sponsor, reserved inventory, eligibility and approved rules.
          </label>
        </>
      )}
    </>
  );
}
type Props = { state: State; act: Act };
function Contact({ state: { desk }, act }: Props) {
  return (
    <section className="box">
      <span className="eyebrow">
        <ShieldCheck size={16} />
        Email notifications
      </span>
      {desk.email ? (
        <>
          <p>Verified · {desk.email}</p>
          <p className="fine">
            Choose whether to receive rehearsal updates and support reply
            alerts. Real prize entries require separate transactional messages.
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
              ? "Turn off optional emails"
              : "Turn on optional emails"}
          </button>
        </>
      ) : !desk.mailAvailable ? (
        <p>
          Practice and rehearsal draws use this inbox. No email is required.
        </p>
      ) : (
        <>
          <p>
            Verify an address you control to opt into rehearsal and support
            alerts. Verification is optional for practice. Your address will be
            available to the operator during fulfillment. Contact support if you
            need a change.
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
              Email address
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <button>{desk.pending ? "Send new code" : "Send code"}</button>
          </form>
          {desk.pending && (
            <form
              onSubmit={(e) => act("verify-code", form(e), "Email verified.")}
            >
              <label>
                Confirmation code
                <input
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  required
                />
              </label>
              <small>
                Expires after 10 minutes. Only the newest code works.
              </small>
              <button>Verify email</button>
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
  const d = state.draws.find((x) => x.id === c.campaign);
  if (!d) return null;
  const a = awardOf(d.rules)!;
  const admin = state.user?.role === "admin";
  const choices = (admin ? operator : member)[c.phase] || [];
  const events = state.desk.history.filter((e) => e.campaign === c.campaign);
  return (
    <article className="box case" id={"case-" + c.campaign}>
      <div className="row wrap">
        <span className="eyebrow">{label(d.rules)}</span>
        <span className="tag">{phases[c.phase]}</span>
      </div>
      <h2>
        <Link href={"/draw/" + d.id}>{d.title}</Link>
      </h2>
      {a.mode === "rehearsal" ? (
        <p>Simulation only. Use sample references. Nothing is shipped.</p>
      ) : (
        <p>
          {a.prize} · {a.sponsor}
          <br />
          {a.delivery} ·{" "}
          <a href={a.url} target="_blank" rel="noopener noreferrer">
            Rules ↗
          </a>
        </p>
      )}
      <small>Selected receipt</small>
      <code>{d.winner}</code>
      {["invited", "correction"].includes(c.phase) && (
        <p className="notice">Respond by {when(c.deadline)} local time</p>
      )}
      {c.contact && <p>Verified contact · {c.contact}</p>}
      {c.tracking && (
        <p>
          Dispatch reference · <strong>{c.tracking}</strong>
        </p>
      )}
      <ol className="history">
        {events.map((e) => (
          <li key={e.version}>
            <strong>{phases[e.phase]}</strong> <small>{when(e.at_time)}</small>
            {e.note && <div>{e.note}</div>}
          </li>
        ))}
      </ol>
      {choices.length > 0 && (
        <small>
          Use a reference only. Keep IDs, addresses, passwords and payment
          details out of notes. Both parties can read them.
        </small>
      )}
      {choices.map(([step, title, confirm, note]) => (
        <details key={step}>
          <summary>{title}</summary>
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
                    Send decision code
                  </button>
                  <label>
                    Email decision code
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
                {note}
                <input name="note" required minLength={3} maxLength={160} />
              </label>
            )}
            {["ship", "replace"].includes(step) && (
              <label>
                Carrier and tracking reference
                <input
                  name="tracking"
                  placeholder="Carrier ABC123"
                  minLength={4}
                  maxLength={80}
                  required
                />
              </label>
            )}
            <label className="check">
              <input type="checkbox" required />
              {confirm}
            </label>
            <label>
              Current password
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
              {title}
            </button>
          </form>
        </details>
      ))}
      {!choices.length && (
        <small>
          Updated {when(c.updated)} · <Link href="/contact">Get help</Link>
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
  const { desk, user } = state;
  const admin = user?.role === "admin";
  const [filter, set] = useState("All");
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
        {admin ? "Operator workspace" : "Winner center"}
      </span>
      <h1>{admin ? "Fulfillment" : "Claims & updates"}</h1>
      {!user ? (
        <section className="box prose">
          <h2>How claims work</h2>
          <p>
            Practice draws end with a result. A rehearsal lets you try every
            step without receiving a real prize.
          </p>
          <h2>1. Check the selected receipt</h2>
          <p>
            Use Verify result on your draw. Only the account holding the
            selected entry can respond here.
          </p>
          <h2>2. Respond before the deadline</h2>
          <p>
            Check the rules and submit your claim with your password. An
            operator reviews eligibility. If a correction is requested, check
            your new deadline here.
          </p>
          <h2>3. Track delivery</h2>
          <p>
            For real prizes, follow the published sponsor instructions. Confirm
            receipt or report an issue here. Never pay a fee or send passwords,
            personal documents or card details to support.
          </p>
          <Link href="/login?next=claims" className="btn">
            Sign in to view claims
          </Link>
        </section>
      ) : (
        <div className="split claims">
          <div>
            <div className="row wrap">
              <h2>{admin ? "Review queue" : "My claims"}</h2>
              <select
                aria-label="Filter claims"
                value={filter}
                onChange={(e) => set(e.target.value)}
              >
                <option>All</option>
                <option>Needs action</option>
                {Object.entries(phases).map(([id, t]) => (
                  <option key={id} value={id}>
                    {t}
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
                <h2>No matching claims</h2>
                <p>
                  Claims appear here after a prize draw or rehearsal selects a
                  receipt. Practice results stay on the draw page.
                </p>
                <Link href={admin ? "/admin" : "/entries"}>
                  {admin ? "Manage campaigns" : "My entries"}
                </Link>
              </section>
            )}
          </div>
          <div>
            {admin ? (
              <section className="box">
                <h2>Fulfillment report</h2>
                <p>
                  {desk.claims.filter((c) => c.phase === "received").length}{" "}
                  confirmed received ·{" "}
                  {desk.claims.filter((c) => c.phase === "disputed").length}{" "}
                  open disputes
                </p>
                <button
                  className="outline"
                  disabled={!desk.claims.length}
                  onClick={() => report(state)}
                >
                  Download all cases
                </button>
                <p className="fine">
                  Campaign totals, timings and outcomes. Excludes contacts,
                  notes and tracking.
                </p>
                <hr />
                <h2>Notification delivery</h2>
                <p>
                  {desk.mailAvailable ? "Email configured" : "In-app only"} ·{" "}
                  {desk.queued} queued · {desk.mailFailures} failed
                </p>
                {desk.mailFailures > 0 && (
                  <button
                    onClick={() => act("retry-mail", {}, "Retry queued.")}
                  >
                    Retry failed emails
                  </button>
                )}
              </section>
            ) : (
              <Contact state={state} act={act} />
            )}
            <section className="box">
              <h2>
                <Bell size={18} /> Inbox
              </h2>
              {desk.notices.some((n) => !n.seen) && (
                <button
                  className="outline"
                  onClick={() => act("seen", {}, "Inbox marked as read.")}
                >
                  Mark all as read
                </button>
              )}
              {!desk.notices.length && (
                <p>Claim updates and support replies will appear here.</p>
              )}
              {desk.notices.map((n) => (
                <div key={n.id}>
                  <hr />
                  <small>
                    {!n.seen ? "● New · " : ""}
                    {when(n.at_time)}
                  </small>
                  <p>{n.message}</p>
                  {n.campaign ? (
                    <a href={"#case-" + n.campaign} onClick={() => set("All")}>
                      {state.draws.find((d) => d.id === n.campaign)?.title}
                    </a>
                  ) : (
                    <Link href="/contact">View reply</Link>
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
