import { useText } from "./Language";
import { useContext, useState } from "react";
import { Language } from "./Language";
import { Upload } from "./Product";
import Link from "next/link";
import { form, when, type Act, type State } from "./common";
function Secret({
  label = "Password",
  name = "password",
  fresh = false,
}: {
  label?: string;
  name?: string;
  fresh?: boolean;
}) {
  const tr = useText();

  return (
    <label>
      {tr(label)}
      <input
        name={name}
        type="password"
        minLength={12}
        maxLength={128}
        required
        autoComplete={fresh ? "new-password" : "current-password"}
        placeholder={tr("At least 12 characters")}
      />
    </label>
  );
}
export function Auth({ page, act }: { page: string; act: Act }) {
  const tr = useText();

  const register = page === "register",
    recover = page === "recover";
  const label = register
    ? "Create account"
    : recover
      ? "Reset password"
      : "Sign in";
  const draw =
    typeof window !== "undefined"
      ? new URLSearchParams(location.search).get("draw")
      : null;
  const suffix = draw ? "?draw=" + encodeURIComponent(draw) : "";
  return (
    <div className="box narrow">
      <span className="eyebrow">{tr("Heydraw · Free entry")}</span>
      <h1>{tr(label)}</h1>
      <form
        onSubmit={(e) => {
          const b = form(e);
          act(page, {
            ...b,
            language: document.documentElement.lang,
            accepted: b.accepted === "on",
          });
        }}
      >
        {register && (
          <label>
            {tr("Nickname")}
            <input
              required
              name="nickname"
              minLength={2}
              maxLength={36}
              placeholder={tr("Blue Sky")}
            />
          </label>
        )}
        <label>
          {tr("Username")}
          <input
            name="handle"
            pattern="[A-Za-z][A-Za-z0-9_]{2,29}"
            required
            autoComplete="username"
            placeholder="blue_sky"
            title={tr(
              "Start with a letter. Use 3–30 letters, digits or underscores.",
            )}
          />
        </label>
        {recover && (
          <label>
            {tr("One-time recovery code")}
            <input name="code" required autoComplete="off" type="password" />
          </label>
        )}
        <Secret
          fresh={register || recover}
          label={recover ? "New password" : "Password"}
        />
        {register && (
          <>
            <small>
              {tr(
                "Use a pseudonym and a unique password. You’ll receive a one-time recovery code.",
              )}
            </small>
            <label className="check">
              <input type="checkbox" name="accepted" required />{" "}
              {tr("I’m 18+ and agree to the")}{" "}
              <Link href="/terms">{tr("terms")}</Link>,{" "}
              <Link href="/rules">{tr("rules")}</Link> {tr("and")}{" "}
              <Link href="/privacy">{tr("privacy notice")}</Link>.
            </label>
          </>
        )}
        <button>{tr(label)}</button>
      </form>
      <p>
        {register || recover ? (
          <Link href={"/login" + suffix}>{tr("Back to sign in")}</Link>
        ) : (
          <>
            <Link href={"/register" + suffix}>{tr("Create account")}</Link> ·{" "}
            <Link href="/recover">{tr("Forgot password?")}</Link>
          </>
        )}
      </p>
    </div>
  );
}
export function Profile({
  state,
  act,
  setup,
}: {
  state: State;
  act: Act;
  setup: boolean;
}) {
  const tr = useText();

  const m = state.user!;
  const lang = useContext(Language);
  const [uploading, setUploading] = useState(false);
  const [avatar, setAvatar] = useState(state.profile.avatar || "");
  if (setup)
    return (
      <div className="box narrow">
        <h1>{tr("Operator setup")}</h1>
        <p>
          {tr(
            "One-time setup requires the private Render configuration code. This account will no longer be able to enter draws.",
          )}
        </p>
        <form
          onSubmit={(e) => act("setup", form(e), "Administrator activated.")}
        >
          <Secret name="current" label="Current password" />
          <label>
            {tr("Operator code")}
            <input name="code" type="password" autoComplete="off" required />
          </label>
          <button>{tr("Activate administrator")}</button>
        </form>
      </div>
    );
  return (
    <>
      <h1>{tr("Your profile")}</h1>
      <div className="split">
        <div>
          <section className="box">
            <div className="row wrap">
              <span className="tag">{tr(m.role)}</span>
              <Link href="/guide">{tr("Video guide")}</Link>
            </div>
            <h2>@{m.handle}</h2>
            <p>
              {tr("Joined")} {when(m.joined)}
            </p>
            <form
              onSubmit={(e) => {
                const b = form(e);
                act(
                  "profile",
                  {
                    ...b,
                    ...(avatar !== (state.profile.avatar || "")
                      ? { avatar }
                      : {}),
                    alerts: b.alerts === "on",
                  },
                  "Settings saved.",
                );
              }}
            >
              <label>
                {tr("Language / भाषा")}
                <select name="language" defaultValue={lang}>
                  <option value="en">{tr("English")}</option>
                  <option value="hi">हिन्दी</option>
                </select>
              </label>
              <Upload
                preparing={setUploading}
                single
                values={avatar ? [avatar] : []}
                update={(items) => setAvatar(items[0] || "")}
              />
              <label>
                {tr("Nickname")}
                <input
                  name="nickname"
                  defaultValue={m.nickname}
                  required
                  minLength={2}
                  maxLength={36}
                />
              </label>
              <details>
                <summary>{tr("Personal details and address")}</summary>
                <p className="fine">
                  {tr(
                    "Optional and private. Use sample details in the preview. Clear fields and save to remove them. These details are never sent to sponsors.",
                  )}
                </p>
                <label>
                  {tr("Full name")}
                  <input
                    name="fullName"
                    autoComplete="name"
                    maxLength={80}
                    defaultValue={state.profile.fullName}
                  />
                </label>
                <label>
                  {tr("Street address")}
                  <textarea
                    name="address"
                    autoComplete="street-address"
                    maxLength={350}
                    defaultValue={state.profile.address}
                  />
                </label>
                <label>
                  {tr("City")}
                  <input
                    name="city"
                    autoComplete="address-level2"
                    maxLength={80}
                    defaultValue={state.profile.city}
                  />
                </label>
                <label>
                  {tr("Postal code")}
                  <input
                    name="postal"
                    autoComplete="postal-code"
                    maxLength={16}
                    defaultValue={state.profile.postal}
                  />
                </label>
                <label>
                  {tr("Country")}
                  <input
                    name="country"
                    autoComplete="country-name"
                    maxLength={60}
                    defaultValue={state.profile.country}
                  />
                </label>
              </details>
              <label className="check">
                <input
                  type="checkbox"
                  name="alerts"
                  defaultChecked={!!m.alerts}
                />{" "}
                {tr("Show practice result reminders")}
              </label>
              <button disabled={uploading}>{tr("Save settings")}</button>
            </form>
          </section>
          <section className="box">
            <p>
              <Link href="/claims">{tr("Claims and notifications →")}</Link>
            </p>
            <h2>{tr("Signed-in sessions")}</h2>
            {state.sessions.map((s, i) => (
              <p key={i}>
                <strong>
                  {s.current ? tr("This session") : tr("Other session")}
                </strong>
                <br />
                {tr("Expires")} {when(s.expires)}
              </p>
            ))}
            <button
              className="outline"
              onClick={() => act("revoke", {}, "Other sessions signed out.")}
            >
              {tr("Sign out other sessions")}
            </button>{" "}
            <button onClick={() => act("logout")}>{tr("Sign out")}</button>
          </section>
        </div>
        <div>
          <section className="box">
            <h2>{tr("Change password")}</h2>
            <p>{tr("Other sessions end and your recovery code changes.")}</p>
            <form onSubmit={(e) => act("password", form(e))}>
              <Secret name="current" label="Current password" />
              <Secret label="New password" fresh />
              <button>{tr("Change password")}</button>
            </form>
          </section>
          {m.role === "member" && (
            <details className="box">
              <summary>{tr("Close account")}</summary>
              <p>
                {tr(
                  "This permanently deletes your profile, sessions, saved items and support messages. Anonymous tickets remain in their draws. Resolve open prize and rehearsal entries or claims first.",
                )}
              </p>
              <form onSubmit={(e) => act("remove", form(e))}>
                <label>
                  {tr("Type your username to confirm")}
                  <input name="confirm" required />
                </label>
                <Secret name="current" />
                <button className="danger">
                  {tr("Permanently close account")}
                </button>
              </form>
            </details>
          )}
        </div>
      </div>
    </>
  );
}
export function Support({ state, act }: { state: State; act: Act }) {
  const tr = useText();

  return (
    <section className="box prose">
      <h2>{tr("Private support inbox")}</h2>
      {state.user ? (
        <>
          <form
            onSubmit={async (e) => {
              const f = e.currentTarget;
              if (
                await act(
                  "support",
                  form(e),
                  "Message sent. Replies will appear here.",
                )
              )
                f.reset();
            }}
          >
            <label>
              {tr("Question")}
              <textarea required minLength={8} maxLength={1000} name="body" />
            </label>
            <button>{tr("Send question")}</button>
          </form>
          {state.messages.map((m) => (
            <article key={m.id}>
              <hr />
              <small>{when(m.at_time)}</small>
              <p>{m.body}</p>
              <strong>{m.answer || tr("Waiting for a reply")}</strong>
            </article>
          ))}
        </>
      ) : (
        <Link href="/login?next=contact">
          {tr("Sign in to send a private question")}
        </Link>
      )}
    </section>
  );
}
