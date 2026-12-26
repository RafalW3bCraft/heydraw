import { useText } from "./Language";
import Image from "next/image";
import { PhotoPager, useProduct, Gallery, Countdown } from "./Product";
import type { emptyProfile } from "@/lib/model";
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
  profile: Partial<typeof emptyProfile>;
  desk: Desk;
  user: Member | null;
  draws: Campaign[];
  messages: TicketMessage[];
  sessions: { current: number; started: number; expires: number }[];
  temporary: boolean;
  setupAvailable: boolean;
  support: string | null;
};
export type Teammate = Pick<Member, "id" | "handle" | "joined" | "role">;
export type AdminData = {
  team: Teammate[] | null;
  operations: {
    checks: Record<string, boolean>;
    lastRun: number | null;
    previewRun: number | null;
    previewEnabled: boolean;
    mailSetup: Record<string, boolean>;
    mailTest: { attempted: number; status: string } | null;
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
  new Date(t * 1000).toLocaleString(
    typeof document !== "undefined" && document.documentElement.lang === "hi"
      ? "hi-IN"
      : undefined,
    {
      dateStyle: "medium",
      timeStyle: "short",
    },
  );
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
  const tr = useText();

  const { photos, title, retail } = useProduct(d);
  const [index, select] = useState(0);
  const href = "/draw/" + d.id;
  return (
    <article className="card">
      <div className="photoStage">
        <Link aria-label={title + tr(" details")} href={href}>
          {photos.length ? (
            <Image
              className="cardPhoto"
              unoptimized
              width={400}
              height={400}
              src={photos[index] || photos[0]}
              alt={title}
            />
          ) : (
            <Art theme={d.theme} />
          )}
        </Link>
        <PhotoPager count={photos.length} index={index} select={select} />
      </div>
      {member && (
        <button
          className="bookmark"
          aria-label={(d.favorite ? tr("Unsave ") : tr("Save ")) + title}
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
          <small>{tr(label(d.rules))}</small>
          <span className="tag">
            {d.mine && d.mine === d.winner
              ? awardOf(d.rules)
                ? tr("Selected")
                : tr("You won")
              : d.mine && d.state === "open"
                ? tr("Entered")
                : tr(d.state)}
          </span>
        </div>
        <h2>
          <Link href={href}>{title}</Link>
        </h2>
        {retail && (
          <div className="price">
            {retail}{" "}
            <small>
              {d.example ? tr("Example value") : tr("Estimated retail value")}
            </small>
          </div>
        )}
        <div className="row fine">
          <span>
            {d.count} / {d.capacity} {tr("entries")}
          </span>
          <strong>
            {d.closed ? tr("Final") : d.capacity - d.count + tr(" left")}
          </strong>
        </div>
        <progress
          aria-label={tr("Spots taken")}
          value={d.count}
          max={d.capacity}
        />
        <small className="due">
          {d.closed
            ? d.state === "cancelled"
              ? tr("No winner")
              : tr("Final odds · 1 in ") + d.count
            : tr("Ends ") + when(d.ends)}
        </small>
        <Link className="line" href={href}>
          {d.state === "cancelled"
            ? tr("See reason")
            : d.closed
              ? tr("See result")
              : d.mine
                ? tr("View receipt")
                : tr("View draw")}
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
    product: d.product,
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
  const tr = useText();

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
    setResult(tr("Checking…"));
    try {
      let receipt = "";
      if (saved) {
        try {
          if (saved.size > 65536) throw Error();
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
              tr(
                "The saved receipt does not match this draw or your entry. Check the file or contact support.",
              ),
            );
            return;
          }
          receipt = copy.receipt;
        } catch {
          setResult(tr("Choose an original Heydraw receipt file."));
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
            ? tr(
                "Verified. The original commitment matches and your saved receipt is on the roster. ",
              ) +
              (receipt === d.winner
                ? tr("Your receipt was selected.")
                : tr("A different receipt was selected."))
            : tr("Verified. The roster and winning receipt match.")
          : tr("Verification failed. Please contact support."),
      );
    } catch {
      setResult(tr("Could not verify. Retry in a secure browser."));
    } finally {
      setChecking(false);
    }
  }
  return (
    <>
      <h2>{tr("Winning receipt")}</h2>
      <code>{d.winner}</code>
      <p>
        {tr("Closed")} {when(d.closed!)} · {tr(d.reason || "")}
      </p>
      <details>
        <summary>{tr("Compare a saved receipt")}</summary>
        <label>
          {tr("Receipt file (optional)")}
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
          {tr(
            "The file stays in this browser. Choose Verify result to compare it with the public proof.",
          )}
        </small>
      </details>
      <button disabled={checking} onClick={run}>
        {tr("Verify result")}
      </button>
      <p role="status">{result}</p>
      {verified && proof && (
        <Reveal count={d.count} position={proof.position} />
      )}
      {proof && (
        <details>
          <summary>{tr("Inspect public proof")}</summary>
          <p>{tr("Seed")}</p>
          <code>{proof.secret}</code>
          <p>{tr("Roster hash")}</p>
          <code>{proof.roster}</code>
          <p>
            {tr("Winning position")} {proof.position + 1} {tr("of")}{" "}
            {proof.receipts.length}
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
  const tr = useText();

  const award = awardOf(d.rules);
  const { title, description, photos, brand, retail, original, specs } =
    useProduct(d);
  return (
    <>
      <div className="row wrap drawTools">
        <Link
          href={user?.role === "admin" ? "/admin" : d.closed ? "/results" : "/"}
        >
          ←{" "}
          {tr(
            user?.role === "admin"
              ? "Administration"
              : d.closed
                ? "Results"
                : "Explore draws",
          )}
        </Link>
        {user && (
          <button
            className="outline"
            aria-pressed={!!d.favorite}
            onClick={() =>
              act(
                "favorite",
                { id: d.id, saved: !d.favorite },
                d.favorite ? "Removed from saved draws." : "Draw saved.",
              )
            }
          >
            <Bookmark size={17} fill={d.favorite ? "currentColor" : "none"} />
            {tr(d.favorite ? "Unsave" : "Save")}
          </button>
        )}
      </div>
      <div className="split drawDetails">
        <div>
          {photos.length ? (
            <Gallery key={d.commitment} photos={photos} title={title} />
          ) : (
            <Art theme={d.theme} />
          )}
          <details className="box proofInfo">
            <summary>{tr("Commitment before entry")}</summary>
            <code>{d.commitment}</code>
            <small>{tr("Keep a copy to compare after closing.")}</small>
            <p>
              <Link href="/fairness">{tr("How to verify a result ↗")}</Link>
            </p>
          </details>
        </div>
        <article className="box">
          <div className="row">
            <span className="eyebrow">{tr(d.theme)}</span>
            <span className="tag">{tr(d.state)}</span>
          </div>
          <h1>{title}</h1>
          {(d.mine ||
            d.winner ||
            (d.state === "open" &&
              !d.restricted &&
              user?.role !== "admin")) && (
            <a className="jump" href="#response">
              {tr(
                d.mine
                  ? "Go to your receipt"
                  : d.winner
                    ? "Go to result"
                    : "Go to entry",
              )}{" "}
              ↓
            </a>
          )}
          {brand && <strong>{brand}</strong>}
          {(original || retail) && (
            <section className="prices">
              {retail && (
                <div>
                  <small>{tr("Estimated retail value")}</small>
                  <strong>{retail}</strong>
                </div>
              )}
              {original && (
                <div>
                  <small>{tr("Original price")}</small>
                  <strong>{original}</strong>
                </div>
              )}
              <div>
                <small>{tr("Entry")}</small>
                <strong>{tr("Free")}</strong>
              </div>
            </section>
          )}
          {d.example === 1 && (
            <small>
              {tr("Illustration and sample prices only. No item is offered.")}
            </small>
          )}
          <p className="description">{description}</p>
          {specs && (
            <details open>
              <summary>{tr("Specifications")}</summary>
              <ul>
                {specs
                  .split(/\n| · /)
                  .filter(Boolean)
                  .map((v, i) => (
                    <li key={i}>{v}</li>
                  ))}
              </ul>
            </details>
          )}
          {!d.closed && <Countdown ends={d.ends} />}
          {award && <AwardDetails a={award} />}
          <strong>
            {d.count} {tr("of")} {d.capacity} {tr("spots taken")}
          </strong>
          <progress
            aria-label={tr("Spots taken")}
            value={d.count}
            max={d.capacity}
          />
          <p>
            {tr("Deadline ·")} {when(d.ends)}
            <br />
            {tr(
              "Closes at capacity or the deadline. One equal chance per receipt. No purchase required.",
            )}{" "}
            {award?.mode !== "prize" && tr("No real prize.")}
          </p>
          {d.state === "open" && (
            <p className="odds">
              {tr("At capacity, each receipt has a 1 in")} {d.capacity}{" "}
              {tr("chance. If fewer enter, the final odds improve.")}
            </p>
          )}
          <div id="response" tabIndex={-1} />
          {d.mine && (
            <>
              <h2>
                <CheckCircle size={20} /> {tr("Your receipt")}
              </h2>
              <code>{d.mine}</code>
              <button className="outline" onClick={() => downloadReceipt(d)}>
                {tr("Download receipt")}
              </button>
              <p className="fine">
                {tr(
                  "Save this private file before closing to compare the commitment and receipt with the final result.",
                )}
              </p>
            </>
          )}
          {d.mine && d.mine === d.winner && (
            <div className="notice">
              <strong>{tr("Your receipt was selected!")}</strong>
              {award ? (
                <p>
                  <Link className="btn" href={"/claims#case-" + d.id}>
                    {tr("View claim")}
                  </Link>
                </p>
              ) : (
                <>
                  <p>
                    {tr("This is a practice result. No shipment or payment.")}
                  </p>
                  {d.acknowledged ? (
                    tr("Result acknowledged")
                  ) : (
                    <button
                      onClick={() =>
                        act("acknowledge", { id: d.id }, "Result acknowledged.")
                      }
                    >
                      {tr("Acknowledge result")}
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
                <p>{tr("Admins manage draws and cannot enter.")}</p>
              ) : d.restricted ? (
                <p>
                  {tr(
                    "You cannot enter a draw that existed during your admin access.",
                  )}
                </p>
              ) : award?.mode === "prize" && !verified ? (
                <Link href={"/claims?draw=" + d.id + "#email"} className="btn">
                  {tr("Verify email to enter")}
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
                    <input type="checkbox" required /> {tr("I accept the")}{" "}
                    <Link href="/rules">{tr("draw rules")}</Link>{" "}
                    {tr("and am at least 18.")}
                  </label>
                  {award?.mode === "prize" && (
                    <label className="check">
                      <input type="checkbox" required />{" "}
                      {tr(
                        "I meet the published eligibility requirements and accept the sponsor rules, email notifications and fulfillment process.",
                      )}
                    </label>
                  )}
                  <button>{tr("Enter free draw")}</button>
                </form>
              )
            ) : (
              <div className="row wrap">
                <Link className="btn" href={"/login?draw=" + d.id}>
                  {tr("Sign in to enter")}
                </Link>
                <Link href={"/register?draw=" + d.id}>
                  {tr("Create account")}
                </Link>
              </div>
            )
          ) : (
            <p>
              {d.reason ||
                (d.state === "paused"
                  ? tr("New entries are paused.")
                  : tr("Check back here for the result."))}
            </p>
          )}
          <p className="fine">
            {tr("Rules ·")} {award?.version || d.rules}
          </p>
        </article>
      </div>
    </>
  );
}
