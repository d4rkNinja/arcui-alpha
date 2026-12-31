'use client'
import { useState } from 'react'
import { Avatar } from '../../data-display/avatar/avatar'
import SegmentedControl from '../segmented-control/segmented-control'
import { Combobox, type ComboboxOption } from './combobox'
import styles from './combobox-demo.module.css'

const person = (name: string, description: string, disabled?: boolean): ComboboxOption => ({ value: name, label: name, description, disabled, icon: <Avatar name={name} size="sm" aria-hidden="true" /> })
const teammates = [
  person('Priya Raman', 'Support lead'),
  person('Kofi Mensah', 'Billing engineer'),
  person('Hana Sato', 'Product designer'),
  person('Noah Lindqvist', 'On leave until Monday', true),
  person('Lena Fischer', 'Platform engineer'),
]
const states = ['Ready', 'Loading', 'Error', 'Read only', 'Disabled']

/** Assigning a ticket, with every field state one click away. */
export function ComboboxDemo() {
  const [people, setPeople] = useState(teammates)
  const [value, setValue] = useState('Priya Raman')
  const [state, setState] = useState('Ready')
  const invite = (name: string) => {
    setPeople((list) => [...list, person(name, 'Invited')])
    return name
  }

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <div className={styles.head}>
          <h2 className={styles.title}>Duplicate invoice emails</h2>
          <p className={styles.note}>T-482, opened 12 minutes ago</p>
        </div>
        <Combobox label="Assignee" options={people} value={value} onValueChange={(next) => { setValue(next); if (state === 'Error') setState('Ready') }} onCreate={invite} createLabel={(name) => `Invite "${name}"`}
          description={value ? `${value.split(' ')[0]} is notified of new replies.` : 'Nobody is assigned.'} loading={state === 'Loading'} disabled={state === 'Disabled'} readOnly={state === 'Read only'}
          error={state === 'Error' ? 'Could not assign the ticket. Pick a person to try again.' : undefined} />
      </div>
      <SegmentedControl label="Field state" value={state} onValueChange={setState} options={states.map((value) => ({ value, label: value }))} />
      <p className={styles.note}>Sample people. No email is sent.</p>
    </div>
  )
}
