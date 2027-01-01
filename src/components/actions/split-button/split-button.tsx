"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import type { CSSProperties, ReactNode } from "react";
import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import { Icon } from "../../../utilities/arc/icons";
import { Button, type ButtonSize, type ButtonStatus } from "../button/button";
import styles from "./split-button.module.css";

export interface SplitButtonAction {
  label: string; onSelect?: () => void; disabled?: boolean; destructive?: boolean; icon?: ReactNode;
  /** A second, quieter line saying what the choice does. */
  description?: string;
  /** Key hint shown at the end of the row. Binding the key is the caller's job. */
  shortcut?: string;
}
export interface SplitButtonProps {
  label: string; actions: SplitButtonAction[]; onClick?: () => void; disabled?: boolean; icon?: ReactNode;
  variant?: "primary" | "secondary" | "soft";
  size?: ButtonSize;
  /** Outcome of the primary action. The main half morphs its label; the chevron stays put. */
  status?: ButtonStatus;
  /** Label shown beside the spinner while status is "loading", such as "Publishing". */
  loadingLabel?: ReactNode;
  /** Label shown while status is "success". */
  successLabel?: ReactNode;
  /** Label shown while status is "error". */
  errorLabel?: ReactNode;
}

/** One default action with its alternatives one press away, joined into a single control. */
export function SplitButton({ label, actions, onClick, disabled, icon, variant = "primary", size = "md", status, loadingLabel, successLabel, errorLabel }: SplitButtonProps) {
  return <DropdownPrimitive.Root>
    <div className={[styles.group, styles[variant]].join(" ")} role="group" aria-label={label}>
      <Button type="button" variant={variant} size={size} className={styles.primaryHalf} onClick={onClick} disabled={disabled} status={status} loadingLabel={loadingLabel} successLabel={successLabel} errorLabel={errorLabel}>
        {icon}{label}
      </Button>
      <DropdownPrimitive.Trigger asChild disabled={disabled}>
        <Button iconOnly type="button" variant={variant} size={size} className={styles.trigger} aria-label={`${label} more actions`}>
          <Icon icon={ArrowDown01Icon} className={styles.chevron} />
        </Button>
      </DropdownPrimitive.Trigger>
    </div>
    <DropdownPrimitive.Portal><DropdownPrimitive.Content className={styles.menu} sideOffset={6} align="end" collisionPadding={12} loop>
      <GlideHighlight className={styles.highlight} />
      {actions.map((action, index) => <DropdownPrimitive.Item key={action.label} style={{ "--item-index": Math.min(index, 6) } as CSSProperties} className={[styles.item, action.destructive ? styles.destructive : ""].filter(Boolean).join(" ")} data-tone={action.destructive ? "danger" : undefined} disabled={action.disabled} onSelect={action.onSelect} textValue={action.label}>
        {action.icon ? <span className={styles.icon} aria-hidden="true">{action.icon}</span> : null}
        <span className={styles.text}>{action.label}{action.description && <span className={styles.description}>{action.description}</span>}</span>
        {action.shortcut && <kbd className={styles.shortcut} aria-hidden="true">{action.shortcut}</kbd>}
      </DropdownPrimitive.Item>)}
    </DropdownPrimitive.Content></DropdownPrimitive.Portal>
  </DropdownPrimitive.Root>;
}

export default SplitButton;
