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
  return (
    <label>
      {label}
      <input
        name={name}
        type="password"
        minLength={12}
        maxLength={128}
        required
        autoComplete={fresh ? "new-password" : "current-password"}
        placeholder="At least 12 characters"
      />
    </label>
  );
}
export function Auth({ page, act }: { page: string; act: Act }) {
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
      <span className="eyebrow">Heydraw · Free entry</span>
      <h1>{label}</h1>
      <form
        onSubmit={(e) => {
          const b = form(e);
          act(page, { ...b, accepted: b.accepted === "on" });
        }}
      >
        {register && (
          <label>
            Nickname
            <input
              required
              name="nickname"
              minLength={2}
              maxLength={36}
              placeholder="Blue Sky"
            />
          </label>
        )}
        <label>
          Username
          <input
            name="handle"
            pattern="[A-Za-z][A-Za-z0-9_]{2,29}"
            required
            autoComplete="username"
            placeholder="blue_sky"
            title="Start with a letter. Use 3–30 letters, digits or underscores."
          />
        </label>
        {recover && (
          <label>
            One-time recovery code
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
              Use a pseudonym and a unique password. You’ll receive a one-time
              recovery code.
            </small>
            <label className="check">
              <input type="checkbox" name="accepted" required /> I’m 18+ and
              agree to the <Link href="/terms">terms</Link>,{" "}
              <Link href="/rules">rules</Link> and{" "}
              <Link href="/privacy">privacy notice</Link>.
            </label>
          </>
        )}
        <button>{label}</button>
      </form>
      <p>
        {register || recover ? (
          <Link href={"/login" + suffix}>Back to sign in</Link>
        ) : (
          <>
            <Link href={"/register" + suffix}>Create account</Link> ·{" "}
            <Link href="/recover">Forgot password?</Link>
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
  const m = state.user!;
  if (setup)
    return (
      <div className="box narrow">
        <h1>Operator setup</h1>
        <p>
          One-time setup requires the private Render configuration code. This
          account will no longer be able to enter draws.
        </p>
        <form
          onSubmit={(e) => act("setup", form(e), "Administrator activated.")}
        >
          <Secret name="current" label="Current password" />
          <label>
            Operator code
            <input name="code" type="password" autoComplete="off" required />
          </label>
          <button>Activate administrator</button>
        </form>
      </div>
    );
  return (
    <>
      <h1>Your profile</h1>
      <div className="split">
        <div>
          <section className="box">
            <span className="tag">{m.role}</span>
            <h2>@{m.handle}</h2>
            <p>Joined {when(m.joined)}</p>
            <form
              onSubmit={(e) => {
                const b = form(e);
                act(
                  "profile",
                  { ...b, alerts: b.alerts === "on" },
                  "Settings saved.",
                );
              }}
            >
              <label>
                Nickname
                <input
                  name="nickname"
                  defaultValue={m.nickname}
                  required
                  minLength={2}
                  maxLength={36}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  name="alerts"
                  defaultChecked={!!m.alerts}
                />{" "}
                Show practice result reminders
              </label>
              <button>Save settings</button>
            </form>
          </section>
          <section className="box">
            <p>
              <Link href="/claims">Claims and notifications →</Link>
            </p>
            <h2>Signed-in sessions</h2>
            {state.sessions.map((s, i) => (
              <p key={i}>
                <strong>{s.current ? "This session" : "Other session"}</strong>
                <br />
                Expires {when(s.expires)}
              </p>
            ))}
            <button
              className="outline"
              onClick={() => act("revoke", {}, "Other sessions signed out.")}
            >
              Sign out other sessions
            </button>{" "}
            <button onClick={() => act("logout")}>Sign out</button>
          </section>
        </div>
        <div>
          <section className="box">
            <h2>Change password</h2>
            <p>Other sessions end and your recovery code changes.</p>
            <form onSubmit={(e) => act("password", form(e))}>
              <Secret name="current" label="Current password" />
              <Secret label="New password" fresh />
              <button>Change password</button>
            </form>
          </section>
          {m.role === "member" && (
            <details className="box">
              <summary>Close account</summary>
              <p>
                This permanently deletes your profile, sessions, saved items and
                support messages. Anonymous tickets remain in their draws.
                Resolve open prize and rehearsal entries or claims first.
              </p>
              <form onSubmit={(e) => act("remove", form(e))}>
                <label>
                  Type your username to confirm
                  <input name="confirm" required />
                </label>
                <Secret name="current" />
                <button className="danger">Permanently close account</button>
              </form>
            </details>
          )}
        </div>
      </div>
    </>
  );
}
export function Support({ state, act }: { state: State; act: Act }) {
  return (
    <section className="box prose">
      <h2>Private support inbox</h2>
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
              Question
              <textarea required minLength={8} maxLength={1000} name="body" />
            </label>
            <button>Send question</button>
          </form>
          {state.messages.map((m) => (
            <article key={m.id}>
              <hr />
              <small>{when(m.at_time)}</small>
              <p>{m.body}</p>
              <strong>{m.answer || "Waiting for a reply"}</strong>
            </article>
          ))}
        </>
      ) : (
        <Link href="/login">Sign in to send a private question</Link>
      )}
    </section>
  );
}
