"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Play,
  Bell,
  Ticket,
  ShieldCheck,
  ArrowRight,
  Search,
  Bookmark,
  UserRound,
  LayoutGrid,
  Trophy,
  Tickets,
  RefreshCw,
} from "lucide-react";
import { policies, themes } from "@/lib/model";
import {
  request,
  Card,
  Detail,
  type Act,
  type State,
  type AdminData,
} from "./common";
import { Auth, Profile, Support } from "./Account";
import DrawLab from "./Reveal";
import Admin from "./Admin";
import Claims from "./Claims";
import { awardOf } from "@/lib/awards";
import Policies from "./Policies";
const menu = [
  ["explore", "Explore", LayoutGrid],
  ["entries", "My entries", Tickets],
  ["saved", "Saved", Bookmark],
  ["results", "Results", Trophy],
] as const;
function nextPage() {
  if (new URLSearchParams(location.search).get("next") === "claims")
    return "/claims";
  const id = new URLSearchParams(location.search).get("draw");
  return id && /^[0-9a-f-]{36}$/.test(id) ? "/draw/" + id : "/profile";
}
function Catalog({
  page,
  state,
  act,
}: {
  page: string;
  state: State;
  act: Act;
}) {
  const [query, setQuery] = useState(""),
    [theme, setTheme] = useState("All"),
    [sort, setSort] = useState("Closing soon");
  const prizes = state.draws.some(
    (d) => awardOf(d.rules)?.mode === "prize" && d.state !== "draft",
  );
  const draws = state.draws
    .filter((d) =>
      page === "entries"
        ? d.mine
        : page === "saved"
          ? d.favorite
          : page === "results"
            ? d.closed
            : d.state === "open" || d.state === "paused",
    )
    .filter(
      (d) =>
        (theme === "All" || d.theme === theme) &&
        [d.title, d.theme, d.description]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    );
  if (sort === "Most filled")
    draws.sort((a, b) => b.count / b.capacity - a.count / a.capacity);
  if (page === "results")
    draws.sort((a, b) => Number(b.closed) - Number(a.closed));
  return (
    <>
      {page === "explore" && (
        <section className="hero">
          <div>
            <span className="eyebrow">
              <ShieldCheck size={16} />{" "}
              {prizes ? "Free entry" : "Free practice draws"}
            </span>
            <h1>
              Pick a draw.
              <br />
              <em>Check the result.</em>
            </h1>
            <p>
              Keep your receipt and verify the winner yourself.
              <br />
              {prizes
                ? "Only draws labeled Real prize offer an item."
                : "This preview has no real prizes."}
            </p>
            <div className="tryLinks">
              <Link className="btn lime" href="/try">
                <Play size={16} fill="currentColor" />
                Try a draw
              </Link>
              <Link href="/fairness">
                How it works <ArrowRight size={16} />
              </Link>
            </div>
          </div>
          <div aria-hidden="true" className="poster">
            <div className="sun" />
            <div className="ghostTicket ticket" />
            <div className="ticket">
              <div className="row">
                <span>heydraw</span>
                <Ticket size={23} />
              </div>
              <strong>
                GOOD
                <br />
                LUCK<span>.</span>
              </strong>
              <div className="bars" />
              <small>PREVIEW · 001</small>
            </div>
            <b>✦</b>
          </div>
        </section>
      )}
      <div className="row wrap sectionTitle">
        <h2>
          {page === "explore"
            ? "Explore draws"
            : menu.find((m) => m[0] === page)?.[1]}{" "}
          <small>{draws.length}</small>
        </h2>
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            aria-label="Search draws"
            placeholder="Search draws"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="row wrap filters">
        <div className="chips">
          {["All", ...themes].map((t) => (
            <button
              key={t}
              aria-pressed={t === theme}
              onClick={() => setTheme(t)}
            >
              {t}
            </button>
          ))}
        </div>
        {page !== "results" && (
          <select
            aria-label="Sort draws"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option>Closing soon</option>
            <option>Most filled</option>
          </select>
        )}
      </div>
      {draws.length ? (
        <div className="grid">
          {draws.map((d) => (
            <Card key={d.id} d={d} act={act} member={state.user} />
          ))}
        </div>
      ) : (
        <div className="box empty">
          <Ticket size={36} />
          <h2>
            {query || theme !== "All"
              ? "No matching draws"
              : page === "results"
                ? "No results yet"
                : page === "explore"
                  ? "No open draws yet"
                  : "Nothing here yet"}
          </h2>
          <p>
            {page === "results"
              ? "Completed draws and verification records appear here."
              : "Browse open draws or change your filters."}
          </p>
          {query || theme !== "All" ? (
            <button
              className="outline"
              onClick={() => {
                setQuery("");
                setTheme("All");
              }}
            >
              Clear filters
            </button>
          ) : (
            <Link href={page === "results" ? "/try" : "/"}>
              {page === "results" ? "Try a sample result" : "Browse all draws"}
            </Link>
          )}
        </div>
      )}
    </>
  );
}
export default function Studio({ page }: { page: string }) {
  const [state, setState] = useState<State>(),
    [admin, setAdmin] = useState<AdminData>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [recovery, setRecovery] = useState("");
  const generation = useRef(0);
  const pending = useRef(false);
  const refresh = useCallback(async () => {
    const next = ++generation.current;
    try {
      const s = await request<State>("state");
      if (next !== generation.current) return;
      setState(s);
      if (page === "admin" && s.user?.role === "admin") {
        const details = await request<AdminData>("admin");
        if (next === generation.current) setAdmin(details);
      }
    } catch (e) {
      if (next === generation.current)
        setError(e instanceof Error ? e.message : "Please reload.");
    }
  }, [page]);
  useEffect(() => {
    document.title =
      (page.startsWith("draw/")
        ? "Draw details"
        : (menu.find((m) => m[0] === page)?.[1] ??
          (page === "try"
            ? "Try a draw"
            : page[0].toUpperCase() + page.slice(1)))) + " · Heydraw";
    const update = () => {
      if (!document.hidden && !pending.current) void refresh();
    };
    const first = setTimeout(update, 0);
    const clock = setInterval(update, 30000);
    window.addEventListener("focus", update);
    window.addEventListener("pageshow", update);
    return () => {
      clearTimeout(first);
      clearInterval(clock);
      window.removeEventListener("focus", update);
      window.removeEventListener("pageshow", update);
    };
  }, [page, refresh]);
  const act: Act = async (action, body = {}, message = "") => {
    if (pending.current) return false;
    pending.current = true;
    generation.current++;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await request<{ recovery?: string }>(action, body);
      if (data.recovery) {
        setRecovery(data.recovery);
        window.scrollTo(0, 0);
        return true;
      }
      if (["login", "logout", "remove", "setup"].includes(action)) {
        location.assign(
          action === "login" ? nextPage() : action === "setup" ? "/admin" : "/",
        );
        return true;
      }
      setNotice(message);
      await refresh();
      return true;
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not save. Refresh to check before retrying.",
      );
      await refresh();
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const m = state?.user;
  const alert = m?.alerts
    ? state?.draws.find(
        (d) =>
          d.mine && d.mine === d.winner && !d.acknowledged && !awardOf(d.rules),
      )
    : null;
  function content() {
    if (recovery)
      return (
        <section className="box narrow">
          <h1>Save your recovery code</h1>
          <p>
            Store this once-only code somewhere private. You’ll need it to reset
            your password. We cannot send it by email.
          </p>
          <code>{recovery}</code>
          <button onClick={() => location.replace(nextPage())}>
            I saved my code
          </button>
        </section>
      );
    if (page === "try") return <DrawLab />;
    if (policies.some((p) => p === page))
      return (
        <>
          <Policies page={page} email={state?.support || "info@heydraw.cv"} />
          {page === "contact" && state && <Support state={state} act={act} />}
        </>
      );
    if (!state)
      return (
        <p role="status">{error ? "Unable to load." : "Loading Heydraw…"}</p>
      );
    if (page === "claims") return <Claims act={act} state={state} />;
    if (page.startsWith("draw/")) {
      const d = state.draws.find((d) => page === "draw/" + d.id);
      return d ? (
        <Detail
          verified={!!state.desk.email}
          d={d}
          user={state.user}
          act={act}
        />
      ) : (
        <div className="box">
          <h1>Draw unavailable</h1>
          <Link href="/">Return to Explore</Link>
        </div>
      );
    }
    if (["login", "register", "recover"].includes(page))
      return m ? (
        <div className="box narrow">
          <p>Signed in as {m.nickname}.</p>
          <Link href="/profile">View profile</Link>
        </div>
      ) : (
        <Auth act={act} page={page} />
      );
    if (!m && !["explore", "results"].includes(page))
      return <Auth page="login" act={act} />;
    if (page === "setup" && !state.setupAvailable) {
      const owner = m?.role === "admin";
      return (
        <section className="box narrow">
          <h1>{owner ? "Administrator active" : "Setup unavailable"}</h1>
          <p>
            {owner
              ? "Your account already manages campaigns and support."
              : "Operator setup is limited to an unused account during initial configuration."}
          </p>
          <Link className="btn" href={owner ? "/admin" : "/profile"}>
            {owner ? "Open administration" : "Return to profile"}
          </Link>
        </section>
      );
    }
    if (page === "profile" || page === "setup")
      return <Profile act={act} state={state} setup={page === "setup"} />;
    if (page === "admin")
      return m?.role !== "admin" ? (
        <div className="box">
          <h1>Admin access required</h1>
          <Link href="/">Back to draws</Link>
        </div>
      ) : admin ? (
        <Admin state={state} act={act} admin={admin} />
      ) : (
        <p>Loading administration…</p>
      );
    return <Catalog page={page} act={act} state={state} />;
  }
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header>
        <div className="bound head">
          <Link className="logo" href="/">
            <Ticket size={32} fill="#d1f580" />
            heydraw<span>.</span>
          </Link>
          <nav>
            {menu.map(([id, name, Icon]) => (
              <Link
                key={id}
                href={id === "explore" ? "/" : "/" + id}
                aria-current={id === page ? "page" : undefined}
              >
                <Icon size={17} />
                {name}
              </Link>
            ))}
          </nav>
          <div className="actions">
            {m ? (
              <>
                {m.role === "admin" && <Link href="/admin">Admin</Link>}
                <Link
                  href="/claims"
                  className="bell"
                  aria-label="Claims and notifications"
                >
                  <Bell size={19} />
                  {state?.desk.notices.some((n) => !n.seen) && <i />}
                </Link>
                <Link className="btn" href="/profile" aria-label="Profile">
                  <UserRound size={17} />
                  <span>{m.nickname}</span>
                </Link>
              </>
            ) : (
              <>
                <Link href="/login">Sign in</Link>
                <Link className="btn" href="/register">
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main" className="bound">
        {state?.temporary && (
          <div className="temporary">
            Temporary preview · Free hosting may reset accounts, entries and
            results after inactivity or restart. Use a test nickname.
          </div>
        )}
        {alert && !recovery && (
          <Link className="notice" href={"/draw/" + alert.id}>
            Your receipt was selected in {alert.title}. View result →
          </Link>
        )}
        {(notice || error || busy) && (
          <div
            className={"toast " + (error ? "error" : "")}
            role={error ? "alert" : "status"}
          >
            {error || (busy ? "Saving…" : notice)}
            {!busy && (
              <button
                aria-label="Dismiss"
                onClick={() => {
                  setNotice("");
                  setError("");
                  if (error) void refresh();
                }}
              >
                ×
              </button>
            )}
          </div>
        )}
        <div inert={busy} aria-busy={busy}>
          {content()}
        </div>
      </main>
      <footer className="bound">
        <div className="row wrap">
          <strong>Heydraw · Free entry</strong>
          <button
            className="plain"
            onClick={() => {
              setError("");
              void refresh();
              setNotice("Refreshing draw data.");
            }}
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
        <div className="foot">
          <Link href="/try">Try a draw</Link>
          <Link href="/claims">Claims</Link>
          {policies.map((p) => (
            <Link prefetch={false} key={p} href={"/" + p}>
              {p}
            </Link>
          ))}
        </div>
      </footer>
    </>
  );
}
