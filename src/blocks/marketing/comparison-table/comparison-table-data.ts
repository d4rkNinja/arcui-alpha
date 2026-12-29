// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.
/** Sample comparison for the comparison table. Competitor names are generic categories, not real products. */

/** true is included, false is not, "partial" is limited, and a string prints as text (a limit, a price). */
export type ComparisonValue = boolean | "partial" | string | { value: boolean | "partial" | string; note?: string };

export type ComparisonColumn = {
  id: string;
  name: string;
  /** A short line under the name, such as a price. */
  caption?: string;
  /** Your product. It gets the tinted band and stays visible on phones. */
  highlight?: boolean;
};

export type ComparisonRow = {
  id: string;
  feature: string;
  /** Secondary text under the feature name. */
  hint?: string;
  values: Record<string, ComparisonValue>;
};

export type ComparisonSection = { id: string; title: string; rows: ComparisonRow[] };

export const comparisonColumns: ComparisonColumn[] = [
  { id: "tallyhouse", name: "Tallyhouse", caption: "$49 a month", highlight: true },
  { id: "suite", name: "Billing suite", caption: "$199 a month" },
  { id: "scripts", name: "In-house scripts", caption: "Your time" },
  { id: "sheets", name: "Spreadsheets", caption: "Free" },
];

export const comparisonSections: ComparisonSection[] = [
  {
    id: "metering", title: "Metering", rows: [
      { id: "events", feature: "Events a month", values: { tallyhouse: "10 million", suite: "1 million", scripts: "As built", sheets: "Manual" } },
      { id: "live", feature: "Live usage totals", values: { tallyhouse: true, suite: { value: "partial", note: "Hourly" }, scripts: { value: "partial", note: "Nightly" }, sheets: false } },
      { id: "dedupe", feature: "Duplicate handling", hint: "Retries are counted once", values: { tallyhouse: true, suite: true, scripts: { value: "partial", note: "If you build it" }, sheets: false } },
      { id: "backfill", feature: "Backfill past usage", values: { tallyhouse: true, suite: false, scripts: { value: "partial", note: "One-off jobs" }, sheets: true } },
    ],
  },
  {
    id: "invoicing", title: "Invoicing", rows: [
      { id: "overage", feature: "Overage charges", values: { tallyhouse: true, suite: true, scripts: true, sheets: { value: "partial", note: "By hand" } } },
      { id: "proration", feature: "Proration", hint: "Split when a plan changes", values: { tallyhouse: true, suite: true, scripts: false, sheets: false } },
      { id: "preview", feature: "Invoice previews", values: { tallyhouse: true, suite: true, scripts: false, sheets: false } },
      { id: "export", feature: "CSV export", values: { tallyhouse: true, suite: true, scripts: true, sheets: true } },
    ],
  },
  {
    id: "controls", title: "Controls", rows: [
      { id: "alerts", feature: "Spend alerts", values: { tallyhouse: true, suite: { value: "partial", note: "Paid add-on" }, scripts: false, sheets: false } },
      { id: "limits", feature: "Hard usage limits", values: { tallyhouse: true, suite: false, scripts: { value: "partial", note: "Per service" }, sheets: false } },
      { id: "api", feature: "Public API", values: { tallyhouse: true, suite: true, scripts: false, sheets: true } },
    ],
  },
  {
    id: "security", title: "Security", rows: [
      { id: "sso", feature: "SAML single sign-on", values: { tallyhouse: true, suite: { value: "partial", note: "Enterprise plan" }, scripts: false, sheets: false } },
      { id: "audit", feature: "Audit log", values: { tallyhouse: true, suite: true, scripts: false, sheets: false } },
    ],
  },
];
