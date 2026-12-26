"use client";
import { useText } from "./Language";
import { useCallback, useEffect, useRef, useState } from "react";
import { Language } from "./Language";
import { productOf } from "@/lib/products";
import Guide from "./Guide";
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
  const next = new URLSearchParams(location.search).get("next");
  if (next === "contact") return "/contact";
  if (next === "claims")
    return (
      "/claims" +
      (/^#case-[0-9a-f-]{36}$/.test(location.hash) ? location.hash : "")
    );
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
  const tr = useText();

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
        [
          d.title,
          d.theme,
          tr(d.theme),
          d.description,
          ...Object.entries(productOf(d) ?? {})
            .filter(([k]) => k !== "images")
            .map(([, v]) => v),
        ]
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
              {prizes ? tr("Free entry") : tr("Free practice draws")}
            </span>
            <h1>
              {tr("Pick a draw.")}
              <br />
              <em>{tr("Check the result.")}</em>
            </h1>
            <p>
              {tr("Keep your receipt and verify the winner yourself.")}
              <br />
              {prizes
                ? tr("Only draws labeled Real prize offer an item.")
                : tr("This preview has no real prizes.")}
            </p>
            <div className="tryLinks">
              <Link className="btn lime" href="/try">
                <Play size={16} fill="currentColor" />
                {tr("Try a draw")}
              </Link>
              <Link href="/guide">
                {tr("Video guide")} <ArrowRight size={16} />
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
            ? tr("Explore draws")
            : tr(menu.find((m) => m[0] === page)?.[1] || "")}{" "}
          <small>{draws.length}</small>
        </h2>
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            aria-label={tr("Search draws")}
            placeholder={tr("Search draws")}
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
              {tr(t)}
            </button>
          ))}
        </div>
        {page !== "results" && (
          <select
            aria-label={tr("Sort draws")}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="Closing soon">{tr("Closing soon")}</option>
            <option value="Most filled">{tr("Most filled")}</option>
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
              ? tr("No matching draws")
              : page === "results"
                ? tr("No results yet")
                : page === "explore"
                  ? tr("No open draws yet")
                  : tr("Nothing here yet")}
          </h2>
          <p>
            {page === "results"
              ? tr("Completed draws and verification records appear here.")
              : tr("Browse open draws or change your filters.")}
          </p>
          {query || theme !== "All" ? (
            <button
              className="outline"
              onClick={() => {
                setQuery("");
                setTheme("All");
              }}
            >
              {tr("Clear filters")}
            </button>
          ) : (
            <Link href={page === "results" ? "/try" : "/"}>
              {page === "results"
                ? tr("Try a sample result")
                : tr("Browse all draws")}
            </Link>
          )}
        </div>
      )}
    </>
  );
}
export default function Studio({ page }: { page: string }) {
  const [locale, setLocale] = useState("en");
  const lang = locale;
  const tr = useText(lang);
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
      const s = await request<State>(
        page === "profile" ? "state?profile=1" : "state",
      );
      if (next !== generation.current) return;
      if (s.profile.language) {
        setLocale(s.profile.language);
        try {
          localStorage.setItem("language", s.profile.language);
        } catch {}
      }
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
    const update = () => {
      if (!document.hidden && !pending.current) void refresh();
    };
    const first = setTimeout(() => {
      try {
        if (localStorage.getItem("language") === "hi") setLocale("hi");
      } catch {}
      update();
    }, 0);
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
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      tr(
        page.startsWith("draw/")
          ? "Draw details"
          : (menu.find((m) => m[0] === page)?.[1] ??
              (page === "try"
                ? "Try a draw"
                : page[0].toUpperCase() + page.slice(1))),
      ) + " · Heydraw";
  }, [lang, page, tr]);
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
          <h1>{tr("Save your recovery code")}</h1>
          <p>
            {tr(
              "Store this once-only code somewhere private. You’ll need it to reset your password. We cannot send it by email.",
            )}
          </p>
          <code>{recovery}</code>
          <button onClick={() => location.replace(nextPage())}>
            {tr("I saved my code")}
          </button>
        </section>
      );
    if (page === "guide") return <Guide />;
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
        <p role="status">
          {error ? tr("Unable to load.") : tr("Loading Heydraw…")}
        </p>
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
          <h1>{tr("Draw unavailable")}</h1>
          <Link href="/">{tr("Return to Explore")}</Link>
        </div>
      );
    }
    if (["login", "register", "recover"].includes(page))
      return m ? (
        <div className="box narrow">
          <p>
            {tr("Signed in as")} {m.nickname}.
          </p>
          <Link href="/profile">{tr("View profile")}</Link>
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
          <h1>
            {owner ? tr("Administrator active") : tr("Setup unavailable")}
          </h1>
          <p>
            {owner
              ? tr("Your account already manages campaigns and support.")
              : tr(
                  "Operator setup is limited to an unused account during initial configuration.",
                )}
          </p>
          <Link className="btn" href={owner ? "/admin" : "/profile"}>
            {owner ? tr("Open administration") : tr("Return to profile")}
          </Link>
        </section>
      );
    }
    if (page === "profile" || page === "setup")
      return (
        <Profile key={m?.id} act={act} state={state} setup={page === "setup"} />
      );
    if (page === "admin")
      return m?.role !== "admin" ? (
        <div className="box">
          <h1>{tr("Admin access required")}</h1>
          <Link href="/">{tr("Back to draws")}</Link>
        </div>
      ) : admin ? (
        <Admin state={state} act={act} admin={admin} />
      ) : (
        <p>{tr("Loading administration…")}</p>
      );
    return <Catalog page={page} act={act} state={state} />;
  }
  return (
    <>
      <Language.Provider value={lang}>
        <a className="skip" href="#main">
          {tr("Skip to content")}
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
                  {tr(name)}
                </Link>
              ))}
            </nav>
            <div className="actions">
              {!m && (
                <button
                  type="button"
                  className="plain locale"
                  onClick={() => {
                    const next = lang === "hi" ? "en" : "hi";
                    setLocale(next);
                    try {
                      localStorage.setItem("language", next);
                    } catch {}
                  }}
                >
                  {lang === "hi" ? tr("EN") : "हिन्दी"}
                </button>
              )}
              {m ? (
                <>
                  {m.role === "admin" && (
                    <Link href="/admin">{tr("Admin")}</Link>
                  )}
                  <Link
                    href="/claims"
                    className="bell"
                    aria-label={tr("Claims and notifications")}
                  >
                    <Bell size={19} />
                    {state?.desk.notices.some((n) => !n.seen) && <i />}
                  </Link>
                  <Link
                    className="btn"
                    href="/profile"
                    aria-label={tr("Profile")}
                  >
                    <UserRound size={17} />
                    <span>{m.nickname}</span>
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/login">{tr("Sign in")}</Link>
                  <Link className="btn" href="/register">
                    {tr("Register")}
                  </Link>
                </>
              )}
            </div>
          </div>
        </header>
        <main id="main" className="bound">
          {state?.temporary && (
            <div className="temporary">
              {tr(
                "Temporary preview · Free hosting may reset accounts, entries and results after inactivity or restart. Use a test nickname.",
              )}
            </div>
          )}
          {alert && !recovery && (
            <Link className="notice" href={"/draw/" + alert.id}>
              {tr("Your receipt was selected in")} {alert.title}
              {tr(". View result →")}
            </Link>
          )}
          {(notice || error || busy) && (
            <div
              className={"toast " + (error ? "error" : "")}
              role={error ? "alert" : "status"}
            >
              {tr(error) || (busy ? tr("Saving…") : tr(notice))}
              {!busy && (
                <button
                  aria-label={tr("Dismiss")}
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
            <strong>{tr("Heydraw · Free entry")}</strong>
            <button
              className="plain"
              onClick={() => {
                setError("");
                void refresh();
                setNotice("Refreshing draw data.");
              }}
            >
              <RefreshCw size={15} /> {tr("Refresh")}
            </button>
          </div>
          <div className="foot">
            <Link href="/guide">{tr("Video guide")}</Link>
            <Link href="/try">{tr("Try a draw")}</Link>
            <Link href="/claims">{tr("Claims")}</Link>
            {policies.map((p) => (
              <Link prefetch={false} key={p} href={"/" + p}>
                {tr(p)}
              </Link>
            ))}
          </div>
        </footer>
      </Language.Provider>
    </>
  );
}
