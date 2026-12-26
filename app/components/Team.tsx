import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { request, form, when, type Act, type Teammate } from "./common";
import { useText } from "./Language";

export default function Team({
  team,
  act,
}: {
  team: Teammate[] | null;
  act: Act;
}) {
  const tr = useText();
  const [candidate, setCandidate] = useState<Teammate>();
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const grant = candidate?.role === "member";
  return (
    <details className="box team">
      <summary>
        <ShieldCheck size={18} /> {tr("Admin access")}
        {team && " · " + tr("Owner")}
      </summary>
      <p>
        {tr(
          "Admins can manage drafts, publish draws, read support requests and handle claims. They cannot enter draws or pick winners.",
        )}
      </p>
      {!team ? (
        <small>{tr("Only the site owner can change access.")}</small>
      ) : (
        <>
          <h3>{tr("Other admins")}</h3>
          {team.length === 0 ? (
            <p>{tr("No other admins yet.")}</p>
          ) : (
            team.map((a) => (
              <div key={a.id} className="row wrap">
                <strong>@{a.handle}</strong>
                <button
                  disabled={searching}
                  className="outline"
                  onClick={() => {
                    setCandidate(a);
                    setError("");
                  }}
                >
                  {tr("Review access")}
                </button>
              </div>
            ))
          )}
          <hr />
          {!candidate ? (
            <form
              onSubmit={async (e) => {
                const b = form(e);
                setSearching(true);
                setError("");
                try {
                  setCandidate(
                    await request<Teammate>("team-lookup", {
                      handle: b.account,
                    }),
                  );
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : "Please try again.",
                  );
                } finally {
                  setSearching(false);
                }
              }}
            >
              <label>
                {tr("Find an account by username")}
                <input
                  name="account"
                  autoComplete="off"
                  required
                  maxLength={30}
                />
              </label>
              <small>
                {tr(
                  "Use a separate administrator account with no draw entries.",
                )}
              </small>
              {error && <p role="alert">{tr(error)}</p>}
              <button disabled={searching}>{tr("Review access")}</button>
            </form>
          ) : (
            <form
              key={candidate.id}
              onSubmit={async (e) => {
                const b = form(e);
                if (
                  await act(
                    "team-access",
                    {
                      handle: candidate.handle,
                      id: candidate.id,
                      role: grant ? "admin" : "member",
                      current: b.current,
                      confirmed: b.confirmed === "on",
                    },
                    grant ? "Admin access granted" : "Admin access revoked",
                  )
                )
                  setCandidate(undefined);
              }}
            >
              <strong>
                @{candidate.handle} · {tr(candidate.role)}
              </strong>
              <small>
                {tr("Joined")} {when(candidate.joined)}
              </small>
              <p>
                {tr(
                  "This change signs the account out on every device. Verify the username with the account holder first.",
                )}
              </p>
              <label className="check">
                <input name="confirmed" type="checkbox" required />
                {tr(
                  grant
                    ? "I authorize full admin access for this account."
                    : "I want to return this account to member access.",
                )}
              </label>
              <label>
                {tr("Current password")}
                <input
                  name="current"
                  autoComplete="current-password"
                  type="password"
                  minLength={12}
                  required
                />
              </label>
              <div className="row wrap">
                <button className={grant ? "" : "danger"}>
                  {tr(grant ? "Grant admin access" : "Revoke admin access")}
                </button>
                <button
                  className="outline"
                  type="button"
                  onClick={() => setCandidate(undefined)}
                >
                  {tr("Cancel")}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </details>
  );
}
