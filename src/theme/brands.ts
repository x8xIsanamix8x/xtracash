export type BrandId = "default" | "la-mundial";

export type BrandPalette = Readonly<{
  navy: string;
  availableCard: string;
  primary: string;
  installmentsPrimary: string;
  brandDeep: string;
  violet: string;
  orange: string;
  accent: string;
  brandLogo: string;
  ctaBg: string;
  ctaHoverBg: string;
  greetingHighlight: string;
  background: string;
  surfaceTint: string;
  paper: string;
  lavender: string;
  lavenderAlt: string;
  neutralSurface: string;
  neutral: string;
  neutralAlt: string;
  text: string;
  textSecondary: string;
  focus: string;
  onDark: string;
  danger: string;
  positive: string;
  positiveBright: string;
  white: string;
  black: string;
  logoSurface: string;
  calendarBlue: string;
  calendarSelectedBlue: string;
}>;

export type BrandLogoConfig = Readonly<{
  src: string;
  alt: string;
  width: number;
  height: number;
  appName: string;
  full?: Readonly<{
    src: string;
    width: number;
    height: number;
  }>;
}>;

export type BrandThemeConfig = Readonly<{
  id: BrandId;
  fontFamily: string;
  logo: BrandLogoConfig;
  color: BrandPalette;
  radius: Readonly<{
    balance: number;
    card: number;
    inset: number;
  }>;
  shape: Readonly<{
    borderRadius: number;
  }>;
}>;

export const brandThemes: Readonly<Record<BrandId, BrandThemeConfig>> = {
  default: {
    id: "default",
    fontFamily: "Arial, Helvetica, sans-serif",
    logo: {
      src: "/entry/isotipo-impulsa.png",
      alt: "Impúlsate Móvil",
      width: 26,
      height: 32,
      appName: "Impúlsate Móvil",
    },
    color: {
      navy: "#00004B",
      availableCard: "#4637F5",
      primary: "#3C44D1",
      installmentsPrimary: "#4637F5",
      brandDeep: "#02004D",
      violet: "#25259A",
      orange: "#FF7800",
      accent: "#FF7900",
      brandLogo: "#FF7900",
      ctaBg: "#FF7800",
      ctaHoverBg: "#E56D00",
      greetingHighlight: "#FF7800",
      background: "#F4F5FA",
      surfaceTint: "#F0EFFF",
      paper: "#FFFFFF",
      lavender: "#BEB8FF",
      lavenderAlt: "#C1BCFF",
      neutralSurface: "#F2F2F2",
      neutral: "#747474",
      neutralAlt: "#7E7E7E",
      text: "#141414",
      textSecondary: "#667085",
      focus: "#3C44D1",
      onDark: "#FFFFFF",
      danger: "#D32F2F",
      positive: "#0AED81",
      positiveBright: "#61FF17",
      white: "#FFFFFF",
      black: "#000000",
      logoSurface: "#FFFFFF",
      calendarBlue: "#2751E6",
      calendarSelectedBlue: "#184BD3",
    },
    radius: {
      balance: 28,
      card: 20,
      inset: 16,
    },
    shape: {
      borderRadius: 12,
    },
  },
  "la-mundial": {
    id: "la-mundial",
    fontFamily: 'var(--font-poppins), "Poppins", Arial, Helvetica, sans-serif',
    logo: {
      src: "/brands/la-mundial-isotipo.png",
      alt: "La Mundial de Seguros",
      width: 30,
      height: 16,
      appName: "La Mundial de Seguros",
      full: {
        src: "/brands/la-mundial-logo.png",
        width: 160,
        height: 93,
      },
    },
    color: {
      navy: "#00224F",
      availableCard: "#00224F",
      primary: "#0D6EFD",
      installmentsPrimary: "#0D6EFD",
      brandDeep: "#00224F",
      violet: "#003478",
      orange: "#0D6EFD",
      accent: "#0D6EFD",
      brandLogo: "#00224F",
      ctaBg: "#0D6EFD",
      ctaHoverBg: "#0B5ED7",
      greetingHighlight: "#0D6EFD",
      background: "#F5F7FA",
      surfaceTint: "#F5F7FA",
      paper: "#FFFFFF",
      lavender: "#B7C8D9",
      lavenderAlt: "#D6E3F0",
      neutralSurface: "#EEF2F7",
      neutral: "#575757",
      neutralAlt: "#888888",
      text: "#101010",
      textSecondary: "#575757",
      focus: "#0D6EFD",
      onDark: "#FFFFFF",
      danger: "#D32F2F",
      positive: "#15803D",
      positiveBright: "#22C55E",
      white: "#FFFFFF",
      black: "#101010",
      logoSurface: "#FFFFFF",
      calendarBlue: "#0D6EFD",
      calendarSelectedBlue: "#003478",
    },
    radius: {
      balance: 28,
      card: 20,
      inset: 16,
    },
    shape: {
      borderRadius: 12,
    },
  },
};
