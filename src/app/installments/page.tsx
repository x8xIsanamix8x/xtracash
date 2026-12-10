import { InstallmentsListView } from "@/features/installments";

export default async function InstallmentsPage({ searchParams }: PageProps<"/installments">) {
  const { lineaId } = await searchParams;
  return <InstallmentsListView lineaId={typeof lineaId === "string" ? lineaId : null} />;
}
