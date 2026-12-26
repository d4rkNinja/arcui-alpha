import { useState, type ComponentType } from 'react'
import { BillingToggle } from '../components/inputs/billing-toggle/billing-toggle'
import { Calendar } from '../components/inputs/calendar/calendar'
import { Checkbox } from '../components/inputs/checkbox/checkbox'
import { ChipGroup } from '../components/inputs/chip-group/chip-group'
import { ColorPicker } from '../components/inputs/color-picker/color-picker'
import { Combobox } from '../components/inputs/combobox/combobox'
import { DatePicker } from '../components/inputs/date-picker/date-picker'
import { DateRangePicker } from '../components/inputs/date-range-picker/date-range-picker'
import { ElasticSlider } from '../components/inputs/elastic-slider/elastic-slider'
import { ExpandingSearch } from '../components/inputs/expanding-search/expanding-search'
import { FileDropzone } from '../components/inputs/file-dropzone/file-dropzone'
import { FormField } from '../components/inputs/form-field/form-field'
import { InlineEdit } from '../components/inputs/inline-edit/inline-edit'
import { Input } from '../components/inputs/input/input'
import { MentionInput } from '../components/inputs/mention-input/mention-input'
import { MoneyInput } from '../components/inputs/money-input/money-input'
import { MorphSelect } from '../components/inputs/morph-select/morph-select'
import { MultiSelect } from '../components/inputs/multi-select/multi-select'
import { NumberField } from '../components/inputs/number-field/number-field'
import { PasswordField } from '../components/inputs/password-field/password-field'
import { PasswordStrength } from '../components/inputs/password-strength/password-strength'
import { PhoneInput } from '../components/inputs/phone-input/phone-input'
import { RadioCards } from '../components/inputs/radio-cards/radio-cards'
import { RadioGroup } from '../components/inputs/radio-group/radio-group'
import { RangeHistogramSlider } from '../components/inputs/range-histogram-slider/range-histogram-slider'
import { Rating } from '../components/inputs/rating/rating'
import { RichTextEditor } from '../components/inputs/rich-text-editor/rich-text-editor'
import { RulerSlider } from '../components/inputs/ruler-slider/ruler-slider'
import { ScrubInput } from '../components/inputs/scrub-input/scrub-input'
import { SearchField } from '../components/inputs/search-field/search-field'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Select } from '../components/inputs/select/select'
import { ShortcutRecorder } from '../components/inputs/shortcut-recorder/shortcut-recorder'
import { SignaturePad } from '../components/inputs/signature-pad/signature-pad'
import { Slider } from '../components/inputs/slider/slider'
import { Switch } from '../components/inputs/switch/switch'
import { TagInput } from '../components/inputs/tag-input/tag-input'
import { Textarea } from '../components/inputs/textarea/textarea'
import { TimePicker } from '../components/inputs/time-picker/time-picker'
import { ToggleGroup, ToggleGroupItem } from '../components/inputs/toggle-group/toggle-group'

const options = [{ value: 'lisbon', label: 'Lisbon' }, { value: 'tokyo', label: 'Tokyo' }, { value: 'lagos', label: 'Lagos' }]

export const inputDemos: Record<string, ComponentType> = {
  'billing-toggle': function Demo() {
    const [v, set] = useState('monthly')
    return <BillingToggle value={v} onValueChange={set} />
  },
  calendar: () => <Calendar />,
  checkbox: () => <Checkbox label="Email me updates" />,
  'chip-group': function Demo() {
    const [v, set] = useState<string[]>(['lisbon'])
    return <ChipGroup label="Cities" options={options} value={v} onValueChange={set} />
  },
  'color-picker': () => <ColorPicker />,
  combobox: () => <Combobox label="City" options={options} />,
  'date-picker': () => <DatePicker label="Due date" />,
  'date-range-picker': () => <DateRangePicker />,
  'elastic-slider': () => <ElasticSlider label="Volume" />,
  'expanding-search': () => <ExpandingSearch label="Search projects" items={[{ id: '1', title: 'Atlas' }, { id: '2', title: 'Borealis' }]} />,
  'file-dropzone': () => <FileDropzone />,
  'form-field': () => <FormField label="Website" hint="Include https://"><input type="url" /></FormField>,
  'inline-edit': function Demo() {
    const [v, set] = useState('Untitled project')
    return <InlineEdit label="Project name" value={v} onSave={set} />
  },
  input: () => <Input label="Email" type="email" placeholder="name@example.com" />,
  'mention-input': () => <MentionInput aria-label="Comment" />,
  'money-input': () => <MoneyInput label="Amount" />,
  'morph-select': () => <MorphSelect label="City" items={options} />,
  'multi-select': () => <MultiSelect label="Cities" options={options} />,
  'number-field': () => <NumberField label="Seats" />,
  'password-field': () => <PasswordField label="Password" />,
  'password-strength': () => <PasswordStrength label="New password" />,
  'phone-input': () => <PhoneInput label="Phone" />,
  'radio-cards': () => <RadioCards aria-label="Plan" options={[{ value: 'a', label: 'Starter', description: 'For trying out' }, { value: 'b', label: 'Team', description: 'For shipping' }]} defaultValue="a" />,
  'radio-group': function Demo() {
    const [v, set] = useState('a')
    return <RadioGroup label="Frequency" value={v} onValueChange={set} options={[{ value: 'a', label: 'Daily' }, { value: 'b', label: 'Weekly' }]} />
  },
  'range-histogram-slider': () => <RangeHistogramSlider label="Price" data={Array.from({ length: 80 }, (_, i) => 20 + ((i * 37) % 180))} />,
  rating: () => <Rating label="Rate this answer" />,
  'rich-text-editor': () => <RichTextEditor />,
  'ruler-slider': () => <RulerSlider label="Weight" />,
  'scrub-input': () => <ScrubInput label="Width" />,
  'search-field': function Demo() {
    const [v, set] = useState('')
    return <SearchField label="Search" value={v} onValueChange={set} />
  },
  'segmented-control': function Demo() {
    const [v, set] = useState('day')
    return <SegmentedControl label="Range" value={v} onValueChange={set} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
  },
  select: () => <Select label="City" placeholder="Choose a city" options={options} />,
  'shortcut-recorder': () => <ShortcutRecorder label="Open search" />,
  'signature-pad': () => <SignaturePad />,
  slider: () => <Slider label="Volume" defaultValue={40} />,
  switch: () => <Switch label="Wi-Fi" />,
  'tag-input': () => <TagInput label="Tags" />,
  textarea: () => <Textarea label="Notes" />,
  'time-picker': () => <TimePicker label="Start time" />,
  'toggle-group': () => (
    <ToggleGroup type="single" defaultValue="left" label="Alignment">
      <ToggleGroupItem value="left">Left</ToggleGroupItem>
      <ToggleGroupItem value="right">Right</ToggleGroupItem>
    </ToggleGroup>
  ),
}
