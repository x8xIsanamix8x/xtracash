"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ThemeProvider } from "@mui/material";
import { usePathname } from "next/navigation";

import {
  parseStoredCompanyBranding,
  type ActiveCompanyBranding,
} from "@/features/branding/contract";

import { brandThemes, type BrandId, type BrandThemeConfig } from "./brands";
import {
  parseStoredBrandId,
  resolvePreviewBrandOverride,
  resolvePreviewCompanyBranding,
} from "./brandResolution";
import { resolveBrandTheme } from "./companyPalette";
import { createAppTheme } from "./theme";

const BRAND_STORAGE_KEY = "impulsate:brand";
const PREVIEW_STORAGE_KEY = "impulsate:brand-preview";
const COMPANY_BRANDING_STORAGE_KEY = "impulsate:company-branding";
const PUBLIC_AUTH_ROUTES = new Set(["/", "/register", "/activate", "/recover-password"]);

export type BrandThemeContextValue = Readonly<{
  /** Marca de negocio (define tipografía y reglas como La Mundial TCP). */
  brandId: BrandId;
  /** Tema efectivo: la marca de negocio con la personalización de la empresa aplicada. */
  brand: BrandThemeConfig;
  /** Personalización activa de la empresa (color y/o logo propios), o null. */
  company: ActiveCompanyBranding | null;
  /** true solo con el aspecto original de Impúlsate (sin marca propia ni personalización de empresa). */
  isDefaultLook: boolean;
  isPreviewOverride: boolean;
  setBrandId: (brandId: BrandId) => void;
  setCompanyBranding: (company: ActiveCompanyBranding | null) => void;
  resetBrand: () => void;
}>;

const BrandThemeContext = createContext<BrandThemeContextValue | null>(null);

function safeReadStorage(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteStorage(storage: Storage, key: string, value: string | null) {
  try {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, value);
  } catch {
    // Ignore storage errors (private browsing / restricted context).
  }
}

export function BrandThemeProvider({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const [brandId, setBrandIdState] = useState<BrandId>("default");
  const [isPreviewOverride, setIsPreviewOverride] = useState(false);
  const [company, setCompanyState] = useState<ActiveCompanyBranding | null>(null);
  const [isCompanyPreview, setIsCompanyPreview] = useState(false);

  useEffect(() => {
    if (PUBLIC_AUTH_ROUTES.has(pathname)) {
      safeWriteStorage(window.localStorage, COMPANY_BRANDING_STORAGE_KEY, null);
      const frame = window.requestAnimationFrame(() => setCompanyState(null));
      return () => window.cancelAnimationFrame(frame);
    }

    const preview = resolvePreviewCompanyBranding(window.location.search);
    if (preview !== null) {
      const frame = window.requestAnimationFrame(() => {
        setIsCompanyPreview(preview !== "reset");
        setCompanyState(preview === "reset"
          ? parseStoredCompanyBranding(safeReadStorage(window.localStorage, COMPANY_BRANDING_STORAGE_KEY))
          : preview);
      });
      return () => window.cancelAnimationFrame(frame);
    }
    if (isCompanyPreview) return undefined;

    const stored = parseStoredCompanyBranding(safeReadStorage(window.localStorage, COMPANY_BRANDING_STORAGE_KEY));
    const frame = window.requestAnimationFrame(() => setCompanyState(stored));
    return () => window.cancelAnimationFrame(frame);
  }, [pathname, isCompanyPreview]);

  useEffect(() => {
    const queryOverride = resolvePreviewBrandOverride(window.location.search);

    if (queryOverride === "reset") {
      safeWriteStorage(window.sessionStorage, PREVIEW_STORAGE_KEY, null);
      const stored = parseStoredBrandId(safeReadStorage(window.localStorage, BRAND_STORAGE_KEY));
      const frame = window.requestAnimationFrame(() => {
        setIsPreviewOverride(false);
        setBrandIdState(stored);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (queryOverride !== null) {
      safeWriteStorage(window.sessionStorage, PREVIEW_STORAGE_KEY, queryOverride);
      const frame = window.requestAnimationFrame(() => {
        setIsPreviewOverride(true);
        setBrandIdState(queryOverride);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (process.env.NODE_ENV !== "production") {
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get("wallet") === "demo") {
        safeWriteStorage(window.sessionStorage, PREVIEW_STORAGE_KEY, null);
        const frame = window.requestAnimationFrame(() => {
          setIsPreviewOverride(false);
        });
        return () => window.cancelAnimationFrame(frame);
      }

      const sessionPreview = safeReadStorage(window.sessionStorage, PREVIEW_STORAGE_KEY);
      if (sessionPreview !== null) {
        const parsedSession = parseStoredBrandId(sessionPreview);
        const frame = window.requestAnimationFrame(() => {
          setIsPreviewOverride(true);
          setBrandIdState(parsedSession);
        });
        return () => window.cancelAnimationFrame(frame);
      }

      const envOverride = resolvePreviewBrandOverride("", process.env.NEXT_PUBLIC_BRAND_PREVIEW);
      if (envOverride !== null && envOverride !== "reset") {
        const frame = window.requestAnimationFrame(() => {
          setIsPreviewOverride(true);
          setBrandIdState(envOverride);
        });
        return () => window.cancelAnimationFrame(frame);
      }
    }

    if (PUBLIC_AUTH_ROUTES.has(pathname)) {
      safeWriteStorage(window.localStorage, BRAND_STORAGE_KEY, null);
      const frame = window.requestAnimationFrame(() => setBrandIdState("default"));
      return () => window.cancelAnimationFrame(frame);
    }

    const stored = parseStoredBrandId(safeReadStorage(window.localStorage, BRAND_STORAGE_KEY));
    if (stored !== "default") {
      const frame = window.requestAnimationFrame(() => setBrandIdState(stored));
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [pathname]);

  const brand = useMemo(() => resolveBrandTheme(brandId, company), [brandId, company]);
  const isDefaultLook = brandId === "default" && company === null;

  useEffect(() => {
    document.documentElement.dataset.brand = brandId;
    if (company) document.documentElement.dataset.companyBrand = company.empresaId;
    else delete document.documentElement.dataset.companyBrand;
    const fullMotionPreview = process.env.NODE_ENV !== "production"
      && new URLSearchParams(window.location.search).get("motion") === "full";
    document.documentElement.dataset.homeMotion = fullMotionPreview ? "full" : "system";
    document.body.style.fontFamily = brand.fontFamily;
    document.body.style.backgroundColor = brand.color.background;

    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = brand.color.brandDeep;
  }, [brand, brandId, company, pathname]);

  const setBrandId = useCallback(
    (nextBrandId: BrandId) => {
      safeWriteStorage(window.localStorage, BRAND_STORAGE_KEY, nextBrandId);
      if (isPreviewOverride) return;
      setBrandIdState(nextBrandId);
    },
    [isPreviewOverride],
  );

  const setCompanyBranding = useCallback(
    (nextCompany: ActiveCompanyBranding | null) => {
      safeWriteStorage(
        window.localStorage,
        COMPANY_BRANDING_STORAGE_KEY,
        nextCompany ? JSON.stringify(nextCompany) : null,
      );
      if (isCompanyPreview) return;
      setCompanyState(nextCompany);
    },
    [isCompanyPreview],
  );

  const resetBrand = useCallback(() => {
    safeWriteStorage(window.localStorage, BRAND_STORAGE_KEY, null);
    safeWriteStorage(window.localStorage, COMPANY_BRANDING_STORAGE_KEY, null);
    safeWriteStorage(window.sessionStorage, PREVIEW_STORAGE_KEY, null);
    setIsPreviewOverride(false);
    setIsCompanyPreview(false);
    setBrandIdState("default");
    setCompanyState(null);
  }, []);

  const muiTheme = useMemo(() => createAppTheme(brand), [brand]);

  const contextValue = useMemo<BrandThemeContextValue>(
    () => ({
      brandId,
      brand,
      company,
      isDefaultLook,
      isPreviewOverride,
      setBrandId,
      setCompanyBranding,
      resetBrand,
    }),
    [brandId, brand, company, isDefaultLook, isPreviewOverride, setBrandId, setCompanyBranding, resetBrand],
  );

  return (
    <BrandThemeContext.Provider value={contextValue}>
      <ThemeProvider theme={muiTheme}>{children}</ThemeProvider>
    </BrandThemeContext.Provider>
  );
}

export function useBrandTheme(): BrandThemeContextValue {
  const context = useContext(BrandThemeContext);
  if (context !== null) return context;

  return {
    brandId: "default",
    brand: brandThemes.default,
    company: null,
    isDefaultLook: true,
    isPreviewOverride: false,
    setBrandId: () => undefined,
    setCompanyBranding: () => undefined,
    resetBrand: () => undefined,
  };
}
