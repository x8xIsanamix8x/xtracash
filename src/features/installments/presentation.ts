import type { ConsumptionCardTone } from "../home/components/ConsumptionCard";
import { formatBolivars } from "../home/presentation";
import { formatShortDate } from "../home/newBusinessViewModel";
import type {
  ConsumptionDetail,
  ConsumptionStatus,
  InstallmentStatus,
  ScheduleInstallment,
} from "./types";

type StatusPresentation = Readonly<{ label: string; tone: ConsumptionCardTone }>;

/** Como el Figma: "Cuota 01". */
/** El día del mes en que vencen todas las cuotas, o null si no es un plan mensual a día fijo. */
function monthlyDueDay(installments: readonly { dueDate: string }[]): number | null {
  if (installments.length < 2) return null;
  const days = new Set(installments.map((item) => item.dueDate.slice(8, 10)));
  const months = new Set(installments.map((item) => item.dueDate.slice(0, 7)));
  return days.size === 1 && months.size === installments.length ? Number([...days][0]) : null;
}

export function formatInstallmentNumber(number: number): string {
  return `Cuota ${String(number).padStart(2, "0")}`;
}

// --- Detalle del consumo (SPEC-03) ---

const consumptionStatusPresentation = {
  AL_DIA: { label: "Al día", tone: "positive" },
  VENCIDO_SIN_MORA: { label: "Cuota vencida", tone: "attention" },
  VENCIDO_CON_MORA: { label: "En mora", tone: "attention" },
  PAGADO: { label: "Pagado", tone: "positive" },
} as const satisfies Record<ConsumptionStatus, StatusPresentation>;

export type ScheduleStatusKind =
  | "paid"
  | "next"
  | "partial"
  | "pending"
  | "overdue"
  | "late"
  | "review";

const scheduleStatusLabels: Readonly<Record<ScheduleStatusKind, string>> = {
  paid: "Pagada",
  next: "Próxima",
  partial: "Abonada",
  pending: "Pendiente",
  overdue: "Vencida",
  late: "En mora",
  review: "En revisión",
};

export const shortMonths = [
  "ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC",
] as const;

const longMonths = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
] as const;

export function formatLongDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return `${day} de ${longMonths[month - 1]} de ${year}`;
}

function getScheduleStatusKind(installment: ScheduleInstallment): ScheduleStatusKind {
  const kinds: Readonly<Record<InstallmentStatus, ScheduleStatusKind>> = {
    PAGADA: "paid",
    ABONADA: "partial",
    PENDIENTE: "pending",
    VENCIDA: "overdue",
    EN_MORA: "late",
    EN_REVISION: "review",
  };
  const kind = kinds[installment.status];
  return kind === "pending" && installment.isNext ? "next" : kind;
}

export type ScheduleItem = Readonly<{
  id: string;
  numberLabel: string;
  day: string;
  month: string;
  /** "Vence el 7 de octubre de 2026" (lectores de pantalla). */
  dueDateLabel: string;
  /** Texto completo para lectores de pantalla. */
  accessibleLabel: string;
  amount: string;
  status: Readonly<{ kind: ScheduleStatusKind; label: string }>;
  isNext: boolean;
  paidOnLabel: string | null;
  /** Se puede tocar para pagar (pendiente, abonada, vencida o en mora). */
  isPayable: boolean;
}>;

export type ConsumptionDetailViewModel = Readonly<{
  header: Readonly<{
    label: string;
    icon: ConsumptionDetail["consumption"]["icon"];
    statusLabel: string;
    tone: ConsumptionCardTone;
    /** "3 cuotas · cada 15 días" */
    installmentsSummary: string;
    pendingCapital: string;
  }>;
  schedule: readonly ScheduleItem[];
  isPaid: boolean;
  hasPaymentInReview: boolean;
  /** Plazo total vencido: solo se puede pagar todo. */
  isOverdue: boolean;
}>;

function toScheduleItem(installment: ScheduleInstallment): ScheduleItem {
  const [, month, day] = installment.dueDate.split("-").map(Number);
  const kind = getScheduleStatusKind(installment);
  const numberLabel = formatInstallmentNumber(installment.number);
  const amount = formatBolivars(installment.amount.bs);
  const statusLabel = scheduleStatusLabels[kind];
  const paidOnLabel = installment.paidOn ? `Pagada el ${formatShortDate(installment.paidOn)}` : null;

  return {
    id: installment.installmentId,
    numberLabel,
    day: String(day).padStart(2, "0"),
    month: shortMonths[month - 1],
    dueDateLabel: `Vence el ${formatLongDate(installment.dueDate)}`,
    accessibleLabel: [
      numberLabel,
      `vence el ${formatLongDate(installment.dueDate)}`,
      amount,
      statusLabel,
      paidOnLabel,
    ].filter(Boolean).join(", "),
    amount,
    status: { kind, label: statusLabel },
    isNext: installment.isNext,
    paidOnLabel,
    isPayable:
      kind === "next"
      || kind === "partial"
      || kind === "pending"
      || kind === "overdue"
      || kind === "late",
  };
}

export function createConsumptionDetailViewModel(
  detail: ConsumptionDetail,
): ConsumptionDetailViewModel {
  const { consumption, installments, debt } = detail;
  const total = consumption.totalInstallments;
  const unpaid = installments.filter((item) => item.status !== "PAGADA");
  const status = consumptionStatusPresentation[consumption.status];
  const isPaid = consumption.status === "PAGADO" || unpaid.length === 0;
  const totalLabel = `${total} ${total === 1 ? "cuota" : "cuotas"}`;

  return {
    header: {
      label: consumption.label,
      icon: consumption.icon,
      statusLabel: isPaid ? consumptionStatusPresentation.PAGADO.label : status.label,
      tone: isPaid ? "positive" : status.tone,
      installmentsSummary: monthlyDueDay(installments) !== null
        // TCP (IMOV-619): las cuotas vencen el mismo día de cada mes; "cada 28 días" sería falso.
        ? `${totalLabel} · el día ${monthlyDueDay(installments)} de cada mes`
        : consumption.everyDays
          ? `${totalLabel} · cada ${consumption.everyDays} días`
          : totalLabel,
      pendingCapital: formatBolivars(debt.allPending?.breakdown.capital.bs ?? "0.00"),
    },
    schedule: [...installments]
      .sort((left, right) => left.number - right.number)
      .map(toScheduleItem),
    isPaid,
    hasPaymentInReview: installments.some((item) => item.status === "EN_REVISION"),
    isOverdue: consumption.status === "VENCIDO_CON_MORA",
  };
}
