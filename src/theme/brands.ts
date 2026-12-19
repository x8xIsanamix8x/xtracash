export type BrandId =
  | "default"
  | "la-mundial"
  | "caja-de-ahorro"
  | "bovem-capital"
  | "vivca";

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
  onPrimary?: string;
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
  "caja-de-ahorro": {
    id: "caja-de-ahorro",
    fontFamily:
      'var(--font-georama), var(--font-roboto), "Georama", "Roboto", Arial, sans-serif',
    logo: {
      src: "/brands/caja-de-ahorro-isotipo.png",
      alt: "Caja de Ahorro del Ejército Bolivariano",
      width: 32,
      height: 27,
      appName: "Caja de Ahorro",
      full: {
        src: "/brands/caja-de-ahorro-isotipo.png",
        width: 132,
        height: 112,
      },
    },
    color: {
      navy: "#031B43",
      availableCard: "#031B43",
      primary: "#063572",
      installmentsPrimary: "#063572",
      brandDeep: "#031B43",
      violet: "#273376",
      orange: "#1254A8",
      accent: "#063572",
      brandLogo: "#063572",
      ctaBg: "#1254A8",
      ctaHoverBg: "#063572",
      greetingHighlight: "#273376",
      background: "#F5F7FA",
      surfaceTint: "#EEF3FA",
      paper: "#FFFFFF",
      lavender: "#B8C7E0",
      lavenderAlt: "#D4DFEE",
      neutralSurface: "#EEF2F7",
      neutral: "#666666",
      neutralAlt: "#767676",
      text: "#3A3B3D",
      textSecondary: "#555555",
      focus: "#063572",
      onDark: "#FFFFFF",
      danger: "#D32F2F",
      positive: "#15803D",
      positiveBright: "#22C55E",
      white: "#FFFFFF",
      black: "#000000",
      logoSurface: "#FFFFFF",
      calendarBlue: "#063572",
      calendarSelectedBlue: "#031B43",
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
  "bovem-capital": {
    id: "bovem-capital",
    fontFamily:
      'var(--font-hanken-grotesk), "Hanken Grotesk", var(--font-cormorant-garamond), Georgia, sans-serif',
    logo: {
      src: "/brands/bovem-capital-isotipo.png",
      alt: "Bovem Capital",
      width: 30,
      height: 25,
      appName: "Bovem Capital",
      full: {
        src: "/brands/bovem-capital-isotipo.png",
        width: 120,
        height: 100,
      },
    },
    color: {
      navy: "#14100F",
      availableCard: "#8B1A2B",
      primary: "#C41E2E",
      installmentsPrimary: "#C41E2E",
      brandDeep: "#14100F",
      violet: "#8B1A2B",
      orange: "#C41E2E",
      accent: "#E0303E",
      brandLogo: "#E0303E",
      ctaBg: "#C41E2E",
      ctaHoverBg: "#8B1A2B",
      greetingHighlight: "#C41E2E",
      background: "#F3F0EE",
      surfaceTint: "#F9F6F4",
      paper: "#FFFFFF",
      lavender: "#E6C2C6",
      lavenderAlt: "#F2DADF",
      neutralSurface: "#EBE6E3",
      neutral: "#5D5250",
      neutralAlt: "#B9AEAB",
      text: "#1C1514",
      textSecondary: "#5D5250",
      focus: "#C41E2E",
      onDark: "#FFFFFF",
      danger: "#B91C1C",
      positive: "#15803D",
      positiveBright: "#22C55E",
      white: "#FFFFFF",
      black: "#14100F",
      logoSurface: "#FFFFFF",
      calendarBlue: "#C41E2E",
      calendarSelectedBlue: "#8B1A2B",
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
  vivca: {
    id: "vivca",
    fontFamily: 'var(--font-poppins), "Poppins", Arial, Helvetica, sans-serif',
    logo: {
      src: "/brands/vivca-logo.png",
      alt: "VIVCA",
      width: 32,
      height: 32,
      appName: "VIVCA",
      full: {
        src: "/brands/vivca-logo.png",
        width: 137,
        height: 137,
      },
    },
    color: {
      navy: "#163353",
      availableCard: "#163353",
      primary: "#00ACC1",
      installmentsPrimary: "#00ACC1",
      brandDeep: "#163353",
      violet: "#007C8C",
      orange: "#00ACC1",
      accent: "#00ACC1",
      brandLogo: "#00ACC1",
      ctaBg: "#00ACC1",
      ctaHoverBg: "#0097A7",
      greetingHighlight: "#007C8C",
      background: "#F5F7FA",
      surfaceTint: "#F0FAFB",
      paper: "#FFFFFF",
      lavender: "#A8DDE3",
      lavenderAlt: "#D4EFF2",
      neutralSurface: "#EEF5F6",
      neutral: "#6C757D",
      neutralAlt: "#6C757D",
      text: "#212529",
      textSecondary: "#6C757D",
      focus: "#00ACC1",
      onPrimary: "#212529",
      onDark: "#FFFFFF",
      danger: "#D32F2F",
      positive: "#28A745",
      positiveBright: "#28A745",
      white: "#FFFFFF",
      black: "#000000",
      logoSurface: "#FFFFFF",
      calendarBlue: "#00ACC1",
      calendarSelectedBlue: "#163353",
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
