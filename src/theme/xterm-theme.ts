import type { ITheme } from "@xterm/xterm";

/**
 * xterm themes tuned to match the app palette. The 16 ANSI colors are a
 * cohesive, slightly desaturated set that reads well on the dark surface.
 */
export const xtermThemeDark: ITheme = {
  background: "#0b0d13",
  foreground: "#d7dae3",
  cursor: "#8f74ff",
  cursorAccent: "#0b0d13",
  selectionBackground: "rgba(124,92,255,0.30)",
  selectionForeground: "#ffffff",

  black: "#1b1e29",
  red: "#ff6b6b",
  green: "#5cd6a0",
  yellow: "#f5c451",
  blue: "#6aa6ff",
  magenta: "#c08cff",
  cyan: "#56d4dd",
  white: "#c7ccd9",

  brightBlack: "#4a4f60",
  brightRed: "#ff8585",
  brightGreen: "#7be3b6",
  brightYellow: "#ffd778",
  brightBlue: "#8fbcff",
  brightMagenta: "#d3a9ff",
  brightCyan: "#7ee6ee",
  brightWhite: "#f0f2f7",
};

export const xtermThemeLight: ITheme = {
  background: "#fbfbfd",
  foreground: "#1c2030",
  cursor: "#6a49f0",
  cursorAccent: "#fbfbfd",
  selectionBackground: "rgba(124,92,255,0.22)",
  selectionForeground: "#161a26",

  black: "#2a2f3a",
  red: "#d23b3b",
  green: "#1f9d63",
  yellow: "#b9821a",
  blue: "#2f6fe0",
  magenta: "#8a4cd6",
  cyan: "#1796a3",
  white: "#c9cdd8",

  brightBlack: "#6b7184",
  brightRed: "#e85555",
  brightGreen: "#2bb877",
  brightYellow: "#cf9420",
  brightBlue: "#4a86f0",
  brightMagenta: "#a566e6",
  brightCyan: "#1fadba",
  brightWhite: "#1c2030",
};

export type ThemeMode = "dark" | "light";

export function getXtermTheme(mode: ThemeMode): ITheme {
  return mode === "light" ? xtermThemeLight : xtermThemeDark;
}
