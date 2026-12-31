import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BillingToggle } from '../src/components/inputs/billing-toggle/billing-toggle'
import { Checkbox } from '../src/components/inputs/checkbox/checkbox'
import { InlineEdit } from '../src/components/inputs/inline-edit/inline-edit'
import { QuantityStepperDemo } from '../src/components/inputs/quantity-stepper/quantity-stepper'
import { RangeHistogramSlider } from '../src/components/inputs/range-histogram-slider/range-histogram-slider'
import { VirtualKeyboard } from '../src/components/inputs/virtual-keyboard/virtual-keyboard'
import { VoiceInput } from '../src/components/inputs/voice-input/voice-input'
import { ColorPicker } from '../src/components/inputs/color-picker/color-picker'
import { ExpandingSearch } from '../src/components/inputs/expanding-search/expanding-search'
import { TimePicker } from '../src/components/inputs/time-picker/time-picker'
import { DateReel } from '../src/components/inputs/wheel-picker/wheel-picker'
import { CodeEditor } from '../src/components/inputs/code-editor/code-editor'
import { FileDropzone } from '../src/components/inputs/file-dropzone/file-dropzone'
import { UploadQueue } from '../src/components/inputs/upload-queue/upload-queue'
import { Combobox } from '../src/components/inputs/combobox/combobox'
import { MentionInput } from '../src/components/inputs/mention-input/mention-input'
import { PasswordStrength } from '../src/components/inputs/password-strength/password-strength'
import { ShortcutRecorder } from '../src/components/inputs/shortcut-recorder/shortcut-recorder'
import { TagInput } from '../src/components/inputs/tag-input/tag-input'
import { ChipGroup } from '../src/components/inputs/chip-group/chip-group'
import { NumberField } from '../src/components/inputs/number-field/number-field'
import { Rating } from '../src/components/inputs/rating/rating'
import SegmentedControl from '../src/components/inputs/segmented-control/segmented-control'
import { FormField } from '../src/components/inputs/form-field/form-field'
import { Input } from '../src/components/inputs/input/input'
import { PasswordField } from '../src/components/inputs/password-field/password-field'
import { SearchField } from '../src/components/inputs/search-field/search-field'
import { Textarea } from '../src/components/inputs/textarea/textarea'

afterEach(cleanup)

describe('inputs/checkbox', () => {
  it('keeps a read-only value through click, label and Space', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    render(<Checkbox label="Account details" checked readOnly onCheckedChange={change} />)
    const box = screen.getByRole('checkbox', { name: 'Account details' })
    expect(box.getAttribute('aria-readonly')).toBe('true')
    await user.click(box)
    await user.click(screen.getByText('Account details'))
    box.focus()
    await user.keyboard(' ')
    expect(change).not.toHaveBeenCalled()
    expect(box.getAttribute('aria-checked')).toBe('true')
  })
})

describe('inputs/input', () => {
  it('reports itself busy while checking and offers no clear button when read-only', () => {
    const { unmount } = render(<Input label="Address" defaultValue="northwind" clearable loading />)
    expect(screen.getByRole('textbox').getAttribute('aria-busy')).toBe('true')
    unmount()
    render(<Input label="Address" defaultValue="northwind" clearable readOnly />)
    expect(screen.queryByRole('button', { name: 'Clear value' })).toBeNull()
  })
})

describe('inputs/textarea', () => {
  it('counts against the limit', async () => {
    const user = userEvent.setup()
    render(<Textarea label="Note" showCount maxLength={10} />)
    await user.type(screen.getByRole('textbox'), 'abcdefghijkl')
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('abcdefghij')
    expect(screen.getByText('10 of 10 characters')).toBeTruthy()
  })
})

describe('inputs/password-field', () => {
  it('disables the reveal button with the field', () => {
    render(<PasswordField label="Password" disabled />)
    expect((screen.getByRole('button', { name: 'Show password' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('inputs/form-field', () => {
  it('says what to do once the soft limit is passed', async () => {
    const user = userEvent.setup()
    render(<FormField label="Bio" maxLength={4} hint="Shown to your team"><textarea /></FormField>)
    await user.type(screen.getByRole('textbox'), 'abcdef')
    expect(screen.getByText('Shorten this to 4 characters')).toBeTruthy()
    expect(screen.getByRole('textbox').getAttribute('aria-invalid')).toBe('true')
  })
})

describe('inputs/search-field', () => {
  it('keeps its name when the label is hidden', () => {
    render(<SearchField label="Search members" hideLabel value="" onValueChange={() => {}} />)
    expect(screen.getByRole('searchbox', { name: 'Search members' })).toBeTruthy()
  })
})

describe('inputs/chip-group', () => {
  it('skips disabled chips with the arrow keys and shows an empty message', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    const options = [{ value: 'a', label: 'Bug' }, { value: 'b', label: 'Security', disabled: true }, { value: 'c', label: 'API' }]
    const { unmount } = render(<ChipGroup label="Labels" options={options} value={[]} onValueChange={change} />)
    await user.tab()
    await user.keyboard('{ArrowRight}')
    expect(document.activeElement?.textContent).toContain('API')
    await user.click(screen.getByRole('button', { name: 'Security' }))
    expect(change).not.toHaveBeenCalled()
    unmount()
    render(<ChipGroup label="Labels" options={[]} value={[]} onValueChange={change} />)
    expect(screen.getByText('Nothing to filter by yet')).toBeTruthy()
  })
})

describe('inputs/billing-toggle', () => {
  it('steps over a disabled period', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    const options = [{ value: 'm', label: 'Monthly' }, { value: 'q', label: 'Quarterly', disabled: true }, { value: 'y', label: 'Yearly' }]
    render(<BillingToggle value="m" onValueChange={change} options={options} />)
    await user.tab()
    await user.keyboard('{ArrowRight}')
    expect(change).toHaveBeenLastCalledWith('y')
  })
})

describe('inputs/segmented-control', () => {
  it('holds its value while disabled', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    render(<SegmentedControl label="View" disabled value="a" onValueChange={change} options={[{ value: 'a', label: 'Tasks' }, { value: 'b', label: 'Docs' }]} />)
    await user.click(screen.getByRole('button', { name: 'Docs' }))
    expect(change).not.toHaveBeenCalled()
  })
})

describe('inputs/rating', () => {
  it('marks the group invalid and announces the message', () => {
    render(<Rating label="Support" error="Choose a rating before sending" />)
    expect(screen.getByRole('radiogroup').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('alert').textContent).toBe('Choose a rating before sending')
  })
})

describe('inputs/number-field', () => {
  it('holds a read-only value against keys and buttons, and links an error', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    render(<NumberField label="Storage" value={100} onValueChange={change} readOnly error="Over your plan" />)
    const input = screen.getByRole('spinbutton') as HTMLInputElement
    input.focus()
    await user.keyboard('{ArrowUp}{End}5')
    expect(change).not.toHaveBeenCalled()
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect((screen.getByRole('button', { name: 'Increase Storage' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
describe('inputs/tag-input', () => {
  it('offers no way to change a read-only or disabled list', () => {
    const { rerender } = render(<TagInput label="Owners" value={['a@b.co']} suggestions={['c@d.co']} readOnly />)
    expect(screen.queryByRole('button')).toBeNull()
    expect((screen.getByRole('textbox') as HTMLInputElement).readOnly).toBe(true)
    rerender(<TagInput label="Owners" value={['a@b.co']} suggestions={['c@d.co']} disabled />)
    expect(screen.queryByRole('button')).toBeNull()
    expect((screen.getByRole('textbox') as HTMLInputElement).disabled).toBe(true)
  })
})

describe('inputs/combobox', () => {
  const options = [{ value: 'a', label: 'Priya' }, { value: 'b', label: 'Kofi' }]
  it('closes when focus tabs away, and stays shut when read-only', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<><Combobox label="Assignee" options={options} /><button type="button">Next</button></>)
    await user.tab()
    expect(screen.getByRole('listbox')).toBeTruthy()
    await user.tab()
    await vi.waitFor(() => expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false'))
    unmount()
    render(<Combobox label="Assignee" options={options} value="a" readOnly error="Could not assign" />)
    await user.click(screen.getByRole('combobox'))
    await user.keyboard('{ArrowDown}')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear selection' })).toBeNull()
    expect(screen.getByRole('combobox').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('alert').textContent).toBe('Could not assign')
  })
})

describe('inputs/mention-input', () => {
  it('links the error to the textarea', () => {
    render(<MentionInput aria-label="Reply" error="Not sent" />)
    const area = screen.getByRole('textbox')
    expect(area.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(area.getAttribute('aria-describedby')!)?.textContent).toBe('Not sent')
  })
})

describe('inputs/shortcut-recorder', () => {
  it('cannot be cleared or reset while disabled', () => {
    render(<ShortcutRecorder label="Focus mode" value="mod+." resetValue="mod+k" disabled />)
    expect(screen.queryByRole('button', { name: 'Clear shortcut' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Reset to/ })).toBeNull()
  })
})

describe('inputs/password-strength', () => {
  it('disables the reveal button with the field', () => {
    render(<PasswordStrength label="New password" disabled />)
    expect((screen.getByRole('button', { name: 'Show password' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
describe('inputs/file-dropzone', () => {
  it('takes nothing and removes nothing while disabled', () => {
    const change = vi.fn()
    render(<FileDropzone disabled showSummary onFilesChange={change} defaultItems={[{ id: 'a', name: 'invoice.pdf', size: 10 }]} />)
    expect((screen.getByRole('button', { name: 'Remove invoice.pdf' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Clear all' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: /Add files/ }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('inputs/upload-queue', () => {
  it('turns away files that break the accept or size rules, even when they are dropped', () => {
    render(<UploadQueue defaultItems={[]} accept=".pdf" maxSize={4} />)
    const zone = screen.getByRole('region', { name: 'Uploads' })
    fireEvent.drop(zone, { dataTransfer: { files: [new File(['x'], 'photo.png', { type: 'image/png' })] } })
    expect(screen.getByRole('alert').textContent).toBe('photo.png is not an accepted file type')
    fireEvent.drop(zone, { dataTransfer: { files: [new File(['123456'], 'deck.pdf')] } })
    expect(screen.getByRole('alert').textContent).toContain('deck.pdf is larger than 4 B')
    expect(screen.queryByRole('listitem')).toBeNull()
  })
})

describe('inputs/code-editor', () => {
  it('cannot be edited when read-only and says so', () => {
    render(<CodeEditor readOnly initial="const a = 1" label="Script" />)
    expect((screen.getByRole('textbox', { name: 'Script' }) as HTMLTextAreaElement).readOnly).toBe(true)
    expect(screen.getByText('Read only')).toBeTruthy()
  })
})
describe('inputs/color-picker', () => {
  it('does not open while disabled', async () => {
    const user = userEvent.setup()
    render(<ColorPicker label="Accent" disabled />)
    await user.click(screen.getByRole('button', { name: /Accent/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('inputs/expanding-search', () => {
  it('ignores its shortcut while disabled', async () => {
    const user = userEvent.setup()
    render(<ExpandingSearch label="Search" items={[]} shortcut="/" disabled />)
    await user.keyboard('/')
    expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy()
  })
})

describe('inputs/time-picker', () => {
  it('links the error to the field', () => {
    render(<TimePicker label="Ends" error="Pick a time after the start." />)
    const field = screen.getByRole('combobox')
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(field.getAttribute('aria-describedby')!)?.textContent).toBe('Pick a time after the start.')
  })
})

describe('inputs/wheel-picker', () => {
  it('holds the moment while disabled', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    render(<DateReel disabled onChange={change} />)
    const hour = screen.getByRole('spinbutton', { name: 'Hour' })
    expect(hour.getAttribute('aria-disabled')).toBe('true')
    hour.focus()
    await user.keyboard('{ArrowDown}')
    expect((screen.getByRole('button', { name: 'Schedule' }) as HTMLButtonElement).disabled).toBe(true)
    expect(change).not.toHaveBeenCalled()
  })
})
describe('inputs/inline-edit', () => {
  it('offers no way into a read-only value', () => {
    render(<InlineEdit label="Workspace ID" value="northwind" readOnly onSave={() => {}} />)
    expect(screen.getByText('northwind')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('inputs/range-histogram-slider', () => {
  it('says so when there is nothing to filter', () => {
    render(<RangeHistogramSlider label="Amount" data={[]} />)
    expect(screen.getByText('Nothing to filter yet')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
  })
})

describe('inputs/virtual-keyboard', () => {
  it('ignores screen and physical keys while disabled', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    render(<VirtualKeyboard disabled listen="window" onValueChange={change} />)
    await user.keyboard('a')
    await user.click(screen.getByRole('button', { name: 'q' }))
    expect(change).not.toHaveBeenCalled()
  })
})

describe('inputs/voice-input', () => {
  it('shows a failed send and keeps the text', async () => {
    const user = userEvent.setup()
    render(<VoiceInput autoPlay={false} defaultValue="Ship it" onSend={() => Promise.reject(new Error('offline'))} />)
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect((await screen.findByRole('alert')).textContent).toContain('did not send')
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Ship it')
  })
})

describe('inputs/quantity-stepper', () => {
  it('locks the quantities while the order is being placed', async () => {
    const user = userEvent.setup()
    render(<QuantityStepperDemo />)
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    expect((screen.getByRole('button', { name: 'Add USB-C dock' }) as HTMLButtonElement).disabled).toBe(true)
  })
})