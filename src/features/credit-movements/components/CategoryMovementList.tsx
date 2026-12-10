"use client";

import { useState } from "react";
import { Box, Button, Collapse, Stack, Typography } from "@mui/material";
import { ShoppingBagRounded } from "@mui/icons-material";
import { PaymentPurposeIcon } from "@/features/payment-purpose/PaymentPurposeIcon";
import { normalizePaymentIconId } from "@/features/mobile-payment/paymentPurpose";
import { formatBolivars } from "@/features/home/presentation";
import type { MovementCategoryGroup } from "../categoryGrouping";

export function CategoryMovementList({ groups, hasMore, onClear }: Readonly<{ groups: readonly MovementCategoryGroup[]; hasMore: boolean; onClear: () => void }>) {
  const [closed, setClosed] = useState<readonly string[]>([]);
  if (groups.length === 0) return <Stack spacing={1}><Typography>No hay movimientos con estos filtros</Typography><Button onClick={onClear}>Limpiar filtros</Button></Stack>;
  return <Stack spacing={1.5}>
    {hasMore && <Typography variant="caption">Totales de movimientos cargados; desplázate para cargar más.</Typography>}
    {groups.map((group) => {
      const icon = normalizePaymentIconId(group.key);
      const isClosed = closed.includes(group.key);
      return <Box key={group.key} component="section" sx={{ bgcolor: "#fff", borderRadius: 2, p: 1.5 }}>
        <Button fullWidth aria-expanded={!isClosed} onClick={() => setClosed((current) => isClosed ? current.filter((key) => key !== group.key) : [...current, group.key])} sx={{ justifyContent: "space-between", textTransform: "none", textAlign: "left" }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}><Box role="img" aria-label={`Categoría ${group.name}`}>{icon ? <PaymentPurposeIcon iconId={icon} /> : <ShoppingBagRounded />}</Box><Typography sx={{ fontWeight: 700 }}>{group.name} · {group.count}</Typography></Stack>
          <Typography sx={{ fontWeight: 700 }}>{formatBolivars(group.visibleTotalBs)}</Typography>
        </Button>
        <Collapse in={!isClosed}>
          <Stack spacing={1} sx={{ mt: 1 }}>
            {group.movements.map((movement) => <Box key={movement.id} sx={{ borderTop: "1px solid #DADAE4", py: 1 }}><Typography sx={{ fontWeight: 600 }}>{movement.label ?? movement.counterparty}</Typography><Typography variant="body2">{formatBolivars(movement.amountBs)} · {new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", dateStyle: "medium" }).format(new Date(movement.occurredAt))}</Typography></Box>)}
          </Stack>
        </Collapse>
      </Box>;
    })}
  </Stack>;
}
