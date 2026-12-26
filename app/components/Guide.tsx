import { useText } from "./Language";
import { useContext, useState } from "react";
import Link from "next/link";
import { Language } from "./Language";
export default function Guide() {
  const tr = useText();

  const language = useContext(Language);
  const [choice, setChoice] = useState("");
  const track = choice || language;
  return (
    <section className="box prose">
      <span className="eyebrow">{tr("Video guide")}</span>
      <h1>{tr("Your first draw")}</h1>
      <div className="chips">
        {["en", "hi"].map((id) => (
          <button
            key={id}
            aria-pressed={track === id}
            onClick={() => setChoice(id)}
          >
            {id === "hi" ? "हिन्दी" : tr("English")}
          </button>
        ))}
      </div>
      <video
        key={track}
        controls
        playsInline
        preload="metadata"
        src={"/guide-" + track + ".mp4"}
        aria-label={tr("Video guide")}
      />
      <ol className="steps">
        <li>
          {tr("Register with a nickname and keep the recovery code private.")}
        </li>
        <li>
          {tr(
            "Open Profile to set your language, photo and alerts. Use sample data.",
          )}
        </li>
        <li>
          {tr(
            "Explore a draw. Review the rules and deadline, then enter free.",
          )}
        </li>
        <li>
          {tr(
            "Download your receipt. After closing, open My entries and verify the result.",
          )}
        </li>
        <li>
          {tr(
            "Practice ends at the result. For a rehearsal or prize, open Claims and respond before the deadline. Never pay to claim.",
          )}
        </li>
      </ol>
      <Link className="btn" href="/try">
        {tr("Try a draw")}
      </Link>{" "}
      <Link href="/claims">{tr("Claims")}</Link>
    </section>
  );
}
