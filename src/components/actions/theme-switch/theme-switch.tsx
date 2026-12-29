"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useEffect, useState } from "react";
import { ContrastIcon, EclipseIcon, Moon02Icon, MoonEclipseIcon, MoonStarIcon, MoonsetIcon, Sun03Icon, SunriseIcon } from "@hugeicons/core-free-icons";
import { iconSize } from "../../../design-system/tokens/tokens";
import { Icon as Glyph } from "../../../utilities/arc/icons";
import { Button } from "../button/button";
import styles from "./theme-switch.module.css";

export { runThemeTransition } from "./theme-switch-transition";

export type ThemeSwitchVariant = "reveal" | "eclipse" | "split" | "rise";
export type Theme = "light" | "dark";

export interface ThemeSwitchProps {
  theme: Theme;
  variant?: ThemeSwitchVariant;
  /** Called with the next theme. Wrap the update in `runThemeTransition(update, variant, trigger)` for the matching page transition. */
  onThemeChange: (next: Theme, variant: ThemeSwitchVariant, trigger: HTMLElement) => void;
  /** Accessible name. Defaults to "Switch to dark mode" or "Switch to light mode". */
  label?: string;
  /** Visible text beside the icon. Ignored when `iconOnly` is set. */
  text?: string;
  iconOnly?: boolean;
  /** Button height. */
  size?: "sm" | "md" | "lg";
}

/** A stored preference usually reaches the theme prop just after hydration. That correction swaps the icon in place;
 *  only changes after the first painted frames animate, so a page that loads in dark mode never spins its switches. */
function useSettled() {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => setSettled(true)); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, []);
  return settled;
}

const faces = {
  reveal: [Sun03Icon, Moon02Icon],
  eclipse: [EclipseIcon, MoonEclipseIcon],
  split: [ContrastIcon, MoonStarIcon],
  rise: [SunriseIcon, MoonsetIcon],
} as const;

/** Switches between light and dark. The icon trades faces in the direction of the page transition it names. */
export function ThemeSwitch({ theme, variant = "reveal", onThemeChange, label, text = "Switch theme", iconOnly = false, size = "md" }: ThemeSwitchProps) {
  const settled = useSettled();
  const [Sun, Moon] = faces[variant];
  const next = theme === "light" ? "dark" : "light";
  const classes = [styles.themeSwitch, styles[variant], iconOnly ? "" : styles.labelled, settled ? styles.settled : ""].filter(Boolean).join(" ");

  return (
    <Button
      type="button"
      size={size}
      variant="secondary"
      iconOnly={iconOnly}
      className={classes}
      data-mode={theme}
      // A visible text is the name, so speech control users can say what they read; the pressed state carries the mode.
      aria-label={label ?? (iconOnly ? `Switch to ${next} mode` : undefined)}
      aria-pressed={theme === "dark"}
      onClick={event => onThemeChange(next, variant, event.currentTarget)}
    >
      <span className={styles.iconWrap}>
        <span className={styles.sun}><Glyph icon={Sun} size={iconSize.lg} /></span>
        <span className={styles.moon}><Glyph icon={Moon} size={iconSize.lg} /></span>
      </span>
      {!iconOnly && <span className={styles.label}>{text}</span>}
    </Button>
  );
}

export default ThemeSwitch;
