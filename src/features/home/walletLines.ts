import type { ActiveCompanyBranding } from "@/features/branding/contract";
import type { BrandId } from "@/theme/brands";
import { resolveBrandIdFromRawSummary } from "@/theme/brandResolution";

import type { NewBusinessHomeData } from "./newBusinessTypes";

export type WalletAmount = Readonly<{
  bs: number;
  usd: number;
}>;

export type WalletCompanyLine = Readonly<{
  lineaId: string;
  numeroTarjeta: string;
  empresa: Readonly<{
    id: string;
    codigo: string | null;
    nombre: string;
    tipoServicio: string | null;
    logoUrl: string | null;
  }>;
  descripcionPlan: string | null;
  limite: WalletAmount;
  disponible: WalletAmount;
  usado: WalletAmount;
  estado: "ACTIVA" | "BLOQUEADA" | "SUSPENDIDA";
  estadoPago: "AL_DIA" | "PENDIENTE_PAGO" | "BLOQUEADA";
  pagoMinimo: WalletAmount;
  pagoTotal: WalletAmount;
  fechaLimite: string | null;
  brandId: BrandId;
  /** Personalización de la empresa (IMOV-664); la agrega el cliente tras consultarla. */
  branding?: ActiveCompanyBranding | null;
}>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseAmount(raw: unknown): WalletAmount {
  if (!isRecord(raw)) return { bs: 0, usd: 0 };
  return {
    bs: readNumber(raw.bs),
    usd: readNumber(raw.usd),
  };
}

function parseEstado(value: unknown): WalletCompanyLine["estado"] {
  if (value === "BLOQUEADA" || value === "SUSPENDIDA") return value;
  return "ACTIVA";
}

function parseEstadoPago(value: unknown): WalletCompanyLine["estadoPago"] {
  if (value === "BLOQUEADA" || value === "PENDIENTE_PAGO") return value;
  return "AL_DIA";
}

export function parseWalletLines(raw: unknown): WalletCompanyLine[] | null {
  if (!isRecord(raw) || !Array.isArray(raw.lineas)) return null;

  const lines: WalletCompanyLine[] = [];
  for (const item of raw.lineas) {
    if (!isRecord(item) || typeof item.lineaId !== "string" || !item.lineaId) continue;
    const empresa = isRecord(item.empresa) ? item.empresa : {};
    const codigo = typeof empresa.codigo === "string" ? empresa.codigo : null;
    const nombre = typeof empresa.nombre === "string" && empresa.nombre.trim()
      ? empresa.nombre.trim()
      : "Impúlsate";
    const tipoServicio = typeof empresa.tipoServicio === "string" ? empresa.tipoServicio : null;
    const logoUrl = typeof empresa.logoUrl === "string" ? empresa.logoUrl : null;
    const brandId = resolveBrandIdFromRawSummary({
      empresa: { codigo, nombre, tipoServicio },
      serviceType: tipoServicio,
    });

    lines.push({
      lineaId: item.lineaId,
      numeroTarjeta: typeof item.numeroTarjeta === "string" ? item.numeroTarjeta : "",
      empresa: {
        id: typeof empresa.id === "string" ? empresa.id : item.lineaId,
        codigo,
        nombre,
        tipoServicio,
        logoUrl,
      },
      descripcionPlan:
        typeof item.descripcionPlan === "string" && item.descripcionPlan.trim()
          ? item.descripcionPlan.trim()
          : null,
      limite: parseAmount(item.limite),
      disponible: parseAmount(item.disponible),
      usado: parseAmount(item.usado),
      estado: parseEstado(item.estado),
      estadoPago: parseEstadoPago(item.estadoPago),
      pagoMinimo: parseAmount(item.pagoMinimo),
      pagoTotal: parseAmount(item.pagoTotal),
      fechaLimite: typeof item.fechaLimite === "string" ? item.fechaLimite : null,
      brandId,
    });
  }

  return lines;
}

const DEMO_BRANDED_COMPANY_ID = "6a0f1c2e-0b7d-4e3a-9c64-000000000664";

/** Datos de demostración solo para vista previa local (?wallet=demo, bloqueado en producción). */
export const walletDemoLines: readonly WalletCompanyLine[] = [
  {
    lineaId: "demo-line-impulsa",
    numeroTarjeta: "48273915",
    empresa: {
      id: "demo-company-impulsa",
      codigo: "IMPULSA",
      nombre: "Impúlsate",
      tipoServicio: "FINANCIAMIENTO",
      logoUrl: null,
    },
    descripcionPlan: "Pago Móvil + Marketplace · 4 cuotas",
    limite: { bs: 50000, usd: 500 },
    disponible: { bs: 32410, usd: 324.1 },
    usado: { bs: 17590, usd: 175.9 },
    estado: "BLOQUEADA",
    estadoPago: "BLOQUEADA",
    pagoMinimo: { bs: 17590, usd: 175.9 },
    pagoTotal: { bs: 17590, usd: 175.9 },
    fechaLimite: "2026-12-05",
    brandId: "default",
  },
  {
    lineaId: "demo-line-la-mundial",
    numeroTarjeta: "61940218",
    empresa: {
      id: "demo-company-la-mundial",
      codigo: "LA_MUNDIAL",
      nombre: "La Mundial",
      tipoServicio: "TCP",
      logoUrl: null,
    },
    descripcionPlan: "Seguros + Pago Móvil · Corte mensual",
    limite: { bs: 42500, usd: 425 },
    disponible: { bs: 42500, usd: 425 },
    usado: { bs: 0, usd: 0 },
    estado: "ACTIVA",
    estadoPago: "AL_DIA",
    pagoMinimo: { bs: 0, usd: 0 },
    pagoTotal: { bs: 0, usd: 0 },
    fechaLimite: null,
    brandId: "la-mundial",
  },
  {
    lineaId: "demo-line-caja-ahorro",
    numeroTarjeta: "59102834",
    empresa: {
      id: "demo-company-caja-ahorro",
      codigo: "CAJA_DE_AHORRO",
      nombre: "Caja de Ahorro",
      tipoServicio: "FINANCIAMIENTO",
      logoUrl: null,
    },
    descripcionPlan: "Caja de Ahorro · 3 cuotas fijas",
    limite: { bs: 85000, usd: 850 },
    disponible: { bs: 56600, usd: 566 },
    usado: { bs: 28400, usd: 284 },
    estado: "ACTIVA",
    estadoPago: "PENDIENTE_PAGO",
    pagoMinimo: { bs: 9466.67, usd: 94.67 },
    pagoTotal: { bs: 28400, usd: 284 },
    fechaLimite: "2026-12-12",
    brandId: "caja-de-ahorro",
  },
  {
    lineaId: "demo-line-bovem",
    numeroTarjeta: "73481920",
    empresa: {
      id: "demo-company-bovem",
      codigo: "BOVEM_CAPITAL",
      nombre: "Bovem Capital",
      tipoServicio: "FINANCIAMIENTO",
      logoUrl: null,
    },
    descripcionPlan: "Línea Inversión · 4 cuotas quincenales",
    limite: { bs: 43693.35, usd: 436.93 },
    disponible: { bs: 30981.51, usd: 309.82 },
    usado: { bs: 12711.84, usd: 127.12 },
    estado: "ACTIVA",
    estadoPago: "AL_DIA",
    pagoMinimo: { bs: 12711.84, usd: 127.12 },
    pagoTotal: { bs: 12711.84, usd: 127.12 },
    fechaLimite: "2026-12-21",
    brandId: "bovem-capital",
  },
  {
    lineaId: "demo-line-vivca",
    numeroTarjeta: "82517304",
    empresa: {
      id: "demo-company-vivca",
      codigo: "VIVCA",
      nombre: "VIVCA",
      tipoServicio: "TCP",
      logoUrl: null,
    },
    descripcionPlan: "Pago Móvil · Corte mensual",
    limite: { bs: 42500, usd: 425 },
    disponible: { bs: 42500, usd: 425 },
    usado: { bs: 0, usd: 0 },
    estado: "ACTIVA",
    estadoPago: "AL_DIA",
    pagoMinimo: { bs: 0, usd: 0 },
    pagoTotal: { bs: 0, usd: 0 },
    fechaLimite: null,
    brandId: "vivca",
  },
  {
    lineaId: "demo-line-personalizada",
    numeroTarjeta: "60412278",
    empresa: {
      id: DEMO_BRANDED_COMPANY_ID,
      codigo: "TRANSANDINOS",
      nombre: "Transportes Andinos",
      tipoServicio: "FINANCIAMIENTO",
      logoUrl: null,
    },
    descripcionPlan: "Pago Móvil · 3 cuotas",
    limite: { bs: 30000, usd: 300 },
    disponible: { bs: 21800, usd: 218 },
    usado: { bs: 8200, usd: 82 },
    estado: "ACTIVA",
    estadoPago: "AL_DIA",
    pagoMinimo: { bs: 0, usd: 0 },
    pagoTotal: { bs: 8200, usd: 82 },
    fechaLimite: null,
    brandId: "default",
  },
];

/**
 * Personalización de demostración (IMOV-664) para ver una empresa con color propio sin
 * backoffice: sin logo, así que muestra sus iniciales.
 */
export const walletDemoBrandings: Readonly<Record<string, ActiveCompanyBranding>> = {
  [DEMO_BRANDED_COMPANY_ID]: {
    empresaId: DEMO_BRANDED_COMPANY_ID,
    name: "Transportes Andinos",
    color: "#0F766E",
    initials: "TA",
    hasLogo: false,
  },
};

export const walletDemoSummariesByLine: Readonly<Record<string, NewBusinessHomeData>> = {
  "demo-line-personalizada": {
    fullName: "Leonardo Melo",
    brand: "default",
    onboardingMaster: null,
    balance: {
      available: { bs: "21800.00", usd: "218.00" },
      totalCredit: { bs: "30000.00", usd: "300.00" },
      status: "ACTIVE",
    },
    debt: {
      total: { bs: "8200.00", usd: "82.00" },
    },
    consumptions: [
      {
        consumptionId: "demo-cons-personalizada-1",
        icon: "shopping-cart",
        label: "Pago Móvil · Repuestos",
        amount: { bs: "8200.00", usd: "82.00" },
        installments: 3,
        paidInstallments: 1,
        nextPaymentDate: "2026-12-28",
        nextPaymentAmount: { bs: "4100.00", usd: "41.00" },
        status: "UP_TO_DATE",
      },
    ],
  },
  "demo-line-impulsa": {
    fullName: "Leonardo Melo",
    brand: "default",
    onboardingMaster: null,
    balance: {
      available: { bs: "32410.00", usd: "324.10" },
      totalCredit: { bs: "50000.00", usd: "500.00" },
      status: "BLOCKED",
    },
    debt: {
      total: { bs: "17590.00", usd: "175.90" },
    },
    consumptions: [
      {
        consumptionId: "demo-cons-imp-1",
        icon: "shopping-cart",
        label: "Pago Móvil · Supermercado",
        amount: { bs: "17590.00", usd: "175.90" },
        installments: 4,
        paidInstallments: 2,
        nextPaymentDate: "2026-12-05",
        nextPaymentAmount: { bs: "8795.00", usd: "87.95" },
        status: "OVERDUE",
      },
    ],
  },
  "demo-line-la-mundial": {
    fullName: "Leonardo Melo",
    brand: "la-mundial",
    onboardingMaster: null,
    balance: {
      available: { bs: "42500.00", usd: "425.00" },
      totalCredit: { bs: "42500.00", usd: "425.00" },
      status: "ACTIVE",
    },
    debt: {
      total: { bs: "0.00", usd: "0.00" },
    },
    consumptions: [],
  },
  "demo-line-vivca": {
    fullName: "Leonardo Melo",
    brand: "vivca",
    serviceType: "TCP",
    onboardingMaster: null,
    balance: {
      available: { bs: "42500.00", usd: "425.00" },
      totalCredit: { bs: "42500.00", usd: "425.00" },
      status: "ACTIVE",
    },
    debt: {
      total: { bs: "0.00", usd: "0.00" },
    },
    consumptions: [],
  },
  "demo-line-caja-ahorro": {
    fullName: "Leonardo Melo",
    brand: "caja-de-ahorro",
    onboardingMaster: null,
    balance: {
      available: { bs: "56600.00", usd: "566.00" },
      totalCredit: { bs: "85000.00", usd: "850.00" },
      status: "ACTIVE",
    },
    debt: {
      total: { bs: "28400.00", usd: "284.00" },
    },
    consumptions: [
      {
        consumptionId: "demo-cons-caja-1",
        icon: "heart",
        label: "Pago Móvil · Bienestar",
        amount: { bs: "28400.00", usd: "284.00" },
        installments: 3,
        paidInstallments: 1,
        nextPaymentDate: "2026-12-12",
        nextPaymentAmount: { bs: "9466.67", usd: "94.67" },
        status: "UP_TO_DATE",
      },
    ],
  },
  "demo-line-bovem": {
    fullName: "Leonardo Melo",
    brand: "bovem-capital",
    onboardingMaster: null,
    balance: {
      available: { bs: "30981.51", usd: "309.82" },
      totalCredit: { bs: "43693.35", usd: "436.93" },
      status: "ACTIVE",
    },
    debt: {
      total: { bs: "12711.84", usd: "127.12" },
    },
    consumptions: [
      {
        consumptionId: "demo-cons-bovem-1",
        icon: "paw-print",
        label: "Pago Móvil · Mascota",
        amount: { bs: "38135.52", usd: "381.36" },
        installments: 3,
        paidInstallments: 2,
        nextPaymentDate: "2026-12-21",
        nextPaymentAmount: { bs: "12711.84", usd: "127.12" },
        status: "UP_TO_DATE",
      },
    ],
  },
};
