import { type KeyboardEvent, useState } from 'react';
import { ButtonBase, styled } from '@mui/material';
import { IconPlus, IconX } from '@tabler/icons-react';

import type { HostInterface } from '@/shared/gatewayClient';
import { tokens } from '@/shared/ui/clean-minimal/tokens';
import {
  CaptionedField,
  ErrorText,
  SettingAddButton,
  SettingButton,
  SettingControl,
  SettingDescription,
  SettingDialog,
  SettingGroup,
  SettingInput,
  SettingLabel,
  SettingNote,
  SettingRow,
  SettingSelect,
  SettingTextField,
} from '@/shared/ui/settings-layout';

import {
  bindingError,
  bindingName,
  closedPortWarning,
  formatCores,
  formatMib,
  isAnyAddress,
  type NetworkDraft,
  networkOptions,
  urlError,
  validAddress,
  type WorkerDraft,
  workerError,
  workerLabels,
} from '../../model/deployment';
import { OomLimitWarning } from '../runtime/RuntimeEditor';

interface EditorProps<T> {
  value: T;
  initial: T;
  change: (next: T) => void;
  disabled: boolean;
}

const workerFields: {
  key: keyof WorkerDraft;
  description: string;
  unit?: string;
}[] = [
  {
    key: 'count',
    description: 'Каждый выполняет одну задачу за раз в своём контейнере',
  },
  {
    key: 'cpu_limit',
    description: 'Пустое поле снимает ограничение',
    unit: 'ядра',
  },
  {
    key: 'memory_mib',
    description: 'Пустое поле снимает ограничение',
    unit: 'МиБ',
  },
];

export function WorkerEditor({
  value,
  initial,
  change,
  disabled,
  oomWarning,
}: EditorProps<WorkerDraft> & { oomWarning: boolean }) {
  const valid = workerFields.every(({ key }) => !workerError(key, value[key]));
  const count = Number(value.count);
  const total = [
    'Слотов: ' + count,
    'CPU: ' +
      (value.cpu_limit
        ? formatCores(Number((count * Number(value.cpu_limit)).toFixed(2)))
        : 'без ограничения'),
    'память: ' +
      (value.memory_mib
        ? formatMib(count * Number(value.memory_mib))
        : 'без ограничения'),
  ].join('  ·  ');
  return (
    <SettingGroup>
      {workerFields.map(({ key, description, unit }) => (
        <SettingRow
          key={key}
          field={key}
          label={workerLabels[key]}
          description={description}
          width={220}
        >
          <SettingTextField
            label={workerLabels[key]}
            value={value[key]}
            onChange={next => change({ ...value, [key]: next })}
            previous={
              value[key] === initial[key]
                ? undefined
                : initial[key] || 'без ограничения'
            }
            onUndo={() => change({ ...value, [key]: initial[key] })}
            error={workerError(key, value[key])}
            disabled={disabled}
            unit={unit}
            inputMode={key === 'cpu_limit' ? 'decimal' : 'numeric'}
            placeholder={key === 'count' ? undefined : 'Без ограничения'}
          />
        </SettingRow>
      ))}
      <SettingRow label='Всего на хосте'>{valid ? total : '—'}</SettingRow>
      {oomWarning && <OomLimitWarning />}
      {count === 1 && (
        <SettingNote>
          При одном воркере вложенная задача не начнётся, пока родительская ждёт
          её завершения.
        </SettingNote>
      )}
    </SettingGroup>
  );
}

const CUSTOM = 'custom';
const EXTERNAL = 'DVT будет виден и из внешних сетей';

const Chips = styled('div')({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 6,
  padding: '2px 0 10px',
});
const Chip = styled('span', { shouldForwardProp: prop => prop !== 'error' })<{
  error: boolean;
}>(({ error }) => ({
  maxWidth: '100%',
  height: 28,
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  border: `1px solid ${error ? tokens.errorBorder : tokens.controlBorder}`,
  borderRadius: 8,
  backgroundColor: tokens.surface,
  transition: 'border-color 150ms, background-color 150ms',
  '&:hover': {
    borderColor: error ? tokens.errorBorder : tokens.chipBorderHover,
    backgroundColor: tokens.hoverStrong,
  },
}));
const ChipName = styled(ButtonBase)({
  display: 'block',
  minWidth: 0,
  height: 26,
  padding: '0 2px 0 10px',
  borderRadius: 7,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  fontFamily: 'inherit',
  fontSize: 13,
  color: tokens.text,
  fontVariantNumeric: 'tabular-nums',
  '&.Mui-focusVisible': { boxShadow: tokens.focusRing },
});
const ChipRemove = styled(ButtonBase)({
  width: 20,
  height: 20,
  flex: 'none',
  margin: '0 3px 0 2px',
  borderRadius: 5,
  color: tokens.textMuted,
  '&:hover': { backgroundColor: tokens.controlBorder, color: tokens.text },
  '&.Mui-focusVisible': { boxShadow: tokens.focusRing },
});
const ExtraRoot = styled('div')({
  padding: '4px 0',
  '& + &': { borderTop: `1px solid ${tokens.divider}` },
});
const ExtraHead = styled('div')({
  display: 'flex',
  alignItems: 'flex-start',
  gap: 24,
  padding: '8px 4px 8px 0',
});

interface ExtraItem {
  name: string;
  error?: string | undefined;
  warning?: string | undefined;
}
/** Further values of a setting, kept as chips under a button that adds one. */
function Extra({
  label,
  description,
  addLabel,
  removeLabel,
  items,
  disabled,
  full,
  onAdd,
  onEdit,
  onRemove,
}: {
  label: string;
  description: string;
  addLabel: string;
  removeLabel: string;
  items: ExtraItem[];
  disabled: boolean;
  full: boolean;
  onAdd: () => void;
  onEdit: (index: number) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <ExtraRoot>
      <ExtraHead>
        <div style={{ flex: 1, minWidth: 0 }}>
          <SettingLabel>{label}</SettingLabel>
          <SettingDescription>{description}</SettingDescription>
        </div>
        <SettingAddButton
          title={addLabel}
          aria-label={addLabel}
          disabled={disabled || full}
          onClick={onAdd}
        >
          <IconPlus size={16} />
        </SettingAddButton>
      </ExtraHead>
      {items.length > 0 && (
        <Chips>
          {items.map(({ name, error }, index) => (
            <Chip key={index} error={!!error}>
              <ChipName
                disableRipple
                title='Изменить'
                disabled={disabled}
                onClick={() => onEdit(index)}
              >
                {name}
              </ChipName>
              <ChipRemove
                disableRipple
                title='Удалить'
                aria-label={removeLabel + ' ' + name}
                disabled={disabled}
                onClick={() => onRemove(index)}
              >
                <IconX size={14} />
              </ChipRemove>
            </Chip>
          ))}
        </Chips>
      )}
      {items.map(({ name, error, warning }, index) =>
        error || warning ? (
          <SettingNote key={index} tone={error ? 'error' : 'warning'}>
            {error ? name + ': ' + error : warning}
          </SettingNote>
        ) : null
      )}
    </ExtraRoot>
  );
}

// An item is checked as the last one, after all the others.
const checkUrl = (value: NetworkDraft, url: string, skip?: number) => {
  const others = value.public_urls.filter((_, i) => i !== skip);
  return urlError({ ...value, public_urls: [...others, url] }, others.length);
};
const checkBinding = (
  value: NetworkDraft,
  binding: NetworkDraft['bindings'][number],
  skip?: number
) => {
  const others = value.bindings.filter((_, i) => i !== skip);
  return bindingError(
    { ...value, bindings: [...others, binding] },
    others.length
  );
};
const replaceAt = <T,>(list: T[], index: number | undefined, item: T) =>
  index === undefined
    ? [...list, item]
    : list.map((old, i) => (i === index ? item : old));

interface ExtraDialogProps {
  value: NetworkDraft;
  /** Position of the edited value, or nothing for a new one. */
  index?: number | undefined;
  onSave: (next: NetworkDraft) => void;
  onClose: () => void;
}

function DialogActions({
  fresh,
  onSave,
  onClose,
}: {
  fresh: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <>
      <SettingButton onClick={onClose}>Отмена</SettingButton>
      <SettingButton primary onClick={onSave}>
        {fresh ? 'Добавить' : 'Готово'}
      </SettingButton>
    </>
  );
}
const onEnter = (save: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  save();
};

function UrlDialog({ value, index, onSave, onClose }: ExtraDialogProps) {
  const fresh = index === undefined;
  const [url, setUrl] = useState(fresh ? '' : value.public_urls[index]);
  const [error, setError] = useState<string>();
  const save = () => {
    const next = url.trim();
    const problem = checkUrl(value, next, index);
    if (problem) setError(problem);
    else
      onSave({
        ...value,
        public_urls: replaceAt(value.public_urls, index, next),
      });
  };
  return (
    <SettingDialog
      title={fresh ? 'Новый адрес' : 'Другой адрес'}
      onClose={onClose}
      actions={<DialogActions fresh={fresh} onSave={save} onClose={onClose} />}
    >
      <CaptionedField label='Адрес'>
        <SettingInput
          autoFocus
          label='Адрес'
          value={url}
          placeholder='https://dvt.example.com'
          error={!!error}
          onChange={next => {
            setUrl(next);
            setError(undefined);
          }}
          onKeyDown={onEnter(save)}
        />
      </CaptionedField>
      {error && <ErrorText role='alert'>{error}</ErrorText>}
    </SettingDialog>
  );
}

function BindingDialog({
  value,
  index,
  interfaces,
  onSave,
  onClose,
}: ExtraDialogProps & { interfaces: HostInterface[] }) {
  const fresh = index === undefined;
  const options = networkOptions(interfaces);
  const isKnown = (address: string) =>
    options.some(option => option.value === address);
  const [draft, setDraft] = useState(() => {
    if (!fresh) return value.bindings[index];
    const free = options.find(
      option => !value.bindings.some(row => row.address === option.value)
    );
    return { address: free?.value ?? '', port: '80' };
  });
  const [custom, setCustom] = useState(!isKnown(draft.address));
  const [error, setError] = useState<string>();
  const put = (patch: Partial<typeof draft>) => {
    setDraft({ ...draft, ...patch });
    setError(undefined);
  };
  const save = () => {
    const next = { address: draft.address.trim(), port: draft.port.trim() };
    const problem = checkBinding(value, next, index);
    if (problem) setError(problem);
    else onSave({ ...value, bindings: replaceAt(value.bindings, index, next) });
  };
  const badAddress = !!error && !validAddress(draft.address);
  return (
    <SettingDialog
      title={fresh ? 'Новая сеть' : 'Другая сеть'}
      onClose={onClose}
      actions={<DialogActions fresh={fresh} onSave={save} onClose={onClose} />}
    >
      <div style={{ display: 'grid', gap: 14 }}>
        <CaptionedField label='Сеть'>
          <SettingSelect
            label='Сеть'
            value={custom ? CUSTOM : draft.address}
            options={[...options, { value: CUSTOM, label: 'Другой IP' }]}
            onChange={next => {
              setCustom(next === CUSTOM);
              put({ address: next === CUSTOM ? '' : next });
            }}
          />
        </CaptionedField>
        {custom && (
          <CaptionedField label='IP этого сервера'>
            <SettingInput
              autoFocus
              label='IP этого сервера'
              value={draft.address}
              error={badAddress}
              onChange={address => put({ address })}
              onKeyDown={onEnter(save)}
            />
          </CaptionedField>
        )}
        <CaptionedField label='Порт'>
          <SettingInput
            autoFocus={!custom}
            label='Порт'
            value={draft.port}
            inputMode='numeric'
            maxLength={5}
            error={!!error && !badAddress}
            onChange={port => put({ port })}
            onKeyDown={onEnter(save)}
          />
        </CaptionedField>
      </div>
      {error && <ErrorText role='alert'>{error}</ErrorText>}
    </SettingDialog>
  );
}

export function NetworkEditor({
  value,
  initial,
  change,
  disabled,
  interfaces,
}: EditorProps<NetworkDraft> & { interfaces: HostInterface[] }) {
  const { bindings, public_urls: urls } = value;
  const [dialog, setDialog] = useState<{
    kind: 'url' | 'binding';
    index?: number;
  }>();
  const [custom, setCustom] = useState(false);
  const options = networkOptions(interfaces);

  // The first address and the first network are the main ones.
  const [url] = urls;
  const [initialUrl] = initial.public_urls;
  const [main] = bindings;
  const [initialMain] = initial.bindings;
  const setUrl = (next: string) =>
    change({ ...value, public_urls: replaceAt(urls, 0, next) });
  const setMain = (patch: Partial<NetworkDraft['bindings'][number]>) =>
    change({
      ...value,
      bindings: replaceAt(bindings, 0, { ...main, ...patch }),
    });
  const isCustom =
    custom || !options.some(option => option.value === main.address);
  const mainError = bindingError(value, 0);
  const badAddress = !validAddress(main.address);
  const addressChanged = main.address !== initialMain.address;
  const undoAddress = () => {
    setCustom(false);
    setMain({ address: initialMain.address });
  };
  const without = <T,>(list: T[], index: number) =>
    list.filter((_, i) => i !== index);

  return (
    <>
      <SettingGroup>
        <SettingRow
          field='public_urls'
          label='Адрес DVT'
          description='По нему DVT открывают в браузере'
          width={320}
        >
          <SettingTextField
            label='Адрес DVT'
            value={url}
            onChange={setUrl}
            previous={url === initialUrl ? undefined : initialUrl}
            onUndo={() => setUrl(initialUrl)}
            error={urlError(value, 0)}
            warning={closedPortWarning(url, value, interfaces)}
            disabled={disabled}
            placeholder='https://dvt.example.com'
          />
        </SettingRow>
        <SettingRow
          field='bindings'
          label='Сеть'
          description='Откуда можно подключиться к DVT'
          width={320}
        >
          <SettingControl
            undoLabel={
              addressChanged
                ? 'Вернуть Сеть: ' +
                  (options.find(o => o.value === initialMain.address)?.label ??
                    initialMain.address)
                : undefined
            }
            onUndo={undoAddress}
            warning={isAnyAddress(main.address) ? EXTERNAL : undefined}
          >
            <SettingSelect
              label='Сеть'
              value={isCustom ? CUSTOM : main.address}
              options={[...options, { value: CUSTOM, label: 'Другой IP' }]}
              changed={addressChanged}
              disabled={disabled}
              onChange={next => {
                setCustom(next === CUSTOM);
                setMain({ address: next === CUSTOM ? '' : next });
              }}
            />
          </SettingControl>
          {isCustom && (
            <div style={{ marginTop: 8 }}>
              <SettingTextField
                label='IP сервера'
                placeholder='IP сервера'
                value={main.address}
                onChange={address => setMain({ address })}
                error={badAddress ? mainError : undefined}
                disabled={disabled}
              />
            </div>
          )}
        </SettingRow>
        <SettingRow label='Порт' width={320}>
          <SettingTextField
            label='Порт'
            value={main.port}
            onChange={port => setMain({ port })}
            previous={
              main.port === initialMain.port ? undefined : initialMain.port
            }
            onUndo={() => setMain({ port: initialMain.port })}
            error={badAddress ? undefined : mainError}
            disabled={disabled}
            inputMode='numeric'
            maxLength={5}
          />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title='Дополнительно'>
        <Extra
          label='Другие адреса'
          description='Если DVT открывают не только по основному'
          addLabel='Добавить адрес'
          removeLabel='Удалить адрес'
          disabled={disabled}
          full={urls.length >= 32}
          items={urls.slice(1).map((name, i) => ({
            name,
            error: urlError(value, i + 1),
            warning: closedPortWarning(name, value, interfaces),
          }))}
          onAdd={() => setDialog({ kind: 'url' })}
          onEdit={i => setDialog({ kind: 'url', index: i + 1 })}
          onRemove={i =>
            change({ ...value, public_urls: without(urls, i + 1) })
          }
        />
        <Extra
          label='Другие сети и порты'
          description='Если одной сети или порта мало'
          addLabel='Добавить сеть'
          removeLabel='Удалить сеть'
          disabled={disabled}
          full={bindings.length >= 128}
          items={bindings.slice(1).map((row, i) => ({
            name: bindingName(row, interfaces),
            error: bindingError(value, i + 1),
            warning: isAnyAddress(row.address) ? EXTERNAL : undefined,
          }))}
          onAdd={() => setDialog({ kind: 'binding' })}
          onEdit={i => setDialog({ kind: 'binding', index: i + 1 })}
          onRemove={i =>
            change({ ...value, bindings: without(bindings, i + 1) })
          }
        />
      </SettingGroup>
      {dialog?.kind === 'url' && (
        <UrlDialog
          value={value}
          index={dialog.index}
          onClose={() => setDialog(undefined)}
          onSave={next => {
            change(next);
            setDialog(undefined);
          }}
        />
      )}
      {dialog?.kind === 'binding' && (
        <BindingDialog
          value={value}
          index={dialog.index}
          interfaces={interfaces}
          onClose={() => setDialog(undefined)}
          onSave={next => {
            change(next);
            setDialog(undefined);
          }}
        />
      )}
    </>
  );
}
