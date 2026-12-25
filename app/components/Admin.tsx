import Link from "next/link";
import { when, form, type State, type AdminData, type Act } from "./common";
import { CampaignFields } from "./Claims";
import { awardOf, label } from "@/lib/awards";
import { themes } from "@/lib/model";
export default function Admin({
  state,
  admin,
  act,
}: {
  state: State;
  admin: AdminData;
  act: Act;
}) {
  return (
    <>
      <span className="eyebrow">Operator workspace</span>
      <h1>Administration</h1>
      <p>
        <Link className="btn" href="/claims">
          Open fulfillment ·{" "}
          {
            state.desk.claims.filter((c) =>
              ["submitted", "approved", "disputed"].includes(c.phase),
            ).length
          }{" "}
          to review
        </Link>
      </p>
      <div className="row stats">
        {Object.entries(admin.stats).map(([k, v]) => (
          <div className="box" key={k}>
            <small>{k}</small>
            <h2>{v}</h2>
          </div>
        ))}
      </div>
      <div className="split">
        <div>
          <section className="box">
            <h2>New draw</h2>
            <p>
              Review the details before publishing. Terms are locked when you
              create a draft.
            </p>
            <form
              onSubmit={async (e) => {
                const f = e.currentTarget,
                  b = form(e);
                if (
                  await act(
                    "create",
                    {
                      ...b,
                      approved: b.approved === "on",
                      capacity: Number(b.capacity),
                      ends: Math.floor(
                        new Date(String(b.ends)).getTime() / 1000,
                      ),
                    },
                    "Draft created.",
                  )
                )
                  f.reset();
              }}
            >
              <CampaignFields enabled={state.desk.enabled} />
              <label>
                Draw title
                <input name="title" required minLength={3} maxLength={64} />
              </label>
              <label>
                Description
                <textarea
                  name="description"
                  required
                  minLength={6}
                  maxLength={180}
                />
              </label>
              <label>
                Illustration
                <select name="theme">
                  {themes.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                Capacity
                <input
                  name="capacity"
                  type="number"
                  min={2}
                  max={10000}
                  required
                />
              </label>
              <label>
                Deadline in local time
                <input name="ends" type="datetime-local" required />
              </label>
              <small>From two minutes to 90 days ahead.</small>
              <button>Create draft</button>
            </form>
          </section>
          <section className="box">
            <h2>Support requests</h2>
            {!admin.messages.length && <p>Inbox clear.</p>}
            {admin.messages.map((m) => (
              <div key={m.id}>
                <hr />
                <small>{when(m.at_time)}</small>
                <p>{m.body}</p>
                {m.answer ? (
                  <p>{m.answer}</p>
                ) : (
                  <form
                    onSubmit={(e) =>
                      act("reply", { ...form(e), id: m.id }, "Reply sent.")
                    }
                  >
                    <label>
                      Reply
                      <textarea
                        name="answer"
                        required
                        minLength={2}
                        maxLength={1000}
                      />
                    </label>
                    <button>Send reply</button>
                  </form>
                )}
              </div>
            ))}
          </section>
        </div>
        <section className="box">
          <h2>Campaigns</h2>
          {state.draws.map((d) => (
            <article key={d.id}>
              <hr />
              <div className="row">
                <Link prefetch={false} href={"/draw/" + d.id}>
                  {d.title}
                </Link>
                <span className="tag">{d.state}</span>
              </div>
              <p>
                {label(d.rules)} · {d.count} / {d.capacity} · {when(d.ends)}
              </p>
              {d.state === "closed" && awardOf(d.rules) ? (
                <p>
                  <Link href={"/claims#case-" + d.id}>View fulfillment</Link>
                </p>
              ) : (
                d.state === "closed" && (
                  <p className="fine">
                    {d.acknowledged
                      ? "Result acknowledged"
                      : "Awaiting winner acknowledgement"}
                  </p>
                )
              )}
              {d.state === "cancelled" && <p className="fine">{d.reason}</p>}
              {!d.closed && (
                <>
                  <button
                    onClick={() => {
                      const real =
                        awardOf(d.rules)?.mode === "prize" &&
                        d.state !== "open";
                      if (
                        real &&
                        !window.confirm(
                          "Publish this real prize? Confirm you reviewed the locked terms and have reserved the item.",
                        )
                      )
                        return;
                      act(
                        d.state === "open" ? "pause" : "publish",
                        { id: d.id, confirmed: real },
                        "Campaign updated.",
                      );
                    }}
                  >
                    {d.state === "open"
                      ? "Pause"
                      : d.state === "paused"
                        ? "Resume"
                        : "Publish"}
                  </button>
                  {!d.count && (
                    <details>
                      <summary>Cancel empty campaign</summary>
                      <form
                        onSubmit={(e) =>
                          act("cancel", { ...form(e), id: d.id }, "Cancelled.")
                        }
                      >
                        <label>
                          {d.state === "draft"
                            ? "Internal reason"
                            : "Public reason"}
                          <input
                            name="reason"
                            minLength={4}
                            maxLength={160}
                            required
                          />
                        </label>
                        <button className="danger">Confirm cancellation</button>
                      </form>
                    </details>
                  )}
                </>
              )}
            </article>
          ))}
        </section>
      </div>
      <section className="box">
        <h2>Recent audit events</h2>
        {admin.events.map((a, i) => (
          <p key={i}>
            {when(a.at_time)} · {a.action}
            <br />
            <small>
              {a.actor.slice(0, 12)} → {a.subject}
            </small>
          </p>
        ))}
      </section>
    </>
  );
}
