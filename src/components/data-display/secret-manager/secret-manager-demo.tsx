import { KeyRound } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { SecretManager } from './secret-manager'
import styles from './secret-manager.module.css'

/** Integration settings for the wildlife centre, with connected, rejected and empty key states in one small panel. */
export function SecretManagerDemo() {
  return (
    <div className={styles.demoScene}>
      <div className={styles.demoBar}>
        <span className={styles.demoIcon} aria-hidden="true"><KeyRound size={iconSize.md} /></span>
        <span className={styles.demoTitle}>
          <strong>Release operations</strong>
          <span>Integration settings</span>
        </span>
        <span className={styles.demoSample}>Sample keys</span>
      </div>
      <SecretManager
        providers={['tideline', 'larkpost', 'sedgepay']}
        title="Connected services"
        description="Keys for release day operations"
        footer="Sample keys only. Checks are simulated and nothing is sent."
      />
      <p className={styles.demoNote}>Reveal, copy, rotate or remove a key. Add key opens the Sedgepay form with a sample fill.</p>
    </div>
  )
}
