import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Calendar } from '../src/components/inputs/calendar/calendar'
import { Checkbox } from '../src/components/inputs/checkbox/checkbox'
import { Combobox } from '../src/components/inputs/combobox/combobox'
import { Input } from '../src/components/inputs/input/input'
import { MultiSelect } from '../src/components/inputs/multi-select/multi-select'
import { PrecisionRange } from '../src/components/inputs/precision-range/precision-range'
import { RadioCards } from '../src/components/inputs/radio-cards/radio-cards'
import { RadioGroup } from '../src/components/inputs/radio-group/radio-group'
import { SearchFieldDemo } from '../src/components/inputs/search-field/search-field-demo'
import { Select } from '../src/components/inputs/select/select'
import { SignaturePad } from '../src/components/inputs/signature-pad/signature-pad'
import { Slider } from '../src/components/inputs/slider/slider'
import { Switch } from '../src/components/inputs/switch/switch'
import { TimeWindow } from '../src/components/inputs/time-window/time-window'
import { ToggleGroupDemo } from '../src/components/inputs/toggle-group/toggle-group-demo'

afterEach(cleanup)

const long = 'A very long option label that would never fit on one line of a narrow field, with an unbroken_token_0123456789012345678901234567890123456789'

describe('inputs/switch', () => {
  it('links the save error to the switch and announces it', () => {
    const { rerender } = render(<Switch label="Usage report" />)
    expect(screen.queryByRole('alert')).toBeNull()
    rerender(<Switch label="Usage report" error="Could not save. Try again." />)
    const alert = screen.getByRole('alert')
    expect(screen.getByRole('switch').getAttribute('aria-describedby')).toContain(alert.id)
  })

  it('does not change while disabled', async () => {
    const onChange = vi.fn()
    render(<Switch label="Security alerts" disabled onCheckedChange={onChange} />)
    await userEvent.setup().click(screen.getByRole('switch'))
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('inputs/checkbox', () => {
  it('toggles from the keyboard and reports an error', async () => {
    const user = userEvent.setup()
    render(<Checkbox label="I agree" error="Accept to continue" />)
    const box = screen.getByRole('checkbox', { name: 'I agree' })
    box.focus()
    await user.keyboard(' ')
    expect(box.getAttribute('aria-checked')).toBe('true')
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('alert').textContent).toBe('Accept to continue')
  })
})

describe('inputs/radio-group', () => {
  const options = [{ value: 'a', label: 'Only me' }, { value: 'b', label: long }]
  it('keeps the validation message in a live region', () => {
    const { container, rerender } = render(<RadioGroup label="Access" value="a" onValueChange={() => {}} options={options} description="Changes apply at once." />)
    rerender(<RadioGroup label="Access" value="a" onValueChange={() => {}} options={options} description="Pick another choice." invalid />)
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toContain('Pick another choice.')
  })

  it('does not choose while disabled', async () => {
    const onChange = vi.fn()
    render(<RadioGroup label="Access" value="a" onValueChange={onChange} options={options} disabled />)
    await userEvent.setup().click(screen.getByRole('radio', { name: new RegExp('unbroken_token') }))
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('inputs/radio-cards', () => {
  it('draws one selection ring that follows the arrow keys and skips disabled cards', async () => {
    const user = userEvent.setup()
    const { container } = render(<RadioCards aria-label="Plan" defaultValue="a" options={[{ value: 'a', label: 'Hobby' }, { value: 'b', label: 'Dedicated', disabled: true }, { value: 'c', label: 'Growth' }]} />)
    screen.getByRole('radio', { name: 'Hobby' }).focus()
    await user.keyboard('{ArrowRight}')
    const growth = screen.getByRole('radio', { name: 'Growth' })
    expect(growth.getAttribute('aria-checked')).toBe('true')
    const rings = container.querySelectorAll('[class*="ring"]')
    expect(rings).toHaveLength(1)
    expect(growth.contains(rings[0])).toBe(true)
  })
})

describe('inputs/calendar', () => {
  it('changes month from the buttons and from Page Down, and announces the month', async () => {
    const user = userEvent.setup()
    render(<Calendar value={new Date(2027, 0, 13)} onChange={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getAllByText('February 2027').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    const day = await waitFor(() => screen.getByRole('gridcell', { name: /January 13/ }))
    day.focus()
    await user.keyboard('{PageDown}')
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toMatch(/February 13/))
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe('February 2027')
  })
})

describe('inputs/time-window', () => {
  it('gives the full preset length when the window starts at the first day', async () => {
    render(<TimeWindow defaultValue={[0, 29]} />)
    await userEvent.setup().click(screen.getByRole('button', { name: '90 days' }))
    await waitFor(() => expect(screen.getByText('Length').parentElement?.textContent).toContain('90 days'))
  })
})

describe('inputs/precision-range', () => {
  it('moves each grip from the keyboard and never crosses them', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<PrecisionRange onValueChange={onChange} />)
    const [low] = screen.getAllByRole('slider')
    low.focus()
    await user.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenLastCalledWith([24500, 48000])
    await user.keyboard('{End}')
    expect(onChange).toHaveBeenLastCalledWith([48000, 48000])
  })

  it('ignores keys while disabled', async () => {
    const onChange = vi.fn()
    render(<PrecisionRange disabled onValueChange={onChange} />)
    screen.getAllByRole('slider')[0].focus()
    await userEvent.setup().keyboard('{ArrowRight}')
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('inputs/select', () => {
  it('says so when there are no options', async () => {
    const user = userEvent.setup()
    render(<Select label="Team" options={[]} />)
    screen.getByRole('combobox').focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByText('No options')).toBeTruthy()
  })

  it('links its error and does not open while disabled', async () => {
    render(<Select label="Role" options={[{ value: 'a', label: long }]} error="Choose a role" disabled />)
    const trigger = screen.getByRole('combobox')
    expect(trigger.getAttribute('aria-invalid')).toBe('true')
    await userEvent.setup().click(trigger)
    expect(screen.queryByRole('option')).toBeNull()
  })
})

describe('inputs/multi-select', () => {
  it('says so when there are no options', async () => {
    render(<MultiSelect label="Events" options={[]} />)
    await userEvent.setup().click(screen.getByRole('combobox'))
    expect(screen.getByText('No options')).toBeTruthy()
  })

  it('selects a long option from the keyboard', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<MultiSelect label="Events" options={[{ value: 'a', label: long }]} onValueChange={onChange} />)
    screen.getByRole('combobox').focus()
    await user.keyboard('{Enter}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith(['a'])
  })
})

describe('inputs/combobox', () => {
  it('shows the empty message when nothing matches', async () => {
    const user = userEvent.setup()
    render(<Combobox label="Assignee" options={[]} emptyMessage="Nobody found" />)
    await user.click(screen.getByRole('combobox'))
    await user.keyboard('zz')
    expect(screen.getAllByText('Nobody found').length).toBeGreaterThan(0)
  })
})

describe('inputs/input', () => {
  it('keeps a read-only value and offers no clear button', async () => {
    const user = userEvent.setup()
    render(<Input label="API key" defaultValue={long} readOnly clearable />)
    const field = screen.getByRole('textbox') as HTMLInputElement
    await user.type(field, 'x')
    expect(field.value).toBe(long)
    expect(screen.queryByRole('button', { name: /Clear/ })).toBeNull()
  })
})

describe('inputs/signature-pad', () => {
  it('offers no downloads until there is ink', () => {
    render(<SignaturePad signer="Priya Nair" />)
    expect(screen.queryByRole('button', { name: /Download/ })).toBeNull()
  })
})

describe('inputs/toggle-group', () => {
  it('applies the pressed style to the sample text', async () => {
    const user = userEvent.setup()
    render(<ToggleGroupDemo />)
    await user.click(screen.getByRole('button', { name: 'Italic' }))
    await user.click(screen.getByRole('radio', { name: 'Align center' }))
    const text = screen.getByText(/Invoices now export/)
    expect(text.hasAttribute('data-italic')).toBe(true)
    expect(text.getAttribute('data-align')).toBe('center')
  })
})

describe('inputs/search-field', () => {
  it('filters the sample list and recovers from no matches', async () => {
    const user = userEvent.setup()
    render(<SearchFieldDemo />)
    await user.type(screen.getByRole('searchbox'), 'zzz')
    await screen.findByText(/No project matches/)
    await user.click(screen.getAllByRole('button', { name: 'Clear search' }).at(-1)!)
    await screen.findByText('Release notes')
  })
})

function Controlled() {
  const [value, setValue] = useState('a')
  return <RadioGroup label="Access" value={value} onValueChange={setValue} options={[{ value: 'a', label: 'Only me' }, { value: 'b', label: 'Team' }]} />
}

describe('inputs/radio-group keyboard', () => {
  it('moves the choice with arrow keys', async () => {
    const user = userEvent.setup()
    render(<Controlled />)
    screen.getByRole('radio', { name: 'Only me' }).focus()
    await user.keyboard('{ArrowDown}')
    expect((screen.getByRole('radio', { name: 'Team' }) as HTMLInputElement).checked).toBe(true)
  })
})

describe('inputs/slider', () => {
  it('shows no bubble over a visible value, and reserves room when the bubble is the only readout', () => {
    const { container, rerender } = render(<Slider label="Volume" defaultValue={40} />)
    const root = () => container.firstElementChild as HTMLElement
    expect(root().hasAttribute('data-bubble')).toBe(false)
    rerender(<Slider label="Volume" defaultValue={40} showValue={false} />)
    expect(root().hasAttribute('data-bubble')).toBe(true)
  })
})
