// The same public specification runs in Node and the participant's browser.
const hex = (a: ArrayBuffer) =>
  Array.from(new Uint8Array(a), (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
export async function hash(text: string) {
  return hex(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
}
export type Terms = {
  product?: string;
  id: string;
  title: string;
  description: string;
  capacity: number;
  ends: number;
  theme: string;
  rules: string;
};
export const commit = (d: Terms, seed: string) =>
  hash(
    JSON.stringify([
      "heydraw-1",
      d.id,
      d.title,
      d.description,
      d.capacity,
      d.ends,
      d.theme,
      d.rules,
      ...(d.product ? [d.product] : []),
      seed,
    ]),
  );
export async function pick(
  commitment: string,
  secret: string,
  receipts: string[],
) {
  const n = receipts.length;
  if (!n || new Set(receipts).size !== n) throw Error("Invalid roster");
  const roster = await hash(JSON.stringify([...receipts].sort()));
  const limit = Math.floor(2 ** 32 / n) * n;
  for (let counter = 0; ; counter++) {
    const h = await hash(
      JSON.stringify(["heydraw-1", commitment, secret, roster, counter]),
    );
    const x = parseInt(h.slice(0, 8), 16);
    if (x < limit) return { roster, position: x % n };
  }
}
export type Campaign = Terms & {
  example?: number;
  restricted?: number;
  state: string;
  commitment: string;
  count: number;
  mine: string | null;
  winner: string | null;
  favorite: number;
  closed: number | null;
  reason: string | null;
  acknowledged: number | null;
};
export type Proof = {
  secret: string;
  receipts: string[];
  position: number;
  roster: string;
};
export async function verify(d: Campaign, p: Proof) {
  if (
    p.receipts.length !== d.count ||
    d.count > d.capacity ||
    (await commit(d, p.secret)) !== d.commitment
  )
    return false;
  const { roster, position } = await pick(d.commitment, p.secret, p.receipts);
  return (
    position === p.position &&
    roster === p.roster &&
    [...p.receipts].sort()[position] === d.winner &&
    (!d.mine || p.receipts.includes(d.mine))
  );
}
