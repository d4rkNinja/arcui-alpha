"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useEffect, useState } from "react";
import { ContrastIcon, EclipseIcon, Moon02Icon, MoonEclipseIcon, MoonStarIcon, MoonsetIcon, Sun03Icon, SunriseIcon } from "@hugeicons/core-free-icons";
import { ElasticIndicator } from "../../../design-system/motion/indicator";
import { iconSize } from "../../../design-system/tokens/tokens";
import { Icon as Glyph } from "../../../utilities/arc/icons";
import { Button } from "../button/button";
import styles from "./theme-switch.module.css";

export type ThemeSwitchVariant = "reveal" | "eclipse" | "split" | "rise";
export type Theme = "light" | "dark";

export interface ThemeSwitchProps {
  theme: Theme;
  variant?: ThemeSwitchVariant;
  onThemeChange: (next: Theme, variant: ThemeSwitchVariant, trigger: HTMLElement) => void;
  label?: string;
  iconOnly?: boolean;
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

/** Switches between light and dark. The labelled form shows both faces with a thumb that travels to the current one. */
export function ThemeSwitch({ theme, variant = "reveal", onThemeChange, label, iconOnly = false }: ThemeSwitchProps) {
  const settled = useSettled();
  const [Sun, Moon] = faces[variant];
  const next = theme === "light" ? "dark" : "light";
  const classes = [styles.themeSwitch, styles[variant], iconOnly ? styles.iconOnly : "", settled ? styles.settled : ""].filter(Boolean).join(" ");

  return (
    <Button
      type="button"
      size={iconOnly ? "md" : "sm"}
      variant="secondary"
      iconOnly={iconOnly}
      className={classes}
      data-mode={theme}
      aria-label={label ?? `Switch to ${next} mode`}
      aria-pressed={theme === "dark"}
      onClick={event => onThemeChange(next, variant, event.currentTarget)}
    >
      {iconOnly ? (
        <span className={styles.iconWrap}>
          <span className={styles.sun}><Glyph icon={Sun} /></span>
          <span className={styles.moon}><Glyph icon={Moon} /></span>
        </span>
      ) : (
        <>
          <span className={styles.track} aria-hidden="true">
            <ElasticIndicator selector="[data-active]" instant={!settled} className={styles.thumb} />
            <span className={styles.stop} data-active={theme === "light" || undefined}><span className={styles.sun}><Glyph icon={Sun} size={iconSize.sm} /></span></span>
            <span className={styles.stop} data-active={theme === "dark" || undefined}><span className={styles.moon}><Glyph icon={Moon} size={iconSize.sm} /></span></span>
          </span>
          <span className={styles.label}>Switch theme</span>
        </>
      )}
    </Button>
  );
}

export default ThemeSwitch;
