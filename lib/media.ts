import sharp from "sharp";
import { createHash } from "node:crypto";
import { z } from "zod";
import { check, Problem } from "./auth";
import type { Query } from "./db";
import type { Product } from "./products";
import { awardOf } from "./awards";
import { emptyProfile } from "./model";

async function photo(input: unknown, size: number) {
  const data = z
    .string()
    .max(size === 192 ? 120000 : 450000)
    .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/)
    .parse(input);
  try {
    const src = Buffer.from(data.split(",")[1], "base64");
    if (src[0] !== 255 || src[1] !== 216) throw Error();
    const output = await sharp(src, { limitInputPixels: 2000000 })
      .resize(size, size, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    return output.toString("base64");
  } catch {
    throw new Problem(400, "Choose a smaller, valid photo.");
  }
}
const amount = z
  .string()
  .trim()
  .regex(/^(?:[1-9]\d{0,8}(?:\.\d{1,2})?)?$/)
  .default("");
const short = (n: number) => z.string().trim().max(n).default("");
export async function listing(
  b: Record<string, unknown>,
  rules: string,
  retained = new Map<string, string>(),
) {
  const data: Omit<Product, "images"> = z
    .object({
      brand: short(64),
      specs: short(800),
      original: amount,
      retail: amount,
      currency: z.enum(["INR", "USD", "GBP", "EUR"]).default("INR"),
      titleHi: short(100),
      descriptionHi: short(1500),
      specsHi: short(800),
    })
    .parse(b);
  const a = awardOf(rules);
  if (a?.mode === "prize") {
    const [currency, value] = a.value.split(" ");
    check(
      !data.retail ||
        (data.currency === currency && Number(data.retail) === Number(value)),
      400,
      "Use the same currency and retail value as the prize.",
    );
    check(
      !data.original || data.currency === currency,
      400,
      "Check the currency.",
    );
    data.retail = value;
    data.currency = currency;
  }
  const files = z.array(z.unknown()).max(6).default([]).parse(b.images);
  const photos = new Map<string, string>();
  for (const file of files) {
    if (typeof file === "string" && retained.has(file)) {
      photos.set(file, retained.get(file)!);
      continue;
    }
    const bytes = await photo(file, 1200);
    photos.set(
      createHash("sha256").update(Buffer.from(bytes, "base64")).digest("hex"),
      bytes,
    );
  }
  const product: Product = { ...data, images: [...photos.keys()] };
  return {
    product: Object.entries(product).some(
      ([key, v]) => key !== "currency" && v.length,
    )
      ? JSON.stringify(product)
      : undefined,
    photos,
  };
}
export async function saveProfile(
  q: Query,
  id: string,
  b: Record<string, unknown>,
) {
  const fields = z
    .object({
      language: z.enum(["hi", "en"]).optional(),
      fullName: short(80).optional(),
      address: short(350).optional(),
      city: short(80).optional(),
      postal: short(16).optional(),
      country: short(60).optional(),
    })
    .parse(b);
  const [old] = await q<{ details: string }>(
    "SELECT details FROM profiles WHERE member=?",
    id,
  );
  const next = { ...(old ? JSON.parse(old.details) : emptyProfile), ...fields };
  if (b.avatar !== undefined)
    next.avatar =
      b.avatar === ""
        ? ""
        : "data:image/webp;base64," + (await photo(b.avatar, 192));
  await q(
    "INSERT INTO profiles(member,details) VALUES(?,?) ON CONFLICT(member) DO UPDATE SET details=excluded.details",
    id,
    JSON.stringify(next),
  );
}
