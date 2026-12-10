/**
 * SPEC-10 (IMOV-605): lógica pura del calendario de Mis Cuotas.
 * Cada cuota de cada compra ocupa su día (B-1); nada aquí depende de React ni de la hora del navegador.
 */
import { formatBolivars } from "../home/presentation";
import { shortMonths } from "./presentation";
import type { CalendarInstallment, FinancingSchedule } from "./types";

export type CalendarStatus = "late" | "overdue" | "next" | "partial" | "pending" | "review" | "paid";

export type CalendarEntry = Readonly<{
  installmentId: string;
  consumptionId: string;
  label: string;
  number: number;
  totalInstallments: number;
  dueDate: string;
  amountBs: string;
  status: CalendarStatus;
  paidOn: string | null;
  /** Pago de la compra; null si está pagada o en revisión. */
  paymentHref: string | null;
  /** Para ordenar dentro del día: la compra más vieja primero. */
  order: number;
}>;

export type CalendarDay = Readonly<{
  date: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  status: CalendarStatus | null;
  /** Todos los estados del día (para la leyenda). */
  statuses: readonly CalendarStatus[];
  count: number;
  /** 0 con una cuota o ninguna; 2 o 3 con varias. */
  dots: 0 | 2 | 3;
  more: boolean;
}>;

export type MonthKey = Readonly<{ year: number; month: number }>;

export type DayAction = Readonly<{ label: "Pagar cuota" | "Adelantar cuota"; href: string }>;

export type DaySummary = Readonly<{
  date: string;
  title: string;
  entries: readonly CalendarEntryView[];
  /** Solo con varias cuotas y algo por pagar. */
  totalLabel: string | null;
  primaryAction: DayAction | null;
  instructionsHref: string | null;
}>;

export type CalendarEntryView = CalendarEntry & Readonly<{
  title: string;
  numberLabel: string;
  amountLabel: string;
  statusLabel: string;
  dueLabel: string;
  month: string;
  dayLabel: string;
}>;

export const monthNames = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
] as const;


export const statusLabels: Readonly<Record<CalendarStatus, string>> = {
  late: "En mora",
  overdue: "Vencida",
  next: "Próxima",
  partial: "Abonada",
  pending: "Pendiente",
  review: "En revisión",
  paid: "Pagada",
};

/** Del más urgente al menos urgente (D-1). */
const urgency: readonly CalendarStatus[] = ["late", "overdue", "next", "partial", "pending", "review", "paid"];

const payable = new Set<CalendarStatus>(["late", "overdue", "next", "partial", "pending"]);

export function isPayable(status: CalendarStatus): boolean {
  return payable.has(status);
}

function parts(date: string): [number, number, number] {
  const [year, month, day] = date.split("-").map(Number);
  return [year, month, day];
}

function toDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dayNumber(date: string): number {
  const [year, month, day] = parts(date);
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function monthOf(date: string): MonthKey {
  const [year, month] = parts(date);
  return { year, month };
}

export function addMonths({ year, month }: MonthKey, delta: number): MonthKey {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function monthTitle({ year, month }: MonthKey): string {
  return `${monthNames[month - 1]} ${year}`;
}

function statusOf(
  installment: CalendarInstallment,
  schedule: FinancingSchedule,
  nextDueDate: string | null,
  today: string,
): CalendarStatus {
  switch (installment.status) {
    case "PAGADA":
      return "paid";
    case "EN_REVISION":
      return "review";
    case "EN_MORA":
      return "late";
    case "ABONADA":
      if (installment.dueDate < today) return schedule.status === "VENCIDO_CON_MORA" ? "late" : "overdue";
      return "partial";
    case "VENCIDA":
      return schedule.status === "VENCIDO_CON_MORA" ? "late" : "overdue";
    default:
      // Una PENDIENTE ya pasada (Core aún no la marcó) se muestra vencida.
      if (installment.dueDate < today) return schedule.status === "VENCIDO_CON_MORA" ? "late" : "overdue";
      return installment.dueDate === nextDueDate ? "next" : "pending";
  }
}

/** D-5: el vencimiento sin pagar y no vencido (hoy o después) más cercano, de cualquier compra. */
function getNextDueDate(schedules: readonly FinancingSchedule[], today: string): string | null {
  let next: string | null = null;
  for (const schedule of schedules) {
    for (const installment of schedule.installments) {
      if (
        (installment.status === "PENDIENTE" || installment.status === "ABONADA")
        && installment.dueDate >= today
        && (next === null || installment.dueDate < next)
      ) {
        next = installment.dueDate;
      }
    }
  }
  return next;
}

/** Todas las cuotas de todas las compras, cada una en su día (B-1). */
export function createCalendarEntries(
  schedules: readonly FinancingSchedule[],
  today: string,
  options?: Readonly<{ allowPartialMora?: boolean }>,
): CalendarEntry[] {
  const nextDueDate = getNextDueDate(schedules, today);
  return schedules.flatMap((schedule, order) => {
    // Con un pago en revisión no se puede reportar otro de esa compra; en mora solo se paga todo salvo en TCP (`allowPartialMora`).
    const inReview = schedule.installments.some((item) => item.status === "EN_REVISION");
    const onlyAll = !options?.allowPartialMora
      && (
        schedule.status === "VENCIDO_CON_MORA"
        || schedule.installments.some((item) => item.status === "EN_MORA")
      );
    return schedule.installments.map((installment) => {
      const status = statusOf(installment, schedule, nextDueDate, today);
      return {
        installmentId: installment.installmentId,
        consumptionId: schedule.consumptionId,
        label: schedule.label,
        number: installment.number,
        totalInstallments: Math.max(schedule.totalInstallments, installment.number),
        dueDate: installment.dueDate,
        amountBs: installment.amount.bs,
        status,
        paidOn: installment.paidOn,
        paymentHref: isPayable(status) && !inReview
          ? `/installments/${schedule.consumptionId}/payment?option=${onlyAll ? "TODAS" : "PROXIMA"}&from=list`
          : null,
        order,
      };
    });
  });
}

export function groupByDate(entries: readonly CalendarEntry[]): ReadonlyMap<string, CalendarEntry[]> {
  const byDate = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    const list = byDate.get(entry.dueDate) ?? [];
    list.push(entry);
    byDate.set(entry.dueDate, list);
  }
  for (const list of byDate.values()) {
    list.sort((left, right) => (
      urgency.indexOf(left.status) - urgency.indexOf(right.status)
      || left.order - right.order
      || left.number - right.number
    ));
  }
  return byDate;
}

function dayStatus(entries: readonly CalendarEntry[]): CalendarStatus | null {
  return entries.length === 0 ? null : entries[0].status;
}

/** D-6: el día de la próxima; sin próxima, la vencida más vieja; sin nada por pagar, hoy. */
export function getInitialDate(entries: readonly CalendarEntry[], today: string): string {
  const next = entries.find((entry) => entry.status === "next");
  if (next) return next.dueDate;
  const unpaid = entries
    .filter((entry) => isPayable(entry.status))
    .map((entry) => entry.dueDate)
    .sort();
  return unpaid[0] ?? today;
}

/** Semanas de domingo a sábado que cubren el mes; los días vecinos van con `inMonth: false`. */
export function buildMonth(
  key: MonthKey,
  byDate: ReadonlyMap<string, readonly CalendarEntry[]>,
  today: string,
): CalendarDay[][] {
  const first = toDate(key.year, key.month, 1);
  const firstWeekday = new Date(Date.UTC(key.year, key.month - 1, 1)).getUTCDay();
  const total = daysInMonth(key.year, key.month);
  const cells = Math.ceil((firstWeekday + total) / 7) * 7;
  const start = dayNumber(first) - firstWeekday;

  const weeks: CalendarDay[][] = [];
  for (let index = 0; index < cells; index += 1) {
    const value = new Date((start + index) * 86_400_000);
    const date = toDate(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
    const inMonth = value.getUTCMonth() + 1 === key.month && value.getUTCFullYear() === key.year;
    const entries = inMonth ? byDate.get(date) ?? [] : [];
    const count = entries.length;
    const day: CalendarDay = {
      date,
      day: value.getUTCDate(),
      inMonth,
      isToday: date === today,
      status: dayStatus(entries),
      statuses: [...new Set(entries.map((entry) => entry.status))],
      count,
      dots: count <= 1 ? 0 : count === 2 ? 2 : 3,
      more: count > 3,
    };
    if (index % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push(day);
  }
  return weeks;
}

function longDate(date: string): string {
  const [, month, day] = parts(date);
  return `${day} de ${monthNames[month - 1].toLowerCase()}`;
}

function dueLabel(entry: CalendarEntry, today: string): string {
  if (entry.status === "paid") {
    if (!entry.paidOn) return "Pagada";
    const [, month, day] = parts(entry.paidOn);
    return `Pagada el ${day} ${shortMonths[month - 1].toLowerCase()}`;
  }
  const diff = dayNumber(entry.dueDate) - dayNumber(today);
  if (diff === 0) return "Vence hoy";
  if (diff > 0) return `Vence en ${diff} ${diff === 1 ? "día" : "días"}`;
  return `Venció hace ${-diff} ${diff === -1 ? "día" : "días"}`;
}

function sumBs(amounts: readonly string[]): string {
  const cents = amounts.reduce((total, amount) => {
    const [whole, fraction = ""] = amount.split(".");
    return total + BigInt(`${whole}${fraction.padEnd(2, "0").slice(0, 2)}`);
  }, BigInt(0));
  const digits = cents.toString().padStart(3, "0");
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/** CA3: lo que se muestra del día seleccionado. `detailBase` es la ruta del detalle de la compra (P-1). */
export function createDaySummary(
  date: string,
  byDate: ReadonlyMap<string, readonly CalendarEntry[]>,
  today: string,
  detailBase: "/installments" | "/marketplace/cuotas" = "/installments",
): DaySummary {
  const entries = byDate.get(date) ?? [];
  const [, month, day] = parts(date);
  const views: CalendarEntryView[] = entries.map((entry) => ({
    ...entry,
    title: entry.label,
    numberLabel: `Cuota ${entry.number} de ${entry.totalInstallments}`,
    amountLabel: formatBolivars(entry.amountBs),
    statusLabel: statusLabels[entry.status],
    dueLabel: dueLabel(entry, today),
    month: shortMonths[month - 1],
    dayLabel: String(day).padStart(2, "0"),
  }));

  const title = entries.length === 0
    ? `Cuotas del ${longDate(date)}`
    : entries.length === 1
      ? `Cuota del ${longDate(date)}`
      : `${entries.length} cuotas el ${longDate(date)}`;

  // Regla de la tarea: el total suma solo lo que falta por pagar (las en revisión ya se reportaron).
  const toPay = entries.filter((entry) => isPayable(entry.status));
  const totalLabel = entries.length > 1 && toPay.length > 0
    ? `Total ${formatBolivars(sumBs(toPay.map((entry) => entry.amountBs)))}`
    : null;

  // La primera que se puede pagar (una compra con un pago en revisión no se puede pagar).
  const first = toPay.find((entry) => entry.paymentHref) ?? null;
  const urgent = toPay.some((entry) => entry.paymentHref && entry.status !== "pending");
  const primaryAction: DayAction | null = first?.paymentHref
    ? { label: urgent ? "Pagar cuota" : "Adelantar cuota", href: first.paymentHref }
    : null;

  return {
    date,
    title,
    entries: views,
    totalLabel,
    primaryAction,
    instructionsHref: first ? `${detailBase}/${first.consumptionId}` : null,
  };
}

/** Años que ofrece el selector: de la primera a la última cuota, siempre con el año de hoy. */
export function selectableYears(entries: readonly CalendarEntry[], today: string): number[] {
  const years = [monthOf(today).year, ...entries.map((entry) => monthOf(entry.dueDate).year)];
  const min = Math.min(...years);
  const max = Math.max(...years);
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

/** Nombre accesible del día: "24 de noviembre, 2 cuotas, pendiente" (", hoy" si es hoy). */
export function dayAccessibleName(day: CalendarDay): string {
  const base = day.isToday ? `${longDate(day.date)}, hoy` : longDate(day.date);
  if (day.count === 0 || !day.status) return base;
  const count = day.count === 1 ? "1 cuota" : `${day.count} cuotas`;
  return `${base}, ${count}, ${statusLabels[day.status].toLowerCase()}`;
}
