import type { CreditMovement } from "./types";
export type CategoryResolver = (icon: string | undefined) => { key: string; name: string } | null;

export function movementCategory(movement: CreditMovement, resolve: CategoryResolver): { key: string; name: string } {
  if (movement.type === "REPORTE_PAGO") return { key: "__reported_payments__", name: "Pagos reportados" };
  return resolve(movement.icon) ?? { key: "__uncategorized__", name: "Sin categoría" };
}

export type MovementCategoryGroup = Readonly<{
  key: string;
  name: string;
  count: number;
  visibleTotalBs: string;
  movements: readonly CreditMovement[];
}>;

function cents(value: string): bigint {
  const [whole, fraction = "00"] = value.split(".");
  return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0").slice(0, 2));
}

function decimal(value: bigint): string {
  return `${value / BigInt(100)}.${(value % BigInt(100)).toString().padStart(2, "0")}`;
}

/** Groups only the movements supplied. A paginated page is not a full-history total. */
export function groupLoadedMovementsByCategory(
  movements: readonly CreditMovement[],
  resolve: CategoryResolver,
): readonly MovementCategoryGroup[] {
  const groups = new Map<string, CreditMovement[]>();
  for (const movement of movements) {
    const key = movementCategory(movement, resolve).key;
    const bucket = groups.get(key) ?? [];
    bucket.push(movement);
    groups.set(key, bucket);
  }

  return [...groups].map(([key, entries]) => {
    const first = entries[0];
    const isReport = key === "__reported_payments__";
    const name = movementCategory(first, resolve).name;
    const sorted = [...entries].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
    const total = sorted.reduce((sum, item) => item.status === "RECHAZADO" ? sum : sum + cents(item.amountBs), BigInt(0));
    return { key, name, count: sorted.length, visibleTotalBs: decimal(total), movements: sorted };
  }).sort((a, b) => {
    const rank = (key: string) => key === "__reported_payments__" ? 2 : key === "__uncategorized__" ? 1 : 0;
    return rank(a.key) - rank(b.key) || a.name.localeCompare(b.name, "es-VE");
  });
}
