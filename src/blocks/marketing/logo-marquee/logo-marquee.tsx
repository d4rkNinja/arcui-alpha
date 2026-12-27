"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { iconSize } from "../../../design-system/tokens/tokens";
import { useId, useState } from "react";
import { PauseIcon as Pause, PlayIcon as Play } from "@hugeicons/core-free-icons";
import { Icon as Glyph } from "../../../utilities/arc/icons";
import { Button } from "../../../components/actions/button/button";
import styles from "./logo-marquee.module.css";

export interface LogoMarqueeBrand {
  name: string;
  /** Monochrome SVG, drawn as a mask in the text color. */
  icon: string;
  /** Single brand color for the mark in color tone. Leave out for brands whose mark is black or white. */
  color?: string;
  /** Full color SVG for multicolor marks, used in color tone instead of `icon`. */
  colorIcon?: string;
}

export type LogoMarqueeTone = "color" | "mono";

export interface LogoMarqueeProps {
  title?: string;
  description?: string;
  brands?: LogoMarqueeBrand[];
  /** `color` shows each mark in its official colors; `mono` draws every mark in the text color. */
  tone?: LogoMarqueeTone;
}

// Changed from upstream: fictional brands with locally generated marks replace remotely loaded third-party logos.
const mark = (path: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${path}"/></svg>`)}`;
const exampleBrands: LogoMarqueeBrand[] = [
  { name: "Northwind", icon: mark("M4 20V4l16 16V4h-3v9L7 3H4z") },
  { name: "Globex", icon: mark("M12 2a10 10 0 100 20 10 10 0 000-20zm0 4a6 6 0 110 12 6 6 0 010-12z") },
  { name: "Initech", icon: mark("M4 4h16v4H4zm6 4h4v12h-4z") },
  { name: "Umbrella", icon: mark("M2 13a10 10 0 0120 0zm9 0h2v6a3 3 0 01-6 0h2a1 1 0 002 0z") },
  { name: "Hooli", icon: mark("M12 2l10 18H2z") },
  { name: "Vandelay", icon: mark("M3 4h4l5 12 5-12h4l-7 16h-4z") },
  { name: "Stark", icon: mark("M14 2L4 14h6l-1 8 11-13h-7z") },
];

function BrandMark({ brand, tone }: { brand: LogoMarqueeBrand; tone: LogoMarqueeTone }) {
  if (tone === "color" && brand.colorIcon) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={styles.brandMark} src={brand.colorIcon} alt="" width={22} height={22} draggable={false} />;
  }
  return (
    <span
      className={styles.brandMark}
      style={{ maskImage: `url("${brand.icon}")`, WebkitMaskImage: `url("${brand.icon}")`, color: tone === "color" ? brand.color : undefined }}
      aria-hidden="true"
    />
  );
}

function BrandList({ brands, tone, duplicate = false }: { brands: LogoMarqueeBrand[]; tone: LogoMarqueeTone; duplicate?: boolean }) {
  return (
    <ul className={styles.brandList} aria-label={duplicate ? undefined : "Illustrative tool logos"} aria-hidden={duplicate || undefined}>
      {brands.map((brand, index) => (
        <li className={styles.brand} key={`${brand.name}-${index}`}>
          <BrandMark brand={brand} tone={tone} />
          <span className={styles.brandName}>{brand.name}</span>
        </li>
      ))}
    </ul>
  );
}

export function LogoMarquee({
  title = "Connected tools",
  description = "Design, discuss and ship with the apps you use every day.",
  brands = exampleBrands,
  tone = "color",
}: LogoMarqueeProps) {
  const titleId = useId();
  const [paused, setPaused] = useState(false);

  return (
    <section className={styles.section} data-tone={tone} aria-labelledby={titleId}>
      <div className={styles.intro}>
        <h2 id={titleId}>{title}</h2>
        <p>{description}</p>
      </div>

      <div className={styles.marquee} role="region" aria-label="Illustrative tool logos">
        <div className={`${styles.track}${paused ? ` ${styles.paused}` : ""}`}>
          <BrandList brands={brands} tone={tone} />
          <BrandList brands={brands} tone={tone} duplicate />
        </div>
      </div>

      <div className={styles.footer}>
        <Button
          variant="ghost"
          size="sm"
          className={styles.motionButton}
          aria-label={paused ? "Play logo motion" : "Pause logo motion"}
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? <><Glyph icon={Play} size={iconSize.md} />Play</> : <><Glyph icon={Pause} size={iconSize.md} />Pause</>}
        </Button>
        <span className={styles.motionStatus} aria-live="polite">
          {paused ? "Motion paused" : ""}
        </span>
      </div>
    </section>
  );
}

export default LogoMarquee;
