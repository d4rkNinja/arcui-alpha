// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.
import { v2Avatar } from "../../../utilities/arc/v2-avatars";

export interface CtaAction {
  label: string;
  /** Renders a link. */
  href?: string;
  onClick?: () => void;
  /** With no href or onClick, the button confirms in place with this label, which suits previews. */
  confirmedLabel?: string;
}

export const ctaCopy = {
  centered: {
    title: "Send your first usage event",
    description: "Connect one API key and preview the invoice it creates.",
    primary: { label: "Start free trial", confirmedLabel: "Trial started" },
    secondary: { label: "Talk to sales", confirmedLabel: "We'll email you" },
    note: "Every new workspace starts with sample data",
  },
  split: {
    title: "Bring billing into one place",
    description: "Connect your events, set prices and send invoices from one workspace.",
    primary: { label: "Create a workspace", confirmedLabel: "Workspace created" },
    secondary: { label: "Book a demo", confirmedLabel: "Demo requested" },
    points: ["CSV and API imports", "Spend alerts and usage limits", "Audit log for price changes"],
  },
  banner: {
    title: "Spend alerts are here",
    description: "Tell customers before they reach their limit.",
    primary: { label: "See how it works", confirmedLabel: "Opened" },
  },
} satisfies Record<string, { title: string; description: string; primary: CtaAction; secondary?: CtaAction; note?: string; points?: string[] }>;

/** Faces for the social proof line in the centered variant. */
export const ctaFaces = (["priya-nair", "daniel-okafor", "lena-fischer", "mateo-rivera"]).map(id => v2Avatar(id));

/** Sample content for the split variant's setup card. */
export const ctaSetup = {
  workspace: "Tallyhouse",
  steps: ["Create workspace", "Connect your first meter", "Invite 4 teammates"],
  faces: (["mei-tanaka", "priya-nair", "mateo-rivera", "lena-fischer"]).map(id => v2Avatar(id)),
};
