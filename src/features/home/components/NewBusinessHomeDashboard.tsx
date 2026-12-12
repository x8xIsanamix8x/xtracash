"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ChevronRightRounded,
  LockRounded,
  NotificationsNoneRounded,
  VisibilityOffRounded,
  VisibilityRounded,
  WarningAmberRounded,
} from "@mui/icons-material";
import {
  Box,
  Badge,
  Button,
  Card,
  CardContent,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import { alpha } from "@mui/material/styles";

import { BrandLogo } from "@/components/BrandLogo";
import { PrimaryFinancialCard } from "@/components/PrimaryFinancialCard";
import { useBrandTheme } from "@/theme/BrandThemeProvider";
import { brandThemes } from "@/theme/brands";
import emptyConsumptionsImage from "../../../../public/home/empty-consumptions.png";
import type { HomeDashboardViewModel } from "../newBusinessTypes";
import { ConsumptionCard } from "./ConsumptionCard";
import { MarketplacePromo } from "./MarketplacePromo";
import { formatWalletBs, MultiCompanyWalletStack } from "./MultiCompanyWalletStack";
import { WalletDebtSummary } from "./WalletDebtSummary";
import type { WalletCompanyLine } from "../walletLines";

type NewBusinessHomeDashboardProps = Readonly<{
  greeting: string;
  viewModel: HomeDashboardViewModel;
  onNotifications: () => void;
  unreadNotifications: number;
  showMarketplacePromo: boolean;
  walletLines?: readonly WalletCompanyLine[];
  activeLineId?: string | null;
  onSelectLine?: (lineaId: string) => void;
  isSwitchingLine?: boolean;
}>;

function HomeHeader({
  greeting,
  firstName,
  onNotifications,
  unreadNotifications,
  walletLines,
  isWalletExpanded,
  onToggleWalletExpanded,
}: Readonly<{
  greeting: string;
  firstName: string;
  onNotifications: () => void;
  unreadNotifications: number;
  walletLines?: readonly WalletCompanyLine[];
  isWalletExpanded?: boolean;
  onToggleWalletExpanded?: () => void;
}>) {
  const { brand } = useBrandTheme();
  const walletCount = walletLines?.length ?? 0;
  const isMultiCompany = walletCount > 1;
  const combinedAvailableBs = walletLines?.reduce(
    (sum, line) => sum + (line.estado === "SUSPENDIDA" ? 0 : line.disponible.bs),
    0,
  ) ?? 0;

  return (
    <Stack component="header" spacing={1.5}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between" }}>
        {!isMultiCompany ? (
          <Box
            sx={{
              width: 42,
              height: 42,
              flexShrink: 0,
              display: "grid",
              placeItems: "center",
              borderRadius: "50%",
              bgcolor: brand.color.logoSurface,
            }}
          >
            <BrandLogo priority />
          </Box>
        ) : (
          <Stack spacing="2px" sx={{ minWidth: 0 }}>
            <Typography
              component="h1"
              sx={{
                color: brand.color.navy,
                fontSize: "1.0625rem",
                fontWeight: 700,
                lineHeight: 1.2,
                letterSpacing: "-0.025em",
                overflowWrap: "anywhere",
              }}
            >
              {isWalletExpanded
                ? `Mi Billetera (${walletCount} empresas)`
                : `${greeting}, ${firstName}`}
            </Typography>
            {isWalletExpanded ? (
              <Typography sx={{ color: brand.color.primary, fontSize: "0.71875rem", fontWeight: 600 }}>
                Cupo combinado: {formatWalletBs(combinedAvailableBs)}
              </Typography>
            ) : (
              <Box
                sx={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  columnGap: 0.75,
                  fontSize: "0.8125rem",
                }}
              >
                <Typography
                  component="span"
                  sx={{ color: brand.color.navy, fontSize: "inherit", fontWeight: 500, lineHeight: 1.3 }}
                >
                  {walletCount} empresas vinculadas
                </Typography>
                <Box component="span" aria-hidden="true" sx={{ color: brand.color.neutral }}>
                  &middot;
                </Box>
                <Button
                  type="button"
                  onClick={onToggleWalletExpanded}
                  aria-expanded={false}
                  aria-label={`Ver todas las ${walletCount} empresas vinculadas`}
                  endIcon={<ChevronRightRounded aria-hidden="true" />}
                  sx={{
                    minWidth: 0,
                    minHeight: 32,
                    flexShrink: 0,
                    p: 0,
                    borderRadius: 0,
                    color: brand.color.primary,
                    fontSize: "inherit",
                    fontWeight: 700,
                    lineHeight: 1.3,
                    whiteSpace: "nowrap",
                    textTransform: "none",
                    textDecoration: "underline",
                    textUnderlineOffset: "3px",
                    textDecorationThickness: "1px",
                    "& .MuiButton-endIcon": { ml: 0.25, mr: 0 },
                    "&:hover": {
                      bgcolor: "transparent",
                      textDecoration: "underline",
                      textDecorationThickness: "2px",
                    },
                    "&:focus-visible": {
                      outline: `2px solid ${brand.color.primary}`,
                      outlineOffset: 3,
                    },
                  }}
                >
                  Ver todas
                </Button>
              </Box>
            )}
          </Stack>
        )}

        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", flexShrink: 0 }}>
          {isMultiCompany && isWalletExpanded && onToggleWalletExpanded && (
            <Button
              type="button"
              size="small"
              onClick={onToggleWalletExpanded}
              sx={{
                borderRadius: "999px",
                px: 1.25,
                py: 0.45,
                minHeight: 32,
                textTransform: "none",
                bgcolor: "#FFFFFF",
                color: brand.color.navy,
                border: `1px solid ${alpha(brand.color.navy, 0.14)}`,
                fontSize: "0.75rem",
                fontWeight: 700,
                letterSpacing: "-0.01em",
                boxShadow: "0 1px 3px rgba(14, 21, 64, 0.06)",
                "&:hover": {
                  bgcolor: brand.color.neutralSurface,
                },
              }}
            >
              Volver
            </Button>
          )}
          {!isWalletExpanded && (
            <IconButton
              aria-label={unreadNotifications > 0
                ? `Ver notificaciones, ${unreadNotifications} sin leer`
                : "Ver notificaciones"}
              onClick={onNotifications}
              sx={{
                width: 38,
                height: 38,
                flexShrink: 0,
                bgcolor: isMultiCompany ? "#FFFFFF" : "transparent",
                border: isMultiCompany ? `1px solid ${alpha(brand.color.navy, 0.1)}` : "none",
                color: brand.color.neutral,
                "&:hover": { bgcolor: brand.color.neutralSurface },
                "&:active": { bgcolor: brand.color.neutralSurface },
              }}
            >
              <Badge
                badgeContent={unreadNotifications > 99 ? "99+" : unreadNotifications}
                color="error"
                invisible={unreadNotifications === 0}
                overlap="circular"
              >
                <NotificationsNoneRounded sx={{ fontSize: 20 }} />
              </Badge>
            </IconButton>
          )}
        </Stack>
      </Stack>
      {!isMultiCompany && (
        <Stack spacing={0.5} sx={{ minWidth: 0 }}>
          <Typography
            component="h1"
            sx={{
              color: brand.color.navy,
              fontSize: { xs: "1.125rem", sm: "1.375rem" },
              fontWeight: 700,
              lineHeight: 1.2,
              overflowWrap: "anywhere",
            }}
          >
            {greeting}, {" "}
            <Box component="span" sx={{ color: brand.color.greetingHighlight }}>
              {firstName}
            </Box>
          </Typography>
        </Stack>
      )}
    </Stack>
  );
}

function BalanceCard({
  balance,
  lineaId,
}: Readonly<{
  balance: HomeDashboardViewModel["balance"];
  lineaId?: string | null;
}>) {
  const { brand } = useBrandTheme();
  const [isAvailableVisible, setIsAvailableVisible] = useState(false);
  const isReportAction = balance.primaryAction === "reportInstallment";
  const actionStyles = {
    minHeight: 48,
    bgcolor: brand.color.ctaBg,
    color: brand.color.onPrimary ?? brand.color.white,
    fontSize: "1rem",
    fontWeight: 800,
    "&:hover": { bgcolor: brand.color.ctaHoverBg },
    "&:active": { bgcolor: brand.color.ctaHoverBg },
  } as const;

  return (
    <PrimaryFinancialCard labelledBy="home-balance-title">
      <Stack spacing={2} sx={{ alignItems: "stretch" }}>
        <Stack spacing={0.5} sx={{ textAlign: "left", alignItems: "flex-start" }}>
          <Stack
            direction="row"
            sx={{ width: "100%", alignItems: "center", justifyContent: "space-between" }}
          >
            <Typography
              component="div"
              id="home-balance-title"
              sx={{ color: brand.color.white, fontWeight: 700 }}
            >
              <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                {balance.isRestricted && <LockRounded aria-hidden="true" sx={{ fontSize: 20 }} />}
                <span>Disponible</span>
              </Stack>
            </Typography>
            <IconButton
              aria-label={isAvailableVisible ? "Ocultar disponible y límite" : "Mostrar disponible y límite"}
              aria-controls="home-available-amount home-credit-limit"
              aria-pressed={isAvailableVisible}
              onClick={() => setIsAvailableVisible((current) => !current)}
              type="button"
              sx={{
                width: 44,
                height: 44,
                flexShrink: 0,
                color: brand.color.white,
                "&:hover": { bgcolor: alpha(brand.color.white, 0.12) },
                "&:focus-visible": {
                  outline: `2px solid ${brand.color.white}`,
                  outlineOffset: 2,
                },
              }}
            >
              {isAvailableVisible ? <VisibilityRounded /> : <VisibilityOffRounded />}
            </IconButton>
          </Stack>
          <Typography
            id="home-available-amount"
            role="status"
            aria-label={isAvailableVisible ? undefined : "Disponible oculto"}
            aria-live="polite"
            aria-atomic="true"
            sx={{
              color: brand.color.white,
              fontSize: "clamp(1.875rem, 9vw, 2.75rem)",
              fontWeight: 800,
              letterSpacing: "-0.035em",
              lineHeight: 1.1,
              overflowWrap: "anywhere",
            }}
          >
            {isAvailableVisible ? balance.available : "Bs. ••••••"}
          </Typography>
          <Typography
            id="home-credit-limit"
            sx={{
              color: brand.color.white,
              fontSize: { xs: "0.875rem", sm: "1rem" },
            }}
          >
            Línea total: {isAvailableVisible ? balance.totalCredit : "Bs. ••••••"}
          </Typography>
        </Stack>
        {/* Las acciones de regularización y consulta llevan al detalle real de cuotas. */}
        <Button
          component={Link}
          fullWidth
          href={isReportAction ? "/installments" : lineaId ? `/mobile-payment?lineaId=${encodeURIComponent(lineaId)}` : "/mobile-payment"}
          sx={actionStyles}
          variant="contained"
        >
          {balance.primaryActionLabel}
        </Button>
      </Stack>
    </PrimaryFinancialCard>
  );
}

function AttentionNotice({ message, tone, suspended }: Readonly<{ message: string; tone: "attention" | "danger"; suspended: boolean }>) {
  const { brand } = useBrandTheme();

  return (
    <Card
      component="section"
      role="status"
      variant="outlined"
      sx={{
        borderWidth: 2,
        borderColor: tone === "danger" ? brand.color.danger : brand.color.orange,
        borderRadius: `${brand.radius.inset}px`,
        bgcolor: brand.color.white,
        boxShadow: "none",
      }}
    >
      <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "flex-start" }}>
          {suspended ? (
            <LockRounded
              aria-hidden="true"
              sx={{ flexShrink: 0, color: brand.color.danger }}
            />
          ) : (
            <WarningAmberRounded
              aria-hidden="true"
              sx={{ flexShrink: 0, color: brand.color.orange }}
            />
          )}
          <Typography sx={{ color: brand.color.navy, fontWeight: 700 }}>
            {message}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}

function ConsumptionsSection({
  items,
  companyName,
  isLoading,
  lineaId,
  isTcp = false,
  hideTcpUpcomingAmount = false,
}: Readonly<{
  items: HomeDashboardViewModel["consumptions"];
  companyName?: string | null;
  isLoading?: boolean;
  lineaId?: string | null;
  isTcp?: boolean;
  hideTcpUpcomingAmount?: boolean;
}>) {
  const { brand } = useBrandTheme();
  const headerFontSize = companyName ? "1.03125rem" : "1.25rem";

  return (
    <Box component="section" aria-labelledby="home-consumptions-title">
      <Stack
        direction="row"
        spacing={1}
        sx={{ mb: 1.5, minHeight: 48, alignItems: "center", justifyContent: "space-between" }}
      >
        <Typography
          component="h2"
          id="home-consumptions-title"
          sx={{
            color: brand.color.navy,
            fontSize: headerFontSize,
            fontFamily: companyName ? brandThemes.default.fontFamily : brand.fontFamily,
            lineHeight: 1.3,
            flex: 1,
            minWidth: 0,
            minHeight: companyName ? "2.6em" : undefined,
            display: "flex",
            alignItems: "center",
            fontWeight: 700,
            letterSpacing: "-0.02em",
          }}
        >
          {companyName ? `Mis consumos en ${companyName}` : "Mis consumos"}
        </Typography>
        {items.length > 0 && !isLoading && (
          <Button
            component={Link}
            href={lineaId ? `/movements?lineaId=${encodeURIComponent(lineaId)}` : "/movements"}
            size="small"
            sx={{
              minWidth: 44,
              flexShrink: 0,
              whiteSpace: "nowrap",
              fontSize: headerFontSize,
              fontWeight: 600,
              textTransform: "none",
              color: brand.color.primary,
            }}
          >
            Ver todos
          </Button>
        )}
      </Stack>
      {isLoading ? (
        <Box
          sx={{
            height: companyName ? 320 : 112,
            borderRadius: `${brand.radius.card}px`,
            bgcolor: brand.color.neutralSurface,
            opacity: 0.7,
          }}
        />
      ) : items.length === 0 ? (
        <Card
          role="status"
          variant="outlined"
          sx={{
            borderColor: brand.color.lavender,
            borderRadius: `${brand.radius.card}px`,
            bgcolor: brand.color.white,
            boxShadow: "none",
          }}
        >
          <CardContent sx={{ p: 2.5, minHeight: companyName ? 320 : undefined, "&:last-child": { pb: 2.5 } }}>
            <Stack spacing={1.5} sx={{ alignItems: "center", textAlign: "center" }}>
              <Image
                alt=""
                aria-hidden="true"
                sizes="(max-width: 600px) 260px, 280px"
                src={emptyConsumptionsImage}
                style={{
                  width: "min(100%, 280px)",
                  height: "auto",
                  objectFit: "contain",
                }}
              />
              <Typography sx={{ color: brand.color.navy, fontWeight: 700, fontFamily: companyName ? brandThemes.default.fontFamily : brand.fontFamily, fontSize: "1rem", lineHeight: 1.35, minHeight: "2.7em" }}>
                Aún no tienes movimientos ni cuotas ejecutadas.
              </Typography>
              <Typography sx={{ color: brand.color.neutral, fontFamily: companyName ? brandThemes.default.fontFamily : brand.fontFamily, fontSize: "0.875rem", lineHeight: 1.5 }}>
                Cuando uses tu disponible, podrás consultar aquí tus consumos, cuotas y próximos pagos.
              </Typography>
            </Stack>
          </CardContent>
        </Card>
      ) : (
        <Stack spacing={1.5}>
          {items.map((item) => {
            const displayItem = isTcp
              ? {
                ...item,
                progress: null,
                installmentProgress: "Consumo en tarjeta · Corte el 14",
                ...(hideTcpUpcomingAmount ? { nextPaymentAmount: null, nextPaymentDate: null } : {}),
              }
              : item;
            return <ConsumptionCard href={`/installments/${item.id}`} item={displayItem} key={item.id} />;
          })}
        </Stack>
      )}
    </Box>
  );
}

function DebtOverview({
  debt,
}: Readonly<{
  debt: NonNullable<HomeDashboardViewModel["debt"]>;
}>) {
  const { brand } = useBrandTheme();

  return (
    <Card
      component="section"
      aria-labelledby="home-debt-title"
      sx={{
        borderRadius: `${brand.radius.card}px`,
        bgcolor: brand.color.white,
        boxShadow: `0 8px 24px ${alpha(brand.color.navy, 0.08)}`,
      }}
    >
      <CardContent sx={{ p: 2.5, "&:last-child": { pb: 2.5 } }}>
        <Stack spacing={2}>
          <Stack spacing={0.5}>
            <Typography
              component="h2"
              id="home-debt-title"
              sx={{ color: brand.color.navy, fontWeight: 700 }}
            >
              Deuda total acumulada
            </Typography>
            <Typography
              sx={{
                color: brand.color.navy,
                fontSize: "clamp(1.625rem, 8vw, 2.25rem)",
                fontWeight: 800,
                overflowWrap: "anywhere",
              }}
            >
              {debt.total}
            </Typography>
          </Stack>
          {/*
            Oculto (25/09, Gabriel) para evitar scroll en el Home: la card solo muestra la deuda
            total acumulada. Se deja comentado por si se vuelve a mostrar la próxima cuota, el monto
            próximo a cancelar y el botón "Detalles de cuota".

          {(debt.nextPaymentDate || debt.nextPaymentAmount) && (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
                gap: 1.5,
                p: 2,
                borderRadius: `${homeVisualTokens.radius.inset}px`,
                bgcolor: homeVisualTokens.color.surfaceTint,
              }}
            >
              {debt.nextPaymentDate && (
                <Box>
                  <Typography sx={{ color: homeVisualTokens.color.neutral, fontSize: "0.8125rem" }}>
                    Próxima cuota más cercana
                  </Typography>
                  <Typography sx={{ color: homeVisualTokens.color.navy, fontWeight: 800 }}>
                    {debt.nextPaymentDate}
                  </Typography>
                </Box>
              )}
              {debt.nextPaymentAmount && (
                <Box>
                  <Typography sx={{ color: homeVisualTokens.color.neutral, fontSize: "0.8125rem" }}>
                    Monto próximo a cancelar
                  </Typography>
                  <Typography sx={{ color: homeVisualTokens.color.violet, fontWeight: 800 }}>
                    {debt.nextPaymentAmount}
                  </Typography>
                </Box>
              )}
            </Box>
          )}
          {showReportAction && (
            <Button
              component={Link}
              fullWidth
              href="/installments"
              sx={{ bgcolor: homeVisualTokens.color.navy }}
              variant="contained"
            >
              Detalles de cuota
            </Button>
          )}
          */}
        </Stack>
      </CardContent>
    </Card>
  );
}

export function NewBusinessHomeDashboard({
  greeting,
  viewModel,
  onNotifications,
  unreadNotifications,
  showMarketplacePromo,
  walletLines = [],
  activeLineId = null,
  onSelectLine,
  isSwitchingLine = false,
}: NewBusinessHomeDashboardProps) {
  const [isWalletExpanded, setIsWalletExpanded] = useState(false);
  const isMultiCompany = walletLines.length > 1 && activeLineId !== null && Boolean(onSelectLine);
  const activeLine = isMultiCompany
    ? walletLines.find((line) => line.lineaId === activeLineId) ?? walletLines[0]
    : null;

  const handleSelectWalletLine = (lineaId: string) => {
    onSelectLine?.(lineaId);
    if (isWalletExpanded) setIsWalletExpanded(false);
  };

  return (
    <Stack spacing={2.5}>
      <HomeHeader
        greeting={greeting}
        firstName={viewModel.firstName}
        isWalletExpanded={isMultiCompany && isWalletExpanded}
        onNotifications={onNotifications}
        onToggleWalletExpanded={isMultiCompany ? () => setIsWalletExpanded((v) => !v) : undefined}
        unreadNotifications={unreadNotifications}
        walletLines={isMultiCompany ? walletLines : undefined}
      />
      {isMultiCompany && onSelectLine ? (
        <MultiCompanyWalletStack
          activeLineId={activeLineId}
          balance={viewModel.balance}
          expanded={isWalletExpanded}
          lines={walletLines}
          onSelectLine={handleSelectWalletLine}
        />
      ) : (
        <BalanceCard balance={viewModel.balance} lineaId={activeLineId} />
      )}
      {!isWalletExpanded && activeLine && <WalletDebtSummary line={activeLine} />}
      {!isWalletExpanded && showMarketplacePromo && <MarketplacePromo />}
      {!isWalletExpanded && viewModel.notice && !isMultiCompany && (
        <AttentionNotice
          message={viewModel.notice.message}
          suspended={viewModel.notice.suspended}
          tone={viewModel.notice.tone}
        />
      )}
      {!isWalletExpanded && (
        <ConsumptionsSection
          companyName={activeLine?.empresa.nombre}
          hideTcpUpcomingAmount={activeLine?.empresa.tipoServicio === "TCP" && activeLine.pagoMinimo.bs <= 0}
          isLoading={isSwitchingLine}
          isTcp={activeLine?.empresa.tipoServicio === "TCP"}
          items={viewModel.consumptions}
          lineaId={activeLineId}
        />
      )}
      {!isWalletExpanded && viewModel.debt && !isMultiCompany && (
        <DebtOverview
          debt={viewModel.debt}
        />
      )}
    </Stack>
  );
}
