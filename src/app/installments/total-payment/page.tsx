import { notFound } from "next/navigation";

import { TotalDebtView } from "@/features/installments";
import { isUuid } from "@/features/installments/contractValidation";

export default async function TotalPaymentPage({ searchParams }: PageProps<"/installments/total-payment">) {
  const { lineaId } = await searchParams;
  if (!isUuid(lineaId)) notFound();
  return <TotalDebtView lineaId={lineaId} key={lineaId} />;
}
