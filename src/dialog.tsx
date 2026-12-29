import {Box, Button, Card, Checkbox, Dialog, Flex, Label, Select, Stack, Text, TextInput} from '@sanity/ui'
import {useId, useState} from 'react'
import type {ReactNode} from 'react'

import {draftOf, mistake, settingsOf} from './draft.ts'
import type {Draft} from './draft.ts'
import {CHOICES, estimate, resolveSettings, weight} from './settings.ts'
import type {Choice, PraxiInputConfig, PraxiSettings, Source} from './settings.ts'

const WIDTHS = [240, 360, 540, 720, 1080, 1440, 1920, 2560, 3840]
const RATIOS = ['1:1', '4:5', '9:16', '16:9']
const RATES = ['24', '25', '30', '60']

/** What the editor can change: all, none, or a list. */
export const choicesOf = ({editorChoices = true}: PraxiInputConfig): Choice[] =>
  editorChoices === true ? CHOICES : editorChoices || []

const sorted = (values: number[]) => [...new Set(values)].sort((a, b) => a - b)

function Field({label, hint, children}: {label: string; hint?: string; children: (id: string) => ReactNode}) {
  const id = useId()
  return (
    <Stack gap={3}>
      <Label as="label" htmlFor={id} size={1}>
        {label}
      </Label>
      {children(id)}
      {hint && (
        <Text size={1} muted>
          {hint}
        </Text>
      )}
    </Stack>
  )
}

function Check({label, ...props}: {label: string; checked: boolean; onChange: () => void}) {
  return (
    <Flex as="label" align="center" gap={3}>
      <Checkbox {...props} />
      <Text size={1}>{label}</Text>
    </Flex>
  )
}

/** Asks how to split one video, starting from the settings of the field. */
export function ImportDialog({file, source, config, onCancel, onImport}: {
  file: File
  source: Source
  config: PraxiInputConfig
  onCancel: () => void
  onImport: (settings: PraxiSettings) => void
}) {
  const id = useId()
  const [draft, setDraft] = useState(() => draftOf(config, source.width))
  const [offered, setOffered] = useState(() =>
    sorted([...WIDTHS.filter((width) => width < source.width), source.width, ...draft.widths]),
  )
  const [custom, setCustom] = useState('')
  const change = (part: Partial<Draft>) => setDraft((current) => ({...current, ...part}))
  const wrong = mistake(draft)
  const versions = wrong ? [] : estimate(source, resolveSettings(settingsOf(draft, config, source.width)))

  function toggle(width: number) {
    const {widths} = draft
    change({widths: sorted(widths.includes(width) ? widths.filter((other) => other !== width) : [...widths, width])})
  }
  function add() {
    const width = Math.round(Number(custom))
    if (!(width > 0)) return
    setOffered(sorted([...offered, width]))
    change({widths: sorted([...draft.widths, width])})
    setCustom('')
  }

  const controls: Record<Choice, () => ReactNode> = {
    renditions: () => (
      <Field label="Versions" hint="Widths in pixels. The site loads the one that fits. None is made larger than the video.">
        {(field) => (
          <Stack gap={3}>
            <Flex gap={4} wrap="wrap">
              {offered.map((width) => (
                <Check
                  key={width}
                  label={width === source.width ? `${width} (original)` : String(width)}
                  checked={draft.widths.includes(width)}
                  onChange={() => toggle(width)}
                />
              ))}
            </Flex>
            <Flex gap={2}>
              <Box flex={1}>
                <TextInput
                  id={field}
                  inputMode="numeric"
                  placeholder="Another width"
                  value={custom}
                  onChange={(event) => setCustom(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') add()
                  }}
                />
              </Box>
              <Button mode="ghost" text="Add" disabled={!(Number(custom) > 0)} onClick={add} />
            </Flex>
          </Stack>
        )}
      </Field>
    ),
    quality: () => (
      <Field label="Quality">
        {(field) => (
          <Select
            id={field}
            value={draft.quality}
            onChange={(event) => change({quality: event.currentTarget.value as Draft['quality']})}
          >
            <option value="low">Low, lightest files</option>
            <option value="medium">Medium</option>
            <option value="high">High, heaviest files</option>
          </Select>
        )}
      </Field>
    ),
    maxRenditionSize: () => (
      <Field label="Heaviest version (MB)" hint="The quality is lowered when a version would go over.">
        {(field) => (
          <TextInput
            id={field}
            inputMode="decimal"
            placeholder="No limit"
            value={draft.maxSize}
            onChange={(event) => change({maxSize: event.currentTarget.value})}
          />
        )}
      </Field>
    ),
    aspectRatio: () => (
      <Field label="Crop">
        {(field) => (
          <Select
            id={field}
            value={draft.aspectRatio}
            onChange={(event) => change({aspectRatio: event.currentTarget.value})}
          >
            <option value="">Whole picture</option>
            {[...new Set([...RATIOS, config.aspectRatio ?? '1:1'])].map((ratio) => (
              <option key={ratio}>{ratio}</option>
            ))}
          </Select>
        )}
      </Field>
    ),
    frameRate: () => (
      <Field label="Frames per second">
        {(field) => (
          <Select id={field} value={draft.frameRate} onChange={(event) => change({frameRate: event.currentTarget.value})}>
            <option value="source">Those of the video</option>
            {[...new Set([...RATES, String(config.frameRate ?? 30)])]
              .filter((rate) => rate !== 'source')
              .map((rate) => (
                <option key={rate}>{rate}</option>
              ))}
          </Select>
        )}
      </Field>
    ),
    posterTimes: () => (
      <Field label="Stills (seconds)" hint="Shown while the video loads. Empty for none.">
        {(field) => (
          <TextInput
            id={field}
            placeholder="None"
            value={draft.posterTimes}
            onChange={(event) => change({posterTimes: event.currentTarget.value})}
          />
        )}
      </Field>
    ),
    audio: () => (
      <Field label="Sound">
        {(field) => (
          <Stack gap={3}>
            <Select
              id={field}
              value={draft.sound}
              onChange={(event) => change({sound: event.currentTarget.value as Draft['sound']})}
            >
              <option value="file">In its own file</option>
              <option value="embed">Inside the videos</option>
              <option value="none">None</option>
            </Select>
            {draft.sound !== 'none' && (
              <Check
                label="Bring it to the same loudness as other videos"
                checked={draft.evenLoudness}
                onChange={() => change({evenLoudness: !draft.evenLoudness})}
              />
            )}
          </Stack>
        )}
      </Field>
    ),
    original: () => (
      <Check
        label={`Keep the original file too (${weight(file.size)})`}
        checked={draft.original}
        onChange={() => change({original: !draft.original})}
      />
    ),
  }

  return (
    <Dialog
      id={id}
      header={`Import ${file.name}`}
      width={1}
      onClose={onCancel}
      footer={
        <Flex gap={2} justify="flex-end" padding={3}>
          <Button mode="bleed" text="Cancel" onClick={onCancel} />
          <Button
            tone="primary"
            text="Import"
            disabled={Boolean(wrong)}
            onClick={() => onImport(settingsOf(draft, config, source.width))}
          />
        </Flex>
      }
    >
      <Stack gap={5} padding={4}>
        <Text size={1} muted>
          {`${source.width} × ${source.height}, ${source.duration.toFixed(1)} s, ${weight(file.size)}`}
        </Text>
        <Card padding={3} radius={2} tone={wrong ? 'caution' : 'transparent'} border>
          <Stack gap={3} role="status">
            {wrong ? (
              <Text size={1}>{wrong}</Text>
            ) : (
              versions.map(({width, height, bytes}) => (
                <Text key={width} size={1}>
                  {`${width} × ${height}, about ${weight(bytes)}`}
                </Text>
              ))
            )}
          </Stack>
        </Card>
        {choicesOf(config).map((choice) => (
          <Box key={choice}>{controls[choice]()}</Box>
        ))}
      </Stack>
    </Dialog>
  )
}
