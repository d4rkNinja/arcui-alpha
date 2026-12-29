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
// Brand colours come from the status and accent tokens, so both tones work in either theme.
const exampleBrands: LogoMarqueeBrand[] = [
  { name: "Ledgerline", color: "var(--accent)", icon: mark("M3 5h18v3H3zm0 5.5h12v3H3zM3 16h18v3H3z") },
  { name: "Parcelo", color: "var(--warning)", icon: mark("M12 2l9 5v10l-9 5-9-5V7zm0 3.4L7.2 8 12 10.7 16.8 8z") },
  { name: "Harbor CI", color: "var(--info)", icon: mark("M12 2a10 10 0 100 20 10 10 0 000-20zm0 4a6 6 0 110 12 6 6 0 010-12zm0 3.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z") },
  { name: "Quillbase", color: "var(--success)", icon: mark("M4 20C4 10 10 4 20 4c0 10-6 16-16 16zm3-3l8-8z") },
  { name: "Relayform", color: "var(--danger)", icon: mark("M3 4h8v8H3zm10 8h8v8h-8zM13 4h8l-8 8zM3 20l8-8v8z") },
  { name: "Cobalt Desk", color: "var(--info)", icon: mark("M12 2l10 10-10 10L2 12zm0 6l-4 4 4 4 4-4z") },
  { name: "Tandem Pay", color: "var(--accent)", icon: mark("M8 4a8 8 0 100 16 8 8 0 000-16zm8 0a8 8 0 00-2 .25 10 10 0 010 15.5A8 8 0 1016 4z") },
]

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
    <ul className={styles.brandList} aria-label={duplicate ? undefined : "Tool names"} aria-hidden={duplicate || undefined}>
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
  description = "Send usage events from the tools you already run.",
  brands = exampleBrands,
  tone = "color",
}: LogoMarqueeProps) {
  const titleId = useId();
  const [paused, setPaused] = useState(false);

  return (
    <section className={styles.section} data-tone={tone} aria-labelledby={titleId}>
      <div className={styles.intro}>
        <div className={styles.copy}>
          <h2 id={titleId}>{title}</h2>
          <p>{description}</p>
        </div>
        <Button
          iconOnly
          variant="ghost"
          size="sm"
          className={styles.motionButton}
          aria-label={paused ? "Play logo motion" : "Pause logo motion"}
          aria-pressed={paused}
          onClick={() => setPaused((value) => !value)}
        >
          <Glyph icon={paused ? Play : Pause} size={iconSize.md} />
        </Button>
        <span className={styles.motionStatus} aria-live="polite">{paused ? "Motion paused" : ""}</span>
      </div>

      <div className={styles.marquee} role="region" aria-label="Illustrative tool logos">
        <div className={`${styles.track}${paused ? ` ${styles.paused}` : ""}`}>
          <BrandList brands={brands} tone={tone} />
          <BrandList brands={brands} tone={tone} duplicate />
        </div>
      </div>
    </section>
  );
}

export default LogoMarquee;
