import type { NextRequest } from "next/server";

import { getServerCoreApiBaseUrl } from "@/config/serverCoreApi";
import { isRecord, isUuid } from "@/features/mobile-payment/contractValidation";
import { CoreMobilePaymentError } from "@/features/mobile-payment/server/coreMobilePayment";
import { runAuthenticatedMobilePaymentOperation } from "@/features/mobile-payment/server/mobilePaymentRoute";

type QuotePayload = Readonly<{
  amountMinorUnits?: unknown;
  lineaId?: unknown;
}>;

function formatMinorUnitsToCoreDecimal(minorUnits: number): string {
  const whole = Math.floor(minorUnits / 100);
  const cents = String(minorUnits % 100).padStart(2, "0");
  return `${whole}.${cents}`;
}

export async function POST(request: NextRequest) {
  let body: QuotePayload;
  try {
    body = (await request.json()) as QuotePayload;
  } catch {
    return Response.json({ message: "Solicitud inválida." }, { status: 400 });
  }

  const amountMinorUnits = body.amountMinorUnits;
  if (
    typeof amountMinorUnits !== "number"
    || !Number.isInteger(amountMinorUnits)
    || amountMinorUnits <= 0
  ) {
    return Response.json({ message: "Monto inválido." }, { status: 400 });
  }

  const lineaId = isUuid(body.lineaId) ? body.lineaId : null;

  return runAuthenticatedMobilePaymentOperation(request, async (accessToken, signal) => {
    const configuration = getServerCoreApiBaseUrl();
    if (!configuration.ok) {
      throw new CoreMobilePaymentError("configuration");
    }

    let coreResponse: Response;
    try {
      coreResponse = await fetch(`${configuration.baseUrl}/api/pagos-movil/cotizacion`, {
        method: "POST",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          montoBs: formatMinorUnitsToCoreDecimal(amountMinorUnits),
          ...(lineaId ? { lineaId } : {}),
        }),
        signal,
      });
    } catch {
      throw new CoreMobilePaymentError("network");
    }

    const coreBody: unknown = await coreResponse.json().catch(() => null);
    if (!coreResponse.ok) {
      const detail = isRecord(coreBody) && typeof coreBody.detail === "string"
        ? coreBody.detail
        : isRecord(coreBody) && typeof coreBody.message === "string"
          ? coreBody.message
          : null;
      throw new CoreMobilePaymentError("http", coreResponse.status, detail);
    }

    if (!isRecord(coreBody) || !isRecord(coreBody.financiamiento)) {
      throw new CoreMobilePaymentError("protocol");
    }

    const fin = coreBody.financiamiento;
    const installmentCount = typeof fin.numeroCuotas === "number" ? fin.numeroCuotas : null;
    const paymentEveryDays = typeof fin.pagosCadaDias === "number" ? fin.pagosCadaDias : null;
    const level = typeof fin.nivel === "number" ? fin.nivel : null;
    const firstInstallment = Array.isArray(fin.cuotas) && isRecord(fin.cuotas[0])
      ? fin.cuotas[0]
      : null;
    const rawFirstAmountBs = firstInstallment && isRecord(firstInstallment.monto) && typeof firstInstallment.monto.bs === "string"
      ? firstInstallment.monto.bs.trim()
      : null;
    const firstAmountBs = rawFirstAmountBs && /^\d+(?:\.\d+)?$/.test(rawFirstAmountBs)
      ? Number(rawFirstAmountBs).toFixed(2)
      : rawFirstAmountBs;
    const firstDueDate = firstInstallment && typeof firstInstallment.vencimiento === "string"
      ? firstInstallment.vencimiento
      : null;

    if (installmentCount === null || paymentEveryDays === null || level === null) {
      throw new CoreMobilePaymentError("protocol");
    }

    return {
      level,
      installmentCount,
      paymentEveryDays,
      installmentAmountBs: firstAmountBs,
      firstDueDate,
    };
  });
}
