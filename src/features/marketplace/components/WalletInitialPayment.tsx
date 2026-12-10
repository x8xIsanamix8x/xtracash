"use client";

import { useRef, useState } from "react";
import { AttachFileRounded, CheckRounded, CloseRounded, ContentCopyRounded, WarningAmberRounded } from "@mui/icons-material";
import { Box, Button, IconButton, Stack, TextField, Typography } from "@mui/material";

import { formatUsdt as usdt, walletReceiptError, walletReportErrors, WALLET_RECEIPT_TYPES, type WalletOffer } from "../paymentPresentation";

const blue = "#2751E6";
const surface = "#F0EFFF";
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

const usd = (value: string) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? `$ ${new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)}` : "—";
};
const percent = (value: string) => `${new Intl.NumberFormat("es-VE", { maximumFractionDigits: 2 }).format(Number(value) || 0)} %`;

/**
 * 86e3pyza5: el monto exacto en USDT con su desglose, en lugar del "Monto congelado" en bolívares. En las cuotas
 * (`minimum`, 1dfppz4ky1p) es lo mínimo: se puede enviar más.
 */
export function WalletAmount({ wallet, concept = "Pago inicial", minimum = false }: Readonly<{ wallet: WalletOffer; concept?: string; minimum?: boolean }>) {
  return <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: blue, color: "white" }}>
    <Typography>{minimum ? "Mínimo a enviar" : "Monto exacto a enviar"}</Typography>
    <Typography sx={{ fontSize: "1.5rem", fontWeight: 700 }}>{usdt(wallet.totalUsdt)}</Typography>
    <Stack sx={{ mt: 1, pt: 1, gap: 0.25, borderTop: "1px solid rgba(255,255,255,.3)", fontSize: "0.88rem" }}>
      <Stack direction="row" sx={{ justifyContent: "space-between" }}><Typography sx={{ fontSize: "inherit", opacity: 0.85 }}>{concept}</Typography><Typography sx={{ fontSize: "inherit", fontWeight: 700 }}>{usd(wallet.amountUsd)}</Typography></Stack>
      <Stack direction="row" sx={{ justifyContent: "space-between" }}><Typography sx={{ fontSize: "inherit", opacity: 0.85 }}>IGTF ({percent(wallet.igtfPercent)})</Typography><Typography sx={{ fontSize: "inherit", fontWeight: 700 }}>{usd(wallet.igtfUsd)}</Typography></Stack>
    </Stack>
    {minimum && <Typography sx={{ mt: 1, pt: 1, borderTop: "1px solid rgba(255,255,255,.3)", fontSize: "0.82rem", lineHeight: 1.4 }}>Puedes pagar más: el IGTF se cobra sobre todo lo que envíes y lo que sobre queda a tu favor.</Typography>}
  </Box>;
}

/** A qué wallet de la empresa mandar los USDT, con copiar, como los datos de Pago Móvil y Transferencia. */
export function WalletInstructions({ wallet, minimum = false, embedded = false }: Readonly<{ wallet: WalletOffer; minimum?: boolean; embedded?: boolean }>) {
  const [copied, setCopied] = useState<string | null>(null);
  const [copyError, setCopyError] = useState(false);
  const rows: Array<{ key: string; label: string; shown: string; copy: string | null; mono?: boolean }> = [
    { key: "provider", label: "Proveedor", shown: wallet.provider, copy: null },
    { key: "network", label: "Red", shown: wallet.network, copy: wallet.network },
    { key: "address", label: "Dirección de la wallet", shown: wallet.address, copy: wallet.address, mono: true },
    { key: "amount", label: minimum ? "Monto mínimo" : "Monto exacto", shown: usdt(wallet.totalUsdt), copy: wallet.totalUsdt },
  ];
  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyError(false);
      setCopied(key);
      window.setTimeout(() => setCopied((current) => current === key ? null : current), 1600);
    } catch { setCopied(null); setCopyError(true); }
  };
  return <Stack sx={{ gap: 1.2 }}>
    <Box sx={embedded ? undefined : { p: 1.5, borderRadius: "16px", bgcolor: "white", border: "1px solid #D9D9E1" }}>
      <Typography sx={{ mb: 1, fontWeight: 800 }}>Datos para pagar con wallet</Typography>
      <Typography sx={{ mb: 1, color: "text.secondary", fontSize: "0.86rem", lineHeight: 1.4 }}>Envía los USDT desde tu wallet a esta dirección. Al terminar, vuelve aquí para reportarlo.</Typography>
      <Stack divider={<Box sx={{ borderBottom: "1px solid #E1E1E8" }} />} sx={{ border: "1px solid #D9D9E1", borderRadius: "14px", overflow: "hidden", bgcolor: surface }}>
        {rows.map((row) => <Stack key={row.key} direction="row" sx={{ minHeight: 58, alignItems: "center", justifyContent: "space-between", gap: 1.5, px: 1.5, py: 0.9 }}>
          <Box sx={{ minWidth: 0 }}><Typography sx={{ color: "text.secondary", fontSize: "0.78rem", lineHeight: 1.2 }}>{row.label}</Typography><Typography sx={{ overflowWrap: "anywhere", fontWeight: row.key === "amount" ? 800 : 500, fontFamily: row.mono ? MONO : undefined }}>{row.shown}</Typography></Box>
          {row.copy && <IconButton aria-label={`Copiar ${row.label.toLowerCase()}`} onClick={() => void copy(row.key, row.copy!)} sx={{ color: blue, flexShrink: 0, width: 44, height: 44 }}>{copied === row.key ? <CheckRounded fontSize="small" /> : <ContentCopyRounded fontSize="small" />}</IconButton>}
        </Stack>)}
      </Stack>
      <Typography role="status" aria-live="polite" sx={{ mt: 0.8, minHeight: 18, color: copyError ? "error.main" : "#0B7A4B", fontSize: "0.82rem" }}>
        {copyError ? "No se pudieron copiar los datos. Puedes seleccionarlos y copiarlos manualmente." : copied ? "Copiado." : ""}
      </Typography>
      <Button fullWidth startIcon={copied === "all" ? <CheckRounded /> : <ContentCopyRounded />} onClick={() => void copy("all", rows.map((row) => `${row.label}: ${row.shown}`).join("\n"))} sx={{ mt: 0.5, minHeight: 46, borderRadius: "12px", bgcolor: "#F8F8FA", color: blue, fontWeight: 700, textTransform: "none" }}>{copied === "all" ? "Datos copiados" : "Copiar todos los datos"}</Button>
    </Box>
    <Stack direction="row" sx={{ gap: 1, p: 1.4, borderRadius: "16px", bgcolor: "#FFF4E0", border: "1px solid #F3D9A6", alignItems: "flex-start" }}>
      <WarningAmberRounded sx={{ color: "#7A4800", fontSize: 20, mt: 0.2 }} />
      <Typography sx={{ color: "#7A4800", fontSize: "0.86rem", lineHeight: 1.4 }}>Envía solo USDT por la red <b>{wallet.network}</b>{minimum ? "" : " y el monto exacto"}. Un envío por otra red o de otra moneda puede perderse.</Typography>
    </Stack>
  </Stack>;
}

/** Lo que manda el formulario: el cuerpo de `pago-inicial/wallet` sin la compra. */
export type WalletReport = Readonly<{
  walletOrigen: string;
  correo: string;
  hashTransaccion: string;
  fechaPago: string;
  montoUsdt: number;
  captura?: Readonly<{ nombreArchivo: string; contenidoBase64: string }>;
}>;

type Receipt = Readonly<{ name: string; size: number; base64: string }>;

const readBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toLocaleString("es-VE", { maximumFractionDigits: 1 })} MB`;

/**
 * El reporte del pago con wallet: wallet de origen, correo (el del registro, editable), hash, fecha, monto (el total
 * con el IGTF) y la captura opcional. El botón lo pone el flujo (`renderSubmit`), para que quede en su franja fija.
 */
export function WalletReportForm({ wallet, today, disabled, renderSubmit, minimum = false }: Readonly<{
  wallet: WalletOffer;
  today: string;
  disabled: boolean;
  /** Cuotas (1dfppz4ky1p): `totalUsdt` es el mínimo y se puede enviar más. */
  minimum?: boolean;
  renderSubmit: (submit: () => WalletReport | null) => React.ReactNode;
}>) {
  const input = useRef<HTMLInputElement>(null);
  const [payerWallet, setPayerWallet] = useState("");
  const [email, setEmail] = useState(wallet.registeredEmail);
  const [hash, setHash] = useState("");
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(wallet.totalUsdt);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [receiptError, setReceiptError] = useState("");
  const [touched, setTouched] = useState(false);
  const errors = walletReportErrors({ wallet: payerWallet, email, hash, date, amountUsdt: amount }, today, minimum ? wallet.totalUsdt : undefined);
  const show = (message: string) => touched ? message : "";

  const choose = async (file: File | undefined) => {
    setReceiptError("");
    if (!file) return;
    const problem = walletReceiptError(file);
    if (problem) { setReceiptError(problem); return; }
    try { setReceipt({ name: file.name, size: file.size, base64: await readBase64(file) }); }
    catch { setReceiptError("No pudimos leer el archivo. Intenta con otro."); }
  };

  /** Valida y arma el reporte; si algo falta, marca los errores, lleva el foco al primero y devuelve null. */
  const submit = (): WalletReport | null => {
    setTouched(true);
    const first = (Object.keys(errors) as Array<keyof typeof errors>).find((key) => errors[key]);
    if (first) { document.getElementById(`wallet-${first}`)?.focus(); return null; }
    return {
      walletOrigen: payerWallet.trim(),
      correo: email.trim(),
      hashTransaccion: hash.trim(),
      fechaPago: date,
      montoUsdt: Number(amount),
      ...(receipt ? { captura: { nombreArchivo: receipt.name, contenidoBase64: receipt.base64 } } : {}),
    };
  };

  return <>
    <Stack data-testid="wallet-report-card" sx={{ gap: 1.5, flexShrink: 0, p: 1.5, borderRadius: "16px", bgcolor: "white", border: "1px solid #D9D9E1" }}>
      <Typography sx={{ fontWeight: 800 }}>Reporta tu pago con wallet</Typography>
      <TextField id="wallet-wallet" required label="Wallet desde la que pagaste" value={payerWallet} disabled={disabled} onChange={(e) => setPayerWallet(e.target.value.replace(/\s/g, "").slice(0, 120))} error={Boolean(show(errors.wallet))} helperText={show(errors.wallet) || "La dirección de tu wallet."} slotProps={{ htmlInput: { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } }} />
      <TextField id="wallet-email" required type="email" label="Correo" value={email} disabled={disabled} onChange={(e) => setEmail(e.target.value.slice(0, 254))} error={Boolean(show(errors.email))} helperText={show(errors.email) || "Te escribimos aquí si necesitamos algo del pago."} slotProps={{ htmlInput: { autoComplete: "email", inputMode: "email" } }} />
      <TextField id="wallet-hash" required label="Hash de la transacción (TXID)" value={hash} disabled={disabled} onChange={(e) => setHash(e.target.value.replace(/\s/g, "").slice(0, 120))} error={Boolean(show(errors.hash))} helperText={show(errors.hash) || "Lo encuentras en el detalle del envío de tu wallet."} slotProps={{ htmlInput: { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } }} />
      <TextField id="wallet-date" required label="Fecha de la operación" type="date" value={date} disabled={disabled} onChange={(e) => setDate(e.target.value)} error={Boolean(show(errors.date))} helperText={show(errors.date)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today } }} />
      <TextField id="wallet-amountUsdt" required label="Monto enviado (USDT)" value={amount} disabled={disabled} onChange={(e) => setAmount(e.target.value.replace(",", ".").replace(/[^\d.]/g, ""))} error={Boolean(show(errors.amountUsdt))} helperText={show(errors.amountUsdt) || (minimum ? `Mínimo ${usdt(wallet.totalUsdt)} con el IGTF. Puedes enviar más.` : `Incluye el IGTF: ${usdt(wallet.totalUsdt)}.`)} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
      <Box>
        <Typography sx={{ fontWeight: 700 }}>Captura del pago (opcional)</Typography>
        <Typography id="wallet-captura-ayuda" sx={{ mb: 1, color: "text.secondary", fontSize: "0.82rem" }}>JPG, PNG o PDF · Máx. 5 MB</Typography>
        <input ref={input} id="wallet-captura" type="file" accept={WALLET_RECEIPT_TYPES.join(",")} hidden onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }} />
        {receipt ? <Stack direction="row" sx={{ gap: 1, alignItems: "center", p: 1.2, borderRadius: "12px", bgcolor: surface }}>
          <AttachFileRounded sx={{ color: "text.secondary" }} />
          <Box sx={{ minWidth: 0, flex: 1 }}><Typography sx={{ fontWeight: 700, fontSize: "0.9rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{receipt.name}</Typography><Typography sx={{ color: "text.secondary", fontSize: "0.78rem" }}>{size(receipt.size)}</Typography></Box>
          <IconButton aria-label="Quitar la captura" disabled={disabled} onClick={() => { setReceipt(null); window.setTimeout(() => document.getElementById("wallet-adjuntar")?.focus(), 0); }} sx={{ width: 44, height: 44 }}><CloseRounded /></IconButton>
        </Stack> : <Button id="wallet-adjuntar" fullWidth variant="outlined" startIcon={<AttachFileRounded />} disabled={disabled} aria-describedby="wallet-captura-ayuda" onClick={() => input.current?.click()} sx={{ minHeight: 46, borderRadius: "12px", borderColor: blue, color: blue, fontWeight: 700, textTransform: "none" }}>Adjuntar captura</Button>}
        {receiptError && <Typography role="alert" sx={{ mt: 0.75, color: "error.main", fontSize: "0.82rem" }}>{receiptError}</Typography>}
      </Box>
    </Stack>
    <Typography sx={{ color: "text.secondary", fontSize: "0.86rem" }}>Cada hash se puede reportar una sola vez. Lo revisa la empresa y te avisamos cuando quede aprobado.</Typography>
    {renderSubmit(submit)}
  </>;
}
