import type { BrandId } from "@/theme/brands";
import type { PaymentIconId } from "../payment-purpose/types";

export type HomeMoney = Readonly<{
  bs: string;
  usd: string;
}>;

export type HomeBalanceStatus = "ACTIVE" | "PAYMENT_DUE" | "BLOCKED" | "SUSPENDED";

export type HomeConsumptionStatus =
  | "UP_TO_DATE"
  | "PAYMENT_DUE"
  | "OVERDUE"
  | "PAID";

export type HomeConsumptionIconName = PaymentIconId;

/** El corte de TCP (IMOV-619) tal como lo entrega el Core en el estado de cuenta. */
export type HomeCycle = Readonly<{
  cutDate: string;
  paymentDueDate: string | null;
  minimumPayment: HomeMoney;
  totalPayment: HomeMoney;
  consumptions: readonly Readonly<{ id: string; date: string; label: string; amount: HomeMoney }>[];
  consumptionsTotal: HomeMoney;
}>;

/**
 * Modelo de presentación preparado para el contrato futuro del Home.
 * USD se conserva como dato, pero esta maqueta solo presenta bolívares.
 */
export type NewBusinessHomeData = Readonly<{
  fullName: string;
  brand?: BrandId;
  balance: Readonly<{
    available: HomeMoney;
    totalCredit: HomeMoney;
    status: HomeBalanceStatus;
  }>;
  onboardingMaster: Readonly<{ completedPhases: 0 | 1 | 2 | 3 }> | null;
  consumptions: readonly Readonly<{
    consumptionId: string;
    icon: HomeConsumptionIconName;
    label: string;
    amount: HomeMoney;
    installments: number;
    paidInstallments: number;
    nextPaymentDate: string | null;
    nextPaymentAmount: HomeMoney | null;
    status: HomeConsumptionStatus;
  }>[];
  debt: Readonly<{
    total: HomeMoney;
  }>;
  /** Solo en TCP; null o ausente en los demás productos. */
  cycle?: HomeCycle | null;
}>;

export type HomeMockScenario =
  | "newcomer"
  | "active"
  | "paymentDue"
  | "delinquent";

export type HomeStatusTone = "positive" | "attention" | "danger";

export type HomeDashboardViewModel = Readonly<{
  firstName: string;
  status: Readonly<{
    label: string;
    tone: HomeStatusTone;
  }>;
  balance: Readonly<{
    available: string;
    totalCredit: string;
    primaryAction: "useAvailable" | "reportInstallment";
    primaryActionLabel: "Usar mi disponible" | "Pagar cuotas" | "Ver mis cuotas";
    isRestricted: boolean;
  }>;
  notice: Readonly<{
    message: string;
    tone: "attention" | "danger";
    suspended: boolean;
  }> | null;
  consumptions: readonly Readonly<{
    id: string;
    icon: HomeConsumptionIconName;
    label: string;
    amount: string;
    installmentProgress: string;
    progress: number;
    nextPaymentDate: string | null;
    nextPaymentAmount: string | null;
    statusLabel: string;
    tone: HomeStatusTone;
  }>[];
  debt: Readonly<{
    total: string;
    nextPaymentDate: string | null;
    nextPaymentAmount: string | null;
  }> | null;
  cycle: Readonly<{
    cutDate: string;
    paymentDueDate: string | null;
    minimumPayment: string;
    totalPayment: string;
    consumptions: readonly Readonly<{ id: string; date: string; label: string; amount: string }>[];
    consumptionsTotal: string;
  }> | null;
  showReportInstallmentAction: boolean;
}>;
