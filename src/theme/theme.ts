import { alpha, createTheme, darken } from "@mui/material/styles";

import { brandThemes, type BrandThemeConfig } from "./brands";

export function createAppTheme(brand: BrandThemeConfig = brandThemes.default) {
  return createTheme({
    palette: {
      mode: "light",
      primary: {
        main: brand.color.primary,
        contrastText: brand.color.onPrimary ?? brand.color.onDark,
      },
      secondary: {
        main: brand.color.brandDeep,
        contrastText: brand.color.onDark,
      },
      background: {
        default: brand.color.background,
        paper: brand.color.paper,
      },
      text: {
        primary: brand.color.text,
        secondary: brand.color.textSecondary,
      },
    },
    shape: brand.shape,
    typography: {
      fontFamily: brand.fontFamily,
      h3: {
        fontSize: "2rem",
        fontWeight: 700,
      },
    },
    components: {
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: ({ ownerState }) => ({
            minHeight: 48,
            textTransform: "none",
            "&:focus-visible": {
              outline: `3px solid ${brand.color.primary}`,
              outlineOffset: 2,
            },
            "&.Mui-disabled": {
              color: alpha(brand.color.text, 0.38),
            },
            ...(ownerState.variant === "contained" &&
              ownerState.color === "primary" && {
                "&:hover": {
                  backgroundColor: darken(brand.color.primary, 0.12),
                },
                "&:active": {
                  backgroundColor: darken(brand.color.primary, 0.2),
                },
                "&.Mui-disabled": {
                  backgroundColor: alpha(brand.color.text, 0.12),
                },
              }),
            ...(ownerState.variant === "outlined" &&
              ownerState.color === "primary" && {
                "&.Mui-disabled": {
                  borderColor: alpha(brand.color.text, 0.12),
                },
              }),
          }),
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            minHeight: 44,
            minWidth: 44,
            "&:hover": {
              backgroundColor: alpha(brand.color.primary, 0.08),
            },
            "&:active": {
              backgroundColor: alpha(brand.color.primary, 0.16),
            },
            "&:focus-visible": {
              outline: `3px solid ${brand.color.primary}`,
              outlineOffset: 2,
            },
            "&.Mui-disabled": {
              color: alpha(brand.color.text, 0.38),
            },
          },
        },
      },
      MuiBottomNavigationAction: {
        styleOverrides: {
          root: {
            color: brand.color.textSecondary,
            "&:hover": {
              backgroundColor: alpha(brand.color.primary, 0.08),
            },
            "&:active": {
              backgroundColor: alpha(brand.color.primary, 0.16),
            },
            "&:focus-visible": {
              outline: `3px solid ${brand.color.primary}`,
              outlineOffset: -3,
            },
            "&.Mui-selected": {
              color: brand.color.primary,
            },
            "&.Mui-disabled": {
              color: alpha(brand.color.text, 0.38),
            },
          },
        },
      },
    },
  });
}

export const theme = createAppTheme(brandThemes.default);
