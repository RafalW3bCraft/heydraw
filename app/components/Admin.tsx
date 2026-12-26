import { useText } from "./Language";
import { useState } from "react";
import Image from "next/image";
import type { Campaign } from "@/lib/proof";
import Team from "./Team";
import { Upload, useProduct, ProductFields } from "./Product";
import Link from "next/link";
import { when, form, type State, type AdminData, type Act } from "./common";
import { CampaignFields } from "./Claims";
import { awardOf, label } from "@/lib/awards";
import { themes } from "@/lib/model";
function CampaignPhotos({
  d,
  act,
  editing,
  setEditing,
}: {
  d: Campaign;
  act: Act;
  editing: boolean;
  setEditing: (open: boolean) => void;
}) {
  const { photos, title } = useProduct(d);
  const [images, setImages] = useState(photos);
  const [busy, preparing] = useState(false);
  const t = useText();
  return (
    <div className="photoEdit">
      {editing ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const prefix = "/api/photo/" + d.id + "/";
            if (
              await act(
                "draft-photos",
                {
                  id: d.id,
                  commitment: d.commitment,
                  images: images.map((item) =>
                    item.startsWith(prefix) ? item.slice(prefix.length) : item,
                  ),
                },
                "Draft photos updated",
              )
            )
              setEditing(false);
          }}
        >
          <Upload values={images} update={setImages} preparing={preparing} />
          <small>
            {t("Save before publishing. Photos lock when the draw goes live.")}
          </small>
          <div className="row wrap">
            <button disabled={busy}>{t("Save photos")}</button>
            <button
              type="button"
              disabled={busy}
              className="outline"
              onClick={() => setEditing(false)}
            >
              {t("Cancel")}
            </button>
          </div>
        </form>
      ) : (
        <div className="row wrap">
          <Link href={"/draw/" + d.id} prefetch={false}>
            {photos.length > 0 && (
              <Image
                alt=""
                width={56}
                height={56}
                src={photos[0]}
                unoptimized
              />
            )}
            {title && t("Preview draw")}{" "}
            {photos.length > 0 &&
              " · " +
                photos.length +
                " " +
                t(photos.length === 1 ? "photo" : "photos")}
          </Link>
          {d.state === "draft" && (
            <button
              className="outline"
              onClick={() => {
                setImages(photos);
                setEditing(true);
              }}
            >
              {t(photos.length ? "Edit photos" : "Add photos")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Readiness({
  data,
  act,
  owner,
}: {
  data: AdminData["operations"];
  act: Act;
  owner: boolean;
}) {
  const tr = useText();

  const checks = Object.entries(data.checks);
  const passed = checks.filter(([, ok]) => ok).length;
  const ready = passed === checks.length;
  return (
    <section className="box launch">
      <div className="row wrap">
        <span className="eyebrow">{tr("Prize operations")}</span>
        <span className="tag">
          {ready ? tr("Configuration present") : tr("Prize publishing off")}
        </span>
      </div>
      {data.previewEnabled && (
        <div className="award">
          <strong>{tr("Hourly preview maintenance")}</strong>
          <p>
            {data.previewRun
              ? tr("Last successful run · ") + when(data.previewRun)
              : tr("Waiting for the first scheduled run.")}
          </p>
          <small>
            {tr(
              "Draws also close on visits. The preview schedule does not enable prize publishing.",
            )}
          </small>
        </div>
      )}
      <h2>{tr("Launch checklist")}</h2>
      <p>
        {passed} {tr("of")} {checks.length}{" "}
        {tr(
          "technical checks passed. Confirm sponsor inventory, approved rules and a successful delivery test before publishing.",
        )}
      </p>
      <progress
        aria-label={tr("Launch configuration")}
        value={passed}
        max={checks.length}
      />
      <details>
        <summary>{tr("Review configuration")}</summary>
        <ul>
          {checks.map(([name, ok]) => (
            <li key={name}>
              <span>{tr(name)}</span>
              <strong className={ok ? "" : "waiting"}>
                {ok ? tr("Ready") : tr("Pending")}
              </strong>
            </li>
          ))}
        </ul>
        <small>
          {data.lastRun
            ? tr("Last prize maintenance · ") + when(data.lastRun)
            : tr("No commercial maintenance run recorded.")}
        </small>
      </details>
      <details>
        <summary>{tr("Resend delivery check")}</summary>
        <ul>
          {Object.entries(data.mailSetup).map(([name, ok]) => (
            <li key={name}>
              <span>
                {tr(
                  name === "Delivery signing key" ? "Webhook signature" : name,
                )}
              </span>
              <strong className={ok ? "" : "waiting"}>
                {tr(ok ? "Ready" : "Pending")}
              </strong>
            </li>
          ))}
        </ul>
        <p>
          {tr(
            "Verify your sender domain in Resend and connect the signed webhook to this URL.",
          )}
        </p>
        <code>{window.location.origin}/api/mail-events</code>
        <p className="fine">
          {tr(
            "The test sends one message to Resend’s delivery simulator. It uses one email from your quota. A delivered event confirms the webhook works.",
          )}
        </p>
        {data.mailTest && (
          <p role="status">
            {tr("Last test")} · {when(data.mailTest.attempted)} ·{" "}
            <strong>
              {tr(
                data.mailTest.status === "accepted"
                  ? "Waiting for webhook"
                  : data.mailTest.status,
              )}
            </strong>
          </p>
        )}
        {owner && (
          <button
            className="outline"
            disabled={!Object.values(data.mailSetup).every(Boolean)}
            onClick={() =>
              act(
                "test-mail",
                {},
                "Test accepted. Waiting for a signed delivery event.",
              )
            }
          >
            {tr("Test Resend delivery")}
          </button>
        )}
      </details>
      <details open={data.issues.length > 0 || undefined}>
        <summary>{tr("Prize email outcomes")}</summary>
        {Object.keys(data.delivery).length ? (
          <ul>
            {Object.entries(data.delivery).map(([key, count]) => (
              <li key={key}>
                <span>{tr(key)}</span>
                <strong>{count}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p>{tr("No tracked claim emails yet.")}</p>
        )}
        <p className="fine">
          {tr(
            "Accepted means the provider took the message. Delivered means the recipient’s mail server accepted it. Neither confirms that the winner read it.",
          )}
        </p>
        {data.issues.length > 0 && (
          <>
            <h3>{tr("Recent delivery issues")}</h3>
            <p>
              {tr(
                "Check the provider and follow the published support process before sending again.",
              )}
            </p>
            {data.issues.map((issue, i) => (
              <p key={i}>
                {issue.campaign ? (
                  <Link href={"/claims#case-" + issue.campaign}>
                    {tr("Review claim")}
                  </Link>
                ) : (
                  <a href="#support">{tr("Review support")}</a>
                )}{" "}
                · {tr(issue.status)} · {when(issue.updated)}
              </p>
            ))}
          </>
        )}
      </details>
    </section>
  );
}
export default function Admin({
  state,
  admin,
  act,
}: {
  state: State;
  admin: AdminData;
  act: Act;
}) {
  const tr = useText();

  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const [mode, setMode] = useState("practice");

  const [uploading, setUploading] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  return (
    <>
      <span className="eyebrow">{tr("Operator workspace")}</span>
      <h1>{tr("Administration")}</h1>
      <p>
        <Link className="btn" href="/claims">
          {tr("Open fulfillment ·")}{" "}
          {
            state.desk.claims.filter((c) =>
              ["submitted", "approved", "disputed"].includes(c.phase),
            ).length
          }{" "}
          {tr("to review")}
        </Link>
      </p>
      <div className="row stats">
        {Object.entries(admin.stats).map(([k, v]) => (
          <div className="box" key={k}>
            <small>{tr(k)}</small>
            <h2>{v}</h2>
          </div>
        ))}
      </div>
      <Team team={admin.team} act={act} />
      <Readiness data={admin.operations} act={act} owner={!!admin.team} />
      <div className="split">
        <div>
          <section className="box">
            <h2>{tr("New draw")}</h2>
            <p>
              {tr(
                "Terms lock when you create a draft. You can still change photos until publication.",
              )}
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
                      images,
                      value:
                        b.mode === "prize" && b.retail
                          ? b.currency + " " + Number(b.retail).toFixed(2)
                          : undefined,
                      approved: b.approved === "on",
                      capacity: Number(b.capacity),
                      ends: Math.floor(
                        new Date(String(b.ends)).getTime() / 1000,
                      ),
                    },
                    "Draft created.",
                  )
                ) {
                  f.reset();
                  setMode("practice");
                  setImages([]);
                }
              }}
            >
              <CampaignFields
                mode={mode}
                onModeChange={setMode}
                enabled={state.desk.enabled}
              />
              <label>
                {tr("Draw title")}
                <input name="title" required minLength={3} maxLength={64} />
              </label>
              <label>
                {tr("Description")}
                <textarea
                  name="description"
                  required
                  minLength={6}
                  maxLength={1500}
                />
              </label>
              <ProductFields
                prize={mode === "prize"}
                preparing={setUploading}
                values={images}
                update={setImages}
              />
              <label>
                {tr("Illustration")}
                <select name="theme">
                  {themes.map((t) => (
                    <option key={t} value={t}>
                      {tr(t)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tr("Capacity")}
                <input
                  name="capacity"
                  type="number"
                  min={2}
                  max={10000}
                  required
                />
              </label>
              <label>
                {tr("Deadline in local time")}
                <input name="ends" type="datetime-local" required />
              </label>
              <small>{tr("From two minutes to 90 days ahead.")}</small>
              <button disabled={uploading}>{tr("Create draft")}</button>
            </form>
          </section>
          <section className="box">
            <h2 id="support">{tr("Support requests")}</h2>
            {!admin.messages.length && <p>{tr("Inbox clear.")}</p>}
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
                      {tr("Reply")}
                      <textarea
                        name="answer"
                        required
                        minLength={2}
                        maxLength={1000}
                      />
                    </label>
                    <button>{tr("Send reply")}</button>
                  </form>
                )}
              </div>
            ))}
          </section>
        </div>
        <section className="box">
          <h2>{tr("Campaigns")}</h2>
          {state.draws.map((d) => (
            <article key={d.id}>
              <hr />
              <div className="row">
                <Link prefetch={false} href={"/draw/" + d.id}>
                  {d.title}
                </Link>
                <span className="tag">{tr(d.state)}</span>
              </div>
              <p>
                {tr(label(d.rules))} · {d.count} / {d.capacity} · {when(d.ends)}
              </p>
              {!d.closed && (
                <CampaignPhotos
                  key={d.commitment}
                  d={d}
                  act={act}
                  editing={!!editing[d.id]}
                  setEditing={(v) =>
                    setEditing((prev) => ({ ...prev, [d.id]: v }))
                  }
                />
              )}
              {d.state === "closed" && awardOf(d.rules) ? (
                <p>
                  <Link href={"/claims#case-" + d.id}>
                    {tr("View fulfillment")}
                  </Link>
                </p>
              ) : (
                d.state === "closed" && (
                  <p className="fine">
                    {d.acknowledged
                      ? tr("Result acknowledged")
                      : tr("Awaiting winner acknowledgement")}
                  </p>
                )
              )}
              {d.state === "cancelled" && (
                <p className="fine">{tr(d.reason || "")}</p>
              )}
              {!d.closed && !editing[d.id] && (
                <>
                  <button
                    onClick={() => {
                      const real =
                        awardOf(d.rules)?.mode === "prize" &&
                        d.state !== "open";
                      if (
                        real &&
                        !window.confirm(
                          tr(
                            "Publish this real prize? Confirm you reviewed the locked terms and have reserved the item.",
                          ),
                        )
                      )
                        return;
                      act(
                        d.state === "open" ? "pause" : "publish",
                        { id: d.id, confirmed: real, commitment: d.commitment },
                        "Campaign updated.",
                      );
                    }}
                  >
                    {d.state === "open"
                      ? tr("Pause")
                      : d.state === "paused"
                        ? tr("Resume")
                        : tr("Publish")}
                  </button>
                  {!d.count && (
                    <details>
                      <summary>{tr("Cancel empty campaign")}</summary>
                      <form
                        onSubmit={(e) =>
                          act("cancel", { ...form(e), id: d.id }, "Cancelled.")
                        }
                      >
                        <label>
                          {d.state === "draft"
                            ? tr("Internal reason")
                            : tr("Public reason")}
                          <input
                            name="reason"
                            minLength={4}
                            maxLength={160}
                            required
                          />
                        </label>
                        <button className="danger">
                          {tr("Confirm cancellation")}
                        </button>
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
        <h2>{tr("Recent audit events")}</h2>
        {admin.events.map((a, i) => (
          <p key={i}>
            {when(a.at_time)} · {tr(a.action)}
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
