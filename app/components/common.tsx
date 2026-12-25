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
import { verify } from "@/lib/proof";
export type State = {
  user: Member | null;
  draws: Campaign[];
  messages: TicketMessage[];
  sessions: { current: number; started: number; expires: number }[];
  temporary: boolean;
  support: string | null;
};
export type AdminData = {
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
  const res = await fetch("/api/" + action, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Heydraw": "1" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(25000),
  });
  const result = await res.json();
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
          <small>{d.theme}</small>
          <span className="tag">
            {d.mine && d.mine === d.winner
              ? "You won"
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
        <progress value={d.count} max={d.capacity} />
        <Link className="line" href={href}>
          {d.closed ? "See result" : d.mine ? "View receipt" : "View draw"}
          <ArrowUpRight size={17} />
        </Link>
      </div>
    </article>
  );
}
function Validate({ d }: { d: Campaign }) {
  const [proof, setProof] = useState<Proof>();
  const [result, setResult] = useState("");
  async function run() {
    setResult("Checking…");
    try {
      const data = await request<Proof>("proof/" + d.id);
      setProof(data);
      setResult(
        (await verify(d, data))
          ? "Verified. The roster and winning receipt match."
          : "Verification failed. Please contact support.",
      );
    } catch {
      setResult("Could not verify. Retry in a secure browser.");
    }
  }
  return (
    <>
      <h2>Winning receipt</h2>
      <code>{d.winner}</code>
      <p>
        Closed {when(d.closed!)} · {d.reason}
      </p>
      <button onClick={run}>Verify result</button>
      <p role="status">{result}</p>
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
  d,
  user,
  act,
}: {
  d: Campaign;
  user: Member | null;
  act: Act;
}) {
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
        <strong>
          {d.count} of {d.capacity} spots taken
        </strong>
        <progress value={d.count} max={d.capacity} />
        <p>
          Deadline · {when(d.ends)}
          <br />
          Closes at capacity or the deadline. One equal chance per receipt. No
          purchase or real prize.
        </p>
        {d.mine && (
          <>
            <h2>
              <CheckCircle size={20} /> Your receipt
            </h2>
            <code>{d.mine}</code>
          </>
        )}
        {d.mine && d.mine === d.winner && (
          <div className="notice">
            <strong>Your receipt was selected!</strong>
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
          </div>
        )}
        {d.winner ? (
          <Validate d={d} />
        ) : d.state === "open" && !d.mine ? (
          user ? (
            user.role === "admin" ? (
              <p>Admins manage draws and cannot enter.</p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  act(
                    "enter",
                    { id: d.id, commitment: d.commitment, accepted: true },
                    "Entry confirmed. Keep your receipt.",
                  );
                }}
              >
                <label className="check">
                  <input type="checkbox" required /> I accept the{" "}
                  <Link href="/rules">draw rules</Link> and am at least 18.
                </label>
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
        <p className="fine">Rules · {d.rules}</p>
      </article>
    </div>
  );
}
