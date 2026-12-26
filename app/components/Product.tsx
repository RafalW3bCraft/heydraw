import { useEffect, useState, useRef, useContext } from "react";
import { ChevronLeft, ChevronRight, ZoomIn, X } from "lucide-react";
import Image from "next/image";
import { productOf } from "@/lib/products";
import type { Campaign } from "@/lib/proof";
import { Language, useText } from "./Language";

export function useProduct(d: Campaign) {
  const hi = useContext(Language) === "hi",
    p = productOf(d);
  const title = (hi && p?.titleHi) || d.title;
  const description = (hi && p?.descriptionHi) || d.description;
  const specs = (hi && p?.specsHi) || p?.specs;
  const photos =
    p?.images.map((s) =>
      s.startsWith("/catalog/") ? s : "/api/photo/" + d.id + "/" + s,
    ) ?? [];
  const money = (v?: string) =>
    v &&
    new Intl.NumberFormat(hi ? "hi-IN" : "en-IN", {
      style: "currency",
      currency: p?.currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(Number(v));
  return {
    title,
    description,
    specs,
    photos,
    brand: p?.brand,
    retail: money(p?.retail),
    original: money(p?.original),
  };
}

export function PhotoPager({
  index,
  count,
  select,
}: {
  index: number;
  count: number;
  select: (index: number) => void;
}) {
  const t = useText();
  if (count < 2) return null;
  return (
    <div className="pager">
      <button
        type="button"
        onClick={() => select((index + count - 1) % count)}
        aria-label={t("Previous photo")}
      >
        <ChevronLeft size={19} />
      </button>
      <span aria-live="polite">
        {index + 1} / {count}
      </span>
      <button
        type="button"
        onClick={() => select((index + 1) % count)}
        aria-label={t("Next photo")}
      >
        <ChevronRight size={19} />
      </button>
    </div>
  );
}
export function Gallery({
  photos,
  title,
}: {
  photos: string[];
  title: string;
}) {
  const [selected, select] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const t = useText();
  const alt = title + " · " + (selected + 1) + " / " + photos.length;
  const move = (diff: number) =>
    select((i) => (i + diff + photos.length) % photos.length);
  const pager = (
    <PhotoPager count={photos.length} index={selected} select={select} />
  );
  return (
    <div
      className="gallery"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          move(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
      onTouchStart={(e) => {
        const p = e.touches[0];
        gesture.current =
          e.touches.length === 1 ? { x: p.clientX, y: p.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const start = gesture.current;
        gesture.current = null;
        if (!start) return;
        const dx = e.changedTouches[0].clientX - start.x,
          dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5)
          move(dx < 0 ? 1 : -1);
      }}
    >
      <div className="photoStage">
        <button
          className="cover"
          onClick={() => dialog.current?.showModal()}
          aria-label={t("Zoom photo")}
        >
          <Image
            unoptimized
            src={photos[selected]}
            width={620}
            height={620}
            alt={alt}
          />
          <ZoomIn size={42} />
        </button>
        {pager}
      </div>
      <div className="thumbs">
        {photos.map((src, i) => (
          <button
            key={src}
            onClick={() => select(i)}
            aria-pressed={i === selected}
            aria-label={t("Photo") + " " + (i + 1)}
          >
            <Image unoptimized src={src} width={64} height={64} alt="" />
          </button>
        ))}
      </div>
      <dialog ref={dialog} aria-label={title}>
        <button
          className="dismissPhoto"
          aria-label={t("Close")}
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <Image
          unoptimized
          src={photos[selected]}
          width={1200}
          height={1200}
          alt={alt}
        />
        {pager}
      </dialog>
    </div>
  );
}
export function Countdown({ ends }: { ends: number }) {
  const tr = useText();

  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  const left = ends - now;
  return (
    <strong className="clock">
      {left > 0 ? (
        <>
          {Math.floor(left / 86400)} {tr("days ·")}{" "}
          {[3600, 60, 1]
            .map((unit, i) =>
              String(Math.floor(left / unit) % (i ? 60 : 24)).padStart(2, "0"),
            )
            .join(":")}{" "}
          {tr("remaining")}
        </>
      ) : (
        tr("Closing…")
      )}
    </strong>
  );
}
export function Upload({
  single = false,
  values,
  update,
  preparing,
}: {
  single?: boolean;
  values: string[];
  update: (items: string[]) => void;
  preparing: (busy: boolean) => void;
}) {
  const tr = useText();

  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const max = single ? 1 : 6;
  return (
    <div>
      <label>
        {single ? tr("Profile photo") : tr("Product photos")}
        <input
          type="file"
          multiple={!single}
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={async (e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (!files.length) return;
            const items = single ? [] : [...values];
            setBusy(true);
            preparing(true);
            setError("");
            try {
              if (files.length + items.length > max) throw Error();
              for (const file of files) {
                if (
                  file.size > 10000000 ||
                  !["image/jpeg", "image/png", "image/webp"].includes(file.type)
                )
                  throw Error();
                const image = await createImageBitmap(file);
                const canvas = document.createElement("canvas");
                const scale = Math.min(
                  1,
                  (single ? 192 : 1100) / Math.max(image.width, image.height),
                );
                canvas.width = Math.max(1, Math.round(image.width * scale));
                canvas.height = Math.max(1, Math.round(image.height * scale));
                const ctx = canvas.getContext("2d")!;
                ctx.fillStyle = "white";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
                image.close();
                let quality = 0.85,
                  photo = canvas.toDataURL("image/jpeg", quality);
                while (photo.length > 445000 && quality > 0.32) {
                  quality -= 0.1;
                  photo = canvas.toDataURL("image/jpeg", quality);
                }
                if (photo.length > 445000) throw Error();
                items.push(photo);
              }
              update([...new Set(items)]);
            } catch {
              setError(
                "Check the photo count, file type and size. Try a smaller image.",
              );
            } finally {
              setBusy(false);
              preparing(false);
            }
          }}
        />
      </label>
      <small>
        {tr("JPG, PNG, WebP · 10 MB")}{" "}
        {single ? "" : tr("· Up to six. First photo is the cover.")}
      </small>
      {busy && <span role="status">{tr("Preparing photos…")}</span>}
      {error && <p role="alert">{tr(error)}</p>}
      <div className={"thumbs" + (single ? "" : " photoChoices")}>
        {values.map((src, i) => (
          <div key={src}>
            <button
              className="removePhoto"
              type="button"
              disabled={busy}
              onClick={() => update(values.filter((_, j) => i !== j))}
              aria-label={tr("Remove photo") + " " + (i + 1)}
            >
              <Image unoptimized src={src} alt="" width={76} height={76} />
              <X size={20} />
            </button>
            {!single &&
              (i === 0 ? (
                <strong>{tr("Cover")}</strong>
              ) : (
                <button
                  className="plain"
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    update([src, ...values.filter((_, j) => i !== j)])
                  }
                  aria-label={tr("Set cover") + " " + (i + 1)}
                >
                  {tr("Set cover")}
                </button>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}
export function ProductFields({
  prize,
  values,
  update,
  preparing,
}: {
  prize: boolean;
  values: string[];
  update: (items: string[]) => void;
  preparing: (busy: boolean) => void;
}) {
  const tr = useText();

  return (
    <>
      <Upload preparing={preparing} values={values} update={update} />
      <label>
        {tr("Brand")}
        <input name="brand" maxLength={64} />
      </label>
      <label>
        {tr("Specifications")}
        <textarea
          name="specs"
          maxLength={800}
          placeholder={tr("One feature per line")}
        />
      </label>
      <label>
        {tr("Currency")}
        <select name="currency">
          {["INR", "USD", "GBP", "EUR"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        {tr("Original price")}
        <input
          name="original"
          type="number"
          min="1"
          max="999999999"
          step=".01"
        />
      </label>
      <label>
        {tr(prize ? "Official retail value" : "Estimated retail value")}
        <input
          required={prize}
          name="retail"
          type="number"
          min="1"
          max="999999999"
          step=".01"
        />
      </label>
      <small>
        {tr("Use verified prices for real items. Entry is always free.")}
      </small>
      <details>
        <summary>{tr("Hindi listing")}</summary>
        <label>
          शीर्षक
          <input name="titleHi" maxLength={100} />
        </label>
        <label>
          विवरण
          <textarea name="descriptionHi" maxLength={1500} />
        </label>
        <label>
          विशेषताएँ
          <textarea name="specsHi" maxLength={800} />
        </label>
      </details>
    </>
  );
}
