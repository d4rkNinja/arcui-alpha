"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { Button } from "../../../components/actions/button/button";
import { AnimatedCounter } from "../../../components/data-display/animated-counter/animated-counter";
import SegmentedControl from "../../../components/inputs/segmented-control/segmented-control";
import { Switch } from "../../../components/inputs/switch/switch";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { ElasticIndicator, GlideHighlight } from "../../../design-system/motion/indicator";
import { cx } from "../../../utilities/cx";
import styles from "./plan-comparison.module.css";

type Plan = "team" | "business";
type Billing = "monthly" | "yearly";
type Feature = { label: string; team: string; business: string; shared?: boolean };

const SHOWN_AT_FIRST = 5;
const planKeys = ["team", "business"] as const;
const plans: Record<Plan, { name: string; description: string; monthly: number; yearly: number }> = {
  team: { name: "Team", description: "For one product squad.", monthly: 18, yearly: 15 },
  business: { name: "Business", description: "For teams that share billing.", monthly: 36, yearly: 30 },
};
/** The yearly discount, from the prices themselves so the label can never disagree with them. */
const yearlySaving = Math.round(Math.max(...planKeys.map(key => 1 - plans[key].yearly / plans[key].monthly)) * 100);

const features: Feature[] = [
  { label: "API requests a month", team: "500,000", business: "5 million" },
  { label: "Environments", team: "2", business: "Unlimited" },
  { label: "Audit log history", team: "30 days", business: "1 year" },
  { label: "Single sign-on", team: "Not included", business: "Included" },
  { label: "Custom roles", team: "Not included", business: "Included" },
  { label: "Projects", team: "Unlimited", business: "Unlimited", shared: true },
  { label: "CSV export", team: "Included", business: "Included", shared: true },
  { label: "Support reply", team: "1 business day", business: "4 hours" },
];

function Value({ text }: { text: string }) {
  if (text === "Included") return <span className={styles.included}><Icon icon={Tick02Icon} />Included</span>;
  return <span className={text === "Not included" ? styles.unavailable : undefined}>{text}</span>;
}

export function PlanComparison() {
  const id = useId();
  const reduce = useReducedMotion();
  const [billing, setBilling] = useState<Billing>("monthly");
  const [expanded, setExpanded] = useState(false);
  const [differencesOnly, setDifferencesOnly] = useState(false);
  const [selected, setSelected] = useState<Plan | null>(null);
  const matching = differencesOnly ? features.filter(feature => !feature.shared) : features;
  const visible = expanded ? matching : matching.slice(0, SHOWN_AT_FIRST);

  return (
    <section className={styles.comparison} aria-labelledby={`${id}-title`}>
      <header className={styles.intro}>
        <div className={styles.heading}>
          <h2 id={`${id}-title`}>Compare plans</h2>
          <p>Prices per seat in US dollars.</p>
        </div>
        <div className={styles.billing}>
          <SegmentedControl label="Billing period" value={billing} onValueChange={value => setBilling(value as Billing)} options={[{ value: "monthly", label: "Monthly" }, { value: "yearly", label: "Yearly" }]} />
          <small>{billing === "yearly" ? `${yearlySaving}% less than monthly` : `Save ${yearlySaving}% with yearly`}</small>
        </div>
      </header>

      <div className={styles.table} role="table" aria-label="Team and Business plan comparison">
        <div className={styles.planHeader} role="row">
          <ElasticIndicator selector={'[data-selected="true"]'} instant={reduce} className={styles.selectedRing} />
          <div className={styles.featureHeader} role="columnheader" aria-label="Features">
            <Switch checked={differencesOnly} onCheckedChange={setDifferencesOnly} label="Differences only" />
          </div>
          {planKeys.map(key => {
            const plan = plans[key];
            const chosen = selected === key;
            return (
              <div key={key} className={styles.planCell} role="columnheader" aria-label={`${plan.name} plan`} data-selected={chosen}>
                <h3>{plan.name}</h3>
                <p className={styles.planDescription}>{plan.description}</p>
                <p className={styles.price}>
                  <span className={styles.priceValue} aria-live="polite" aria-atomic="true"><AnimatedCounter value={plan[billing]} prefix="$" /></span>
                  <span className={styles.pricePeriod}>per month</span>
                </p>
                <Button type="button" variant={(selected ?? "business") === key ? "primary" : "secondary"} className={styles.selectButton} aria-pressed={chosen} aria-label={chosen ? `${plan.name} selected` : `Select ${plan.name}`} onClick={() => setSelected(current => current === key ? null : key)}>
                  {chosen ? <><Icon icon={Tick02Icon} />Selected</> : <span>Select<span className={styles.planSuffix}> {plan.name}</span></span>}
                </Button>
              </div>
            );
          })}
        </div>

        <div id={`${id}-rows`} className={styles.rows} role="rowgroup">
          <GlideHighlight hover={`.${styles.featureRow}`} className={styles.rowGlide} />
          <AnimatePresence initial={false}>
            {visible.map(feature => (
              <motion.div key={feature.label} className={styles.collapse} role="presentation" initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0, transition: { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast } } }} transition={reduce ? { duration: 0 } : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] } }}>
                <div className={styles.featureRow} role="row">
                  <div className={styles.featureName} role="rowheader">{feature.label}</div>
                  {planKeys.map(key => (
                    <div key={key} className={cx(styles.featureValue, selected === key && styles.valueSelected)} role="cell">
                      <span className={styles.srOnly}>{plans[key].name}: </span><Value text={feature[key]} />
                    </div>
                  ))}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>

      {matching.length > SHOWN_AT_FIRST && (
        <div className={styles.more}>
          <Button variant="ghost" size="sm" aria-expanded={expanded} aria-controls={`${id}-rows`} onClick={() => setExpanded(value => !value)}>
            {expanded ? "Show fewer" : `Show all ${matching.length} features`}
            <motion.span className={styles.chevron} animate={{ rotate: expanded ? 180 : 0 }} transition={reduce ? { duration: 0 } : motionTokens.spring.snappy}><Icon icon={ArrowDown01Icon} /></motion.span>
          </Button>
        </div>
      )}
      <p className={styles.srOnly} role="status" aria-live="polite">{selected ? `${plans[selected].name} selected` : ""}</p>
    </section>
  );
}

export default PlanComparison;
