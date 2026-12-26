import { useText } from "./Language";
import { useState, useEffect, type CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowRight,
  RotateCcw,
  Ticket,
  Zap,
  CircleDot,
  GalleryVerticalEnd,
  Play,
} from "lucide-react";
import { commit, pick } from "@/lib/proof";
import { rules } from "@/lib/model";
const modes = ["Ticket reel", "Wheel", "Instant"] as const;
type Mode = (typeof modes)[number];
const digits = (i: number) => String(i + 1).padStart(2, "0");
const colors = ["#d1f784", "#ff9d76", "#bfa9fd", "#87d5ef"];
const examples = [
  ["Full draw", 8, "All eight spots have been taken."],
  ["Deadline", 3, "Three people entered before closing time."],
  ["One entry", 1, "One receipt qualified at the deadline."],
  [
    "No entries",
    0,
    "The deadline passed with no entries. No receipt is selected.",
  ],
  [
    "Paused",
    2,
    "Two entries remain valid. New entries are paused. The deadline still applies.",
  ],
  ["Cancelled", 0, "The operator cancelled an empty draw. There is no winner."],
] as const;

export function Reveal({
  count,
  position,
  sample = false,
}: {
  count: number;
  position: number;
  sample?: boolean;
}) {
  const tr = useText();

  const [mode, setMode] = useState<Mode>("Ticket reel");
  const [phase, setPhase] = useState<"ready" | "running" | "done">("ready");
  const [run, setRun] = useState(0);
  const running = phase === "running",
    done = phase === "done";
  const wheel = mode === "Wheel" && count <= 12;
  const roll = mode === "Ticket reel";
  const items = Array.from({ length: Math.min(count, 12) }, (_, i) => i);
  const track = Array.from(
    { length: 19 },
    (_, i) => (position + i - 18 + count * 18) % count,
  );
  const step = 360 / count;
  const reduced = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (phase !== "running") return;
    const finish = () => setPhase("done");
    const pref = window.matchMedia("(prefers-reduced-motion: reduce)");
    pref.addEventListener("change", finish);
    const timer = setTimeout(finish, 2350);
    return () => {
      pref.removeEventListener("change", finish);
      clearTimeout(timer);
    };
  }, [phase]);
  function play() {
    setRun((n) => n + 1);
    setPhase(
      mode === "Instant" || count === 1 || reduced() ? "done" : "running",
    );
  }
  return (
    <section
      className="reveal"
      aria-label={sample ? tr("Sample draw") : tr("Result replay")}
    >
      <div className="row wrap">
        <span className="eyebrow">
          <Ticket size={16} />
          {sample ? tr("Sample tickets") : tr("Verified replay")}
        </span>
        <small>
          {tr("1 in")} {count} {tr("per receipt")}
        </small>
      </div>
      {count > 1 && (
        <div className="modes" aria-label={tr("Reveal style")} role="group">
          {modes.map((m, i) => {
            const Icon = [GalleryVerticalEnd, CircleDot, Zap][i];
            return i === 1 && count > 12 ? null : (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                disabled={running}
                onClick={() => {
                  if (m !== mode) {
                    setMode(m);
                    setPhase("ready");
                  }
                }}
              >
                <Icon size={15} />
                {tr(m)}
              </button>
            );
          })}
        </div>
      )}
      <div
        className={"theatre " + phase}
        key={run + "-" + mode}
        aria-hidden="true"
      >
        {wheel && count > 1 ? (
          <div className="dial">
            <div
              className="disc"
              style={
                {
                  "--stop": 1800 - position * step + "deg",
                  background:
                    "conic-gradient(from " +
                    -step / 2 +
                    "deg," +
                    items
                      .map(
                        (i) =>
                          colors[i % 4] +
                          " " +
                          i * step +
                          "deg " +
                          (i + 1) * step +
                          "deg",
                      )
                      .join(",") +
                    ")",
                } as CSSProperties
              }
            >
              {items.map((i) => (
                <b
                  key={i}
                  style={{
                    transform: "rotate(" + i * step + "deg) translateY(-71px)",
                  }}
                >
                  {digits(i)}
                </b>
              ))}
            </div>
            <i />
            <Ticket size={23} />
          </div>
        ) : (
          <div className="paperSlip">
            <span>{tr("HEYDRAW")}</span>
            <div className="viewport">
              {roll && running ? (
                <div className="strip">
                  {track.map((v, i) => (
                    <b key={i}>#{digits(v)}</b>
                  ))}
                </div>
              ) : (
                <b>{done ? "#" + digits(position) : "— —"}</b>
              )}
            </div>
            <div className="bars" />
          </div>
        )}
        {done && (
          <div className="rays">
            {Array.from({ length: 12 }, (_, i) => (
              <i
                key={i}
                style={
                  {
                    "--a": i * 30 + "deg",
                    background: colors[i % 4],
                  } as CSSProperties
                }
              />
            ))}
          </div>
        )}
      </div>
      <div className="outcome" role="status">
        {done
          ? (sample ? tr("Sample ticket ") : tr("Roster position ")) +
            "#" +
            digits(position) +
            tr(" selected")
          : running
            ? tr("Revealing the recorded result…")
            : count +
              " " +
              (sample ? tr("sample tickets") : tr("verified receipts"))}
      </div>
      <button
        className="lime"
        type="button"
        onClick={running ? () => setPhase("done") : play}
      >
        {done ? <RotateCcw size={16} /> : <Play size={16} />}
        {running
          ? tr("Skip animation")
          : done
            ? tr("Replay result")
            : sample
              ? tr("Reveal sample")
              : tr("Replay verified result")}
      </button>
      <small>
        {sample
          ? tr("Try another style to see the same selection.")
          : tr(
              "Numbers refer to the sorted list of receipts. Replay keeps the original result.",
            )}
      </small>
    </section>
  );
}

function Example({ index }: { index: number }) {
  const tr = useText();

  const [title, count, reason] = examples[index];
  const [position, setPosition] = useState<number>();
  const [failed, setFailed] = useState(false);
  const active = count > 0 && title !== "Paused";
  useEffect(() => {
    if (!active) return;
    let alive = true;
    async function prepare() {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      const seed = Array.from(bytes, (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      const commitment = await commit(
        {
          title,
          id: "sample",
          description: reason,
          theme: "Audio",
          capacity: 8,
          ends: 0,
          rules,
        },
        seed,
      );
      const selected = await pick(
        commitment,
        seed,
        Array.from({ length: count }, (_, i) => digits(i)),
      );
      if (alive) setPosition(selected.position);
    }
    prepare().catch(() => setFailed(true));
    return () => {
      alive = false;
    };
  }, [title, count, reason, active]);
  return (
    <>
      {active ? (
        position === undefined ? (
          <p role="status">
            {failed
              ? tr("Open Heydraw over HTTPS to try this example.")
              : tr("Preparing sample…")}
          </p>
        ) : (
          <Reveal count={count} position={position} sample />
        )
      ) : (
        <section className="reveal still">
          <Ticket size={65} />
          <h2>{tr(title)}</h2>
          <strong>
            {count} {tr("of 8 spots taken")}
          </strong>
          <p>
            {title === "Paused"
              ? tr("Resume to accept new entries.")
              : tr("This draw has no result to replay.")}
          </p>
        </section>
      )}
    </>
  );
}

export default function DrawLab() {
  const tr = useText();

  const [index, setIndex] = useState(0);
  const [, count, reason] = examples[index];
  return (
    <div className="split lab">
      <div>
        <span className="eyebrow">
          <Ticket size={18} />
          {tr("Interactive guide")}
        </span>
        <h1>{tr("Try a draw.")}</h1>
        <p>
          {tr(
            "Explore six scenarios with sample tickets. No account or entry required.",
          )}
        </p>
        <div className="chips" role="group" aria-label={tr("Draw scenario")}>
          {examples.map(([s], i) => (
            <button
              key={s}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              {tr(s)}
            </button>
          ))}
        </div>
        <div className="lesson">
          <div className="row">
            <strong>
              {count} {tr("of 8 spots taken")}
            </strong>
            <small>{tr("Practice only")}</small>
          </div>
          <progress value={count} max={8} aria-label={tr("Sample entries")} />
          <p>{tr(reason)}</p>
        </div>
      </div>
      <div className="learnMore">
        <p className="fine">
          {tr(
            "Each accepted ticket has the same chance. The selection is fixed before the animation starts. On a closed draw, verify the proof to unlock a replay.",
          )}
        </p>
        <Link href="/fairness">{tr("How verification works")}</Link> ·{" "}
        <Link href="/">
          {tr("Explore draws")} <ArrowRight size={14} />
        </Link>
      </div>
      <div className="stage">
        <Example key={index} index={index} />
      </div>
    </div>
  );
}
