import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Headphones,
  Camera,
  Backpack,
  LampDesk,
  Star,
  CheckCircle,
  ArrowUpRight,
  Bookmark,
} from "lucide-react";
import type { Campaign, Proof } from "@/lib/proof";
import type { Member, TicketMessage, Audit } from "@/lib/model";
import { Reveal } from "./Reveal";
import { verify } from "@/lib/proof";
import { awardOf, label, type Desk } from "@/lib/awards";
import { AwardDetails } from "./Claims";
export type State = {
  desk: Desk;
  user: Member | null;
  draws: Campaign[];
  messages: TicketMessage[];
  sessions: { current: number; started: number; expires: number }[];
  temporary: boolean;
  setupAvailable: boolean;
  support: string | null;
};
export type AdminData = {
  operations: {
    checks: Record<string, boolean>;
    lastRun: number | null;
    previewRun: number | null;
    previewEnabled: boolean;
    delivery: Record<string, number>;
    issues: { campaign: string | null; status: string; updated: number }[];
  };
  stats: { members: number; results: number; tickets: number };
  messages: TicketMessage[];
  events: Audit[];
};
export type Data = Record<string, unknown>;
export type Act = (
  action: string,
  body?: Data,
  message?: string,
) => Promise<boolean>;
export async function request<T>(action: string, body?: Data): Promise<T> {
  let res: Response;
  let result;
  try {
    res = await fetch("/api/" + action, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Heydraw": "1" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
    });
    result = await res.json();
  } catch {
    if (body)
      throw Error(
        "Connection interrupted. Check whether your change was saved before trying again.",
      );
    throw Error(
      "Unable to refresh Heydraw. Check your connection and select Refresh.",
    );
  }
  if (!res.ok) throw Error(result.error || "Please try again.");
  return result;
}
export const when = (t: number) =>
  new Date(t * 1000).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
export function form(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
}
export function Art({ theme }: { theme: string }) {
  const Icon =
    theme === "Audio"
      ? Headphones
      : theme === "Photography"
        ? Camera
        : theme === "Outdoors"
          ? Backpack
          : LampDesk;
  return (
    <div aria-hidden="true" className={"art " + theme}>
      <div className="orbit" />
      <Star className="star" size={19} />
      <Icon className="product" size={116} strokeWidth={1.55} />
      <span>✦</span>
    </div>
  );
}
export function Card({
  d,
  act,
  member,
}: {
  d: Campaign;
  act: Act;
  member: Member | null;
}) {
  const href = "/draw/" + d.id;
  return (
    <article className="card">
      <Link aria-label={d.title + " details"} href={href}>
        <Art theme={d.theme} />
      </Link>
      {member && (
        <button
          className="bookmark"
          aria-label={(d.favorite ? "Unsave " : "Save ") + d.title}
          aria-pressed={!!d.favorite}
          onClick={() =>
            act(
              "favorite",
              { id: d.id, saved: !d.favorite },
              d.favorite ? "Removed from saved draws." : "Draw saved.",
            )
          }
        >
          <Bookmark size={19} fill={d.favorite ? "currentColor" : "none"} />
        </button>
      )}
      <div className="pad">
        <div className="row">
          <small>{label(d.rules)}</small>
          <span className="tag">
            {d.mine && d.mine === d.winner
              ? awardOf(d.rules)
                ? "Selected"
                : "You won"
              : d.mine && d.state === "open"
                ? "Entered"
                : d.state}
          </span>
        </div>
        <h2>
          <Link href={href}>{d.title}</Link>
        </h2>
        <div className="row fine">
          <span>
            {d.count} / {d.capacity} entries
          </span>
          <strong>{d.closed ? "Final" : d.capacity - d.count + " left"}</strong>
        </div>
        <progress aria-label="Spots taken" value={d.count} max={d.capacity} />
        <small className="due">
          {d.closed
            ? d.state === "cancelled"
              ? "No winner"
              : "Final odds · 1 in " + d.count
            : "Ends " + when(d.ends)}
        </small>
        <Link className="line" href={href}>
          {d.state === "cancelled"
            ? "See reason"
            : d.closed
              ? "See result"
              : d.mine
                ? "View receipt"
                : "View draw"}
          <ArrowUpRight size={17} />
        </Link>
      </div>
    </article>
  );
}
function downloadReceipt(d: Campaign) {
  const { id, title, description, capacity, ends, theme, rules, commitment } =
    d;
  const copy = {
    format: "heydraw-1",
    id,
    title,
    description,
    capacity,
    ends,
    theme,
    rules,
    commitment,
    receipt: d.mine,
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(copy, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "heydraw-" + id + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function Validate({ d }: { d: Campaign }) {
  const [proof, setProof] = useState<Proof>();
  const [result, setResult] = useState("");
  const [saved, setSaved] = useState<File>();
  const [verified, setVerified] = useState(false);
  const [checking, setChecking] = useState(false);
  async function run() {
    if (checking) return;
    setChecking(true);
    setVerified(false);
    setProof(undefined);
    setResult("Checking…");
    try {
      let receipt = "";
      if (saved) {
        try {
          if (saved.size > 32768) throw Error();
          const copy = JSON.parse(await saved.text());
          if (
            copy.format !== "heydraw-1" ||
            typeof copy.receipt !== "string" ||
            !/^[0-9a-f]{32}$/.test(copy.receipt)
          )
            throw Error();
          if (
            copy.id !== d.id ||
            copy.commitment !== d.commitment ||
            (d.mine && copy.receipt !== d.mine)
          ) {
            setResult(
              "The saved receipt does not match this draw or your entry. Check the file or contact support.",
            );
            return;
          }
          receipt = copy.receipt;
        } catch {
          setResult("Choose an original Heydraw receipt file.");
          return;
        }
      }
      const data = await request<Proof>("proof/" + d.id);
      setProof(data);
      const ok =
        (await verify(d, data)) &&
        (!receipt || data.receipts.includes(receipt));
      setVerified(ok);
      setResult(
        ok
          ? receipt
            ? "Verified. The original commitment matches and your saved receipt is on the roster. " +
              (receipt === d.winner
                ? "Your receipt was selected."
                : "A different receipt was selected.")
            : "Verified. The roster and winning receipt match."
          : "Verification failed. Please contact support.",
      );
    } catch {
      setResult("Could not verify. Retry in a secure browser.");
    } finally {
      setChecking(false);
    }
  }
  return (
    <>
      <h2>Winning receipt</h2>
      <code>{d.winner}</code>
      <p>
        Closed {when(d.closed!)} · {d.reason}
      </p>
      <details>
        <summary>Compare a saved receipt</summary>
        <label>
          Receipt file (optional)
          <input
            type="file"
            accept=".json,application/json"
            disabled={checking}
            onChange={(e) => {
              setVerified(false);
              setResult("");
              setSaved(e.currentTarget.files?.[0]);
            }}
          />
        </label>
        <small>
          The file stays in this browser. Choose Verify result to compare it
          with the public proof.
        </small>
      </details>
      <button disabled={checking} onClick={run}>
        Verify result
      </button>
      <p role="status">{result}</p>
      {verified && proof && (
        <Reveal count={d.count} position={proof.position} />
      )}
      {proof && (
        <details>
          <summary>Inspect public proof</summary>
          <p>Seed</p>
          <code>{proof.secret}</code>
          <p>Roster hash</p>
          <code>{proof.roster}</code>
          <p>
            Winning position {proof.position + 1} of {proof.receipts.length}
          </p>
          {proof.receipts.map((r) => (
            <code key={r}>{r}</code>
          ))}
        </details>
      )}
    </>
  );
}
export function Detail({
  verified,
  d,
  user,
  act,
}: {
  d: Campaign;
  user: Member | null;
  act: Act;
  verified: boolean;
}) {
  const award = awardOf(d.rules);
  return (
    <div className="split">
      <div>
        <Art theme={d.theme} />
        <div className="box">
          <strong>Commitment before entry</strong>
          <code>{d.commitment}</code>
          <small>Keep a copy to compare after closing.</small>
          <p>
            <Link href="/fairness">How to verify a result ↗</Link>
          </p>
        </div>
      </div>
      <article className="box">
        <div className="row">
          <span className="eyebrow">{d.theme}</span>
          <span className="tag">{d.state}</span>
        </div>
        <h1>{d.title}</h1>
        <p>{d.description}</p>
        {award && <AwardDetails a={award} />}
        <strong>
          {d.count} of {d.capacity} spots taken
        </strong>
        <progress aria-label="Spots taken" value={d.count} max={d.capacity} />
        <p>
          Deadline · {when(d.ends)}
          <br />
          Closes at capacity or the deadline. One equal chance per receipt. No
          purchase required. {award?.mode !== "prize" && "No real prize."}
        </p>
        {d.state === "open" && (
          <p className="odds">
            At capacity, each receipt has a 1 in {d.capacity} chance. If fewer
            enter, the final odds improve.
          </p>
        )}
        {d.mine && (
          <>
            <h2>
              <CheckCircle size={20} /> Your receipt
            </h2>
            <code>{d.mine}</code>
            <button className="outline" onClick={() => downloadReceipt(d)}>
              Download receipt
            </button>
            <p className="fine">
              Save this private file before closing to compare the commitment
              and receipt with the final result.
            </p>
          </>
        )}
        {d.mine && d.mine === d.winner && (
          <div className="notice">
            <strong>Your receipt was selected!</strong>
            {award ? (
              <p>
                <Link className="btn" href={"/claims#case-" + d.id}>
                  View claim
                </Link>
              </p>
            ) : (
              <>
                <p>This is a practice result. No shipment or payment.</p>
                {d.acknowledged ? (
                  "Result acknowledged"
                ) : (
                  <button
                    onClick={() =>
                      act("acknowledge", { id: d.id }, "Result acknowledged.")
                    }
                  >
                    Acknowledge result
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {d.winner ? (
          <Validate key={d.id} d={d} />
        ) : d.state === "open" && !d.mine ? (
          user ? (
            user.role === "admin" ? (
              <p>Admins manage draws and cannot enter.</p>
            ) : award?.mode === "prize" && !verified ? (
              <Link href="/claims" className="btn">
                Verify email to enter
              </Link>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  act(
                    "enter",
                    {
                      id: d.id,
                      commitment: d.commitment,
                      accepted: true,
                      eligible: award?.mode === "prize",
                    },
                    "Entry confirmed. Keep your receipt.",
                  );
                }}
              >
                <label className="check">
                  <input type="checkbox" required /> I accept the{" "}
                  <Link href="/rules">draw rules</Link> and am at least 18.
                </label>
                {award?.mode === "prize" && (
                  <label className="check">
                    <input type="checkbox" required /> I meet the published
                    eligibility requirements and accept the sponsor rules, email
                    notifications and fulfillment process.
                  </label>
                )}
                <button>Enter free draw</button>
              </form>
            )
          ) : (
            <Link className="btn" href={"/login?draw=" + d.id}>
              Sign in to enter
            </Link>
          )
        ) : (
          <p>
            {d.reason ||
              (d.state === "paused"
                ? "New entries are paused."
                : "Check back here for the result.")}
          </p>
        )}
        <p className="fine">Rules · {award?.version || d.rules}</p>
      </article>
    </div>
  );
}
