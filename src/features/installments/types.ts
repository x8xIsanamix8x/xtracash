import type { PaymentIconId } from "../payment-purpose/types";

/** Montos canónicos con dos decimales, p. ej. `"34372.09"`. */
export type Money = Readonly<{
  bs: string;
  usd: string;
}>;

export type InstallmentStatus =
  | "PENDIENTE"
  | "VENCIDA"
  | "EN_MORA"
  | "EN_REVISION"
  | "PAGADA";

export type ConsumptionStatus =
  | "AL_DIA"
  | "VENCIDO_SIN_MORA"
  | "VENCIDO_CON_MORA"
  | "PAGADO";

export type PaymentOptionKind = "PROXIMA" | "CUOTAS" | "TODAS";

/** Una cuota sin pagar, como la devuelve `/cuotas`. */
export type PendingInstallment = Readonly<{
  installmentId: string;
  number: number;
  dueDate: string;
  amount: Money;
  status: Exclude<InstallmentStatus, "PAGADA">;
  isNext: boolean;
}>;

/** Card de Mis cuotas: un consumo con al menos una cuota sin pagar. */
export type InstallmentsConsumption = Readonly<{
  consumptionId: string;
  label: string;
  icon: PaymentIconId;
  /** Nulos solo si el consumo no vino en `/financiamientos`. */
  consumedOn: string | null;
  amount: Money | null;
  totalInstallments: number | null;
  paidInstallments: number | null;
  status: ConsumptionStatus | null;
  pendingInstallments: readonly PendingInstallment[];
}>;

export type InstallmentsOverview = Readonly<{
  /** Del consumo más viejo al más nuevo. Vacía si está al día. */
  consumptions: readonly InstallmentsConsumption[];
}>;

export type PaymentBreakdown = Readonly<{
  capital: Money;
  interest: Money;
  lateFee: Money;
  reconnection: Money;
}>;

export type PaymentOption = Readonly<{
  installmentCount: number;
  installments: readonly number[];
  lastDueDate: string;
  breakdown: PaymentBreakdown;
  total: Money;
  interestFree: boolean;
  /** Solo en cuotas del marketplace con wallet de cobro: lo mínimo a pagar con wallet (deuda + IGTF). */
  wallet?: WalletAmounts;
}>;

/** 1dfppz4ky1p: lo mínimo a pagar con wallet por una opción, en decimales con dos cifras (1 USDT = 1 USD). */
export type WalletAmounts = Readonly<{
  amountUsd: string;
  igtfUsd: string;
  totalUsdt: string;
}>;

/** A qué wallet de la empresa se pagan las cuotas del marketplace (`pagarConWallet` de Core). */
export type WalletAccount = Readonly<{
  address: string;
  network: string;
  provider: string;
  igtfPercent: string;
  registeredEmail: string;
}>;

export type ScheduleInstallment = Readonly<{
  installmentId: string;
  number: number;
  dueDate: string;
  amount: Money;
  status: InstallmentStatus;
  isNext: boolean;
  paidOn: string | null;
}>;

export type ConsumptionDetail = Readonly<{
  consumption: Readonly<{
    consumptionId: string;
    label: string;
    icon: PaymentIconId;
    status: ConsumptionStatus;
    consumedOn: string;
    amount: Money;
    totalInstallments: number;
    everyDays: number | null;
    interestFreeDays: number | null;
  }>;
  installments: readonly ScheduleInstallment[];
  debt: Readonly<{
    nextInstallment: PaymentOption | null;
    allPending: PaymentOption | null;
  }>;
}>;

export type SourceBank = Readonly<{
  code: string;
  name: string;
}>;

export type PaymentDestination = Readonly<{
  bank: string;
  bankCode: string;
  taxId: string;
  phone: string;
  beneficiaryName: string | null;
  account: string | null;
  accountType: string | null;
}>;

export type PaymentQuote = Readonly<{
  paymentDate: string;
  rate: Readonly<{
    bolivaresPerUsd: string;
    effectiveDate: string;
  }>;
  /** `false` cuando Core responde `code: SIN_DEUDA`. */
  hasDebt: boolean;
  nextInstallment: PaymentOption | null;
  allPending: PaymentOption | null;
  /** Una por cantidad de cuotas: la primera cubre 1, la última todas. */
  options: readonly PaymentOption[];
}>;

export type PaymentData = Readonly<{
  destination: PaymentDestination;
  quote: PaymentQuote;
  sourceBanks: readonly SourceBank[];
  /** Solo si Core manda `pagarConWallet` (cuotas del marketplace con wallet de cobro). */
  wallet?: WalletAccount;
}>;

export type PaymentReceipt = Readonly<{
  fileName: string;
  contentBase64: string;
}>;

export type CreateInstallmentReportRequest = Readonly<{
  option: PaymentOptionKind;
  /** Solo con `CUOTAS`. */
  installmentCount?: number;
  amountBs: string;
  senderBank: string;
  /** Documento de quien pagó ("V-12345678"). Sin él, Core usa el del cliente. */
  payerDocument?: string;
  senderPhone: string;
  paymentDate: string;
  bankReference: string;
  receipt?: PaymentReceipt;
}>;

/** El cuerpo de `POST /reportes-pago/wallet` de Core, sin el consumo. */
export type CreateWalletInstallmentReportRequest = Readonly<{
  option: PaymentOptionKind;
  /** Solo con `CUOTAS`. */
  installmentCount?: number;
  pago: Readonly<{
    walletOrigen: string;
    correo: string;
    hashTransaccion: string;
    fechaPago: string;
    montoUsdt: number;
    captura?: Readonly<{ nombreArchivo: string; contenidoBase64: string }>;
  }>;
}>;

export type InstallmentReportResult = Readonly<{
  reportId: string;
  /** Lo que cuestan las cuotas a la fecha de pago. */
  amount: Money;
  reportedAmountBs: string;
  paymentDate: string;
  receiptAttached: boolean;
}>;
