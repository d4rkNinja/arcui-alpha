import { SecretManager } from './secret-manager'
import styles from './secret-manager.module.css'

/** Service keys with connected, rejected and unset rows. Sample data. */
export function SecretManagerDemo() {
  return (
    <div className={styles.demoScene}>
      <SecretManager footer="Checks are simulated and nothing is sent." />
    </div>
  )
}
