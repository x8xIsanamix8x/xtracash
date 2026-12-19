import { CreditMovementsView } from "@/features/credit-movements";

export default async function MovementsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ lineaId?: string | string[] }>;
}>) {
  const { lineaId } = await searchParams;
  return <CreditMovementsView lineaId={typeof lineaId === "string" ? lineaId : null} />;
}
