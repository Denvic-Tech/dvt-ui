import { lazy, type ReactNode, Suspense, useState } from 'react';
import { Box, CircularProgress } from '@mui/material';
import {
  IconArrowBackUp,
  IconEye,
  IconEyeOff,
  IconTrash,
} from '@tabler/icons-react';

import { useTimeZone } from '@/entities/user/model/useTimeZone';

import { tokens } from '@/shared/ui/clean-minimal/tokens';
import { HeaderCopyChip } from '@/shared/ui/header-copy-chip';
import {
  CaptionedField,
  SettingControl,
  SettingDescription,
  SettingGroup,
  SettingIconButton,
  SettingInput,
  SettingNote,
  SettingRow,
  settingRowId,
  SettingsBody,
  SettingSelect,
  SettingSwitch,
  SettingTextField,
  spotlight,
} from '@/shared/ui/settings-layout';
import { TimeZoneSelect } from '@/shared/ui/time-zone-select';
import { zoneSources } from '@/shared/ui/time-zone-select/sources';

import { normalizeOomGuardSettingsFormValue } from '../../model/adapters';
import type { RuntimeDrafts } from '../../model/hooks/useRuntimeDrafts';
import {
  compareFields,
  display,
  type RuntimeField,
  type RuntimeSection,
} from '../../model/runtime';
import type { AppSettingsFormValue } from '../../model/types';
import { SettingsActions } from '../SettingsActions';

import { OomGuardField } from './OomGuardField';

const CodeEditor = lazy(() =>
  import('@/shared/ui/code-editor').then(m => ({ default: m.CodeEditor }))
);

const SKILLS_INTERVAL = 'ai_mcp.skills_fetch_interval_sec';
const SKILLS_ENABLED = 'ai_mcp.skills_fetch_enabled';

// Inside a group the subject is already named, so the row label is shorter.
const rowLabels: Record<string, string> = {
  'master_forms.max_rows_per_form': 'Лимит строк',
  'dcc.url': 'Адрес',
  'dcc.connector_id': 'ID коннектора',
  'dcc.username': 'Пользователь',
  'dcc.password': 'Пароль',
  [SKILLS_INTERVAL]: 'Интервал проверки',
};
const account = ['dcc.username', 'dcc.password'];

const groups: {
  section: RuntimeSection;
  title?: string;
  description?: string;
  has: (field: RuntimeField) => boolean;
}[] = [
  {
    section: 'general',
    title: 'Время и расписания',
    has: field =>
      field.key === 'runtime.time_zone' ||
      field.key === 'runtime.zoned_schedules_enabled',
  },
  {
    section: 'general',
    title: 'Обработка данных',
    has: field => field.key === 'runtime.datetime_precision',
  },
  {
    section: 'general',
    title: 'Мастер-формы',
    has: field => field.namespace === 'master_forms',
  },
  {
    section: 'integrations',
    title: 'DCC',
    description: 'Одно подключение на всю установку',
    has: field => field.namespace === 'dcc',
  },
  { section: 'rules', has: field => field.namespace === 'runtime' },
  { section: 'ai', has: field => field.namespace === 'ai_mcp' },
];

function describe(model: RuntimeDrafts, field: RuntimeField) {
  if (field.key === SKILLS_INTERVAL) {
    const hours = Number(model.values[field.key]) / 3600;
    return [
      hours >= 1
        ? 'Раз в ' +
          hours.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) +
          ' ч'
        : '',
      field.ge === 3600
        ? 'Не чаще раза в час'
        : field.ge
          ? 'Не меньше ' + field.ge + ' с'
          : '',
    ]
      .filter(Boolean)
      .join('. ');
  }
  const limits =
    field.kind !== 'number'
      ? ''
      : field.ge && field.ge > 1 && field.le != null
        ? 'от ' + field.ge + ' до ' + field.le
        : field.ge && field.ge > 1
          ? 'не меньше ' + field.ge
          : field.le != null
            ? 'не больше ' + field.le
            : '';
  return [field.description, limits].filter(Boolean).join(', ');
}

const isLocked = (
  model: RuntimeDrafts,
  { key, runtimeEditable }: RuntimeField
) =>
  model.saving ||
  !runtimeEditable ||
  ([SKILLS_ENABLED, SKILLS_INTERVAL].includes(key) &&
    (model.values['ai_mcp.enabled'] === false ||
      (key === SKILLS_INTERVAL && model.values[SKILLS_ENABLED] === false)));

function PasswordField({
  model,
  field,
}: {
  model: RuntimeDrafts;
  field: RuntimeField;
}) {
  const [visible, setVisible] = useState(false);
  const { key, label } = field;
  const changed = key in model.draft;
  const value = String(model.draft[key] ?? '');
  const disabled = isLocked(model, field);
  return (
    <SettingControl
      undoLabel={changed ? 'Оставить прежний пароль' : undefined}
      onUndo={() => model.edit(field, undefined)}
      error={model.errors[key]}
    >
      <SettingInput
        label={label}
        value={value}
        changed={changed}
        disabled={disabled}
        type={visible ? 'text' : 'password'}
        autoComplete='new-password'
        placeholder={
          changed
            ? 'Пароль будет удалён'
            : model.initial[key]
              ? 'Пароль задан'
              : 'Не задан'
        }
        onChange={next => model.edit(field, next)}
        end={
          value ? (
            <SettingIconButton
              aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <IconEyeOff size={16} /> : <IconEye size={16} />}
            </SettingIconButton>
          ) : (
            field.nullable &&
            model.initial[key] &&
            !changed && (
              <SettingIconButton
                title='Удалить пароль'
                aria-label='Удалить пароль'
                disabled={disabled}
                onClick={() => model.edit(field, '', true)}
              >
                <IconTrash size={16} />
              </SettingIconButton>
            )
          )
        }
      />
    </SettingControl>
  );
}

function SiteTimeZone(props: React.ComponentProps<typeof TimeZoneSelect>) {
  const { instanceSource } = useTimeZone();
  return (
    <>
      <TimeZoneSelect {...props} />
      {instanceSource && (
        <SettingDescription>
          Источник текущей настройки ·{' '}
          {zoneSources[instanceSource] ?? instanceSource}
        </SettingDescription>
      )}
    </>
  );
}

function FieldControl({
  model,
  field,
}: {
  model: RuntimeDrafts;
  field: RuntimeField;
}) {
  const { key, kind, label } = field;
  const secret = field.secret || kind === 'password';
  const changed = key in model.draft;
  const value = model.values[key];
  const disabled = isLocked(model, field);
  const error = model.errors[key];
  const change = (next: AppSettingsFormValue) => model.edit(field, next);
  const previous = changed ? display(field, model.initial[key]) : undefined;
  const undo = {
    undoLabel: changed ? 'Вернуть ' + label + ': ' + previous : undefined,
    onUndo: () => model.edit(field, undefined),
  };
  if (!field.runtimeEditable && value && !secret)
    return (
      <HeaderCopyChip
        label='Только чтение'
        value={display(field, value)}
        copyLabel={'Скопировать ' + label}
      />
    );
  if (secret) return <PasswordField model={model} field={field} />;
  if (key === 'runtime.time_zone')
    return (
      <SettingControl {...undo}>
        <SiteTimeZone
          value={String(value ?? 'UTC')}
          onChange={change}
          disabled={disabled}
          error={error}
        />
      </SettingControl>
    );
  if (kind === 'boolean')
    return (
      <SettingSwitch
        label={label}
        checked={value === true}
        disabled={disabled}
        onChange={change}
      />
    );
  if (kind === 'select')
    return (
      <SettingControl {...undo} error={error}>
        <SettingSelect
          label={label}
          value={String(value ?? '')}
          options={
            field.nullable
              ? [{ label: 'Не задано', value: '' }, ...field.enumOptions]
              : field.enumOptions
          }
          placeholder='Не задано'
          changed={changed}
          disabled={disabled}
          error={!!error}
          onChange={change}
        />
      </SettingControl>
    );
  return (
    <SettingTextField
      label={label}
      value={String(value ?? '')}
      onChange={change}
      previous={previous}
      onUndo={undo.onUndo}
      error={error}
      disabled={disabled}
      unit={field.unit}
      inputMode={kind === 'number' ? 'numeric' : 'text'}
      autoComplete={key === 'dcc.username' ? 'username' : 'off'}
      placeholder={
        field.nullable && kind === 'number' ? 'Без ограничения' : undefined
      }
    />
  );
}

/** A setting whose control takes the full width under its name. */
function WideRow({
  model,
  field,
  children,
}: {
  model: RuntimeDrafts;
  field: RuntimeField;
  children: ReactNode;
}) {
  const undoLabel =
    'Вернуть ' + field.label + ': ' + display(field, model.initial[field.key]);
  return (
    <Box
      id={settingRowId(field.key)}
      tabIndex={-1}
      sx={{
        ...spotlight(),
        py: '14px',
        borderTop: `1px solid ${tokens.divider}`,
        '&:first-of-type': { borderTopColor: 'transparent' },
        '&:focus': { outline: 'none' },
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          minHeight: 28,
          mb: '4px',
          fontSize: 13,
          fontWeight: 500,
        }}
      >
        {field.label}
        {field.key in model.draft && (
          <SettingIconButton
            title={undoLabel}
            aria-label={undoLabel}
            sx={{ color: tokens.accent }}
            onClick={() => model.edit(field, undefined)}
          >
            <IconArrowBackUp size={16} />
          </SettingIconButton>
        )}
      </Box>
      {children}
    </Box>
  );
}

function FieldRow({
  model,
  field,
  oomWarning,
}: {
  model: RuntimeDrafts;
  field: RuntimeField;
  oomWarning: boolean;
}) {
  const { key, kind } = field;
  const value = model.values[key];
  if (kind === 'oom_guard')
    return (
      <WideRow model={model} field={field}>
        <OomGuardField
          label={field.label}
          value={normalizeOomGuardSettingsFormValue(value)}
          error={model.errors[key]}
          disabled={isLocked(model, field)}
          onChange={next => model.edit(field, next)}
        />
        {oomWarning && <OomLimitWarning />}
      </WideRow>
    );
  if (kind === 'json')
    return (
      <WideRow model={model} field={field}>
        <Suspense fallback={<CircularProgress size={18} />}>
          <CodeEditor
            value={String(value)}
            onChange={next => model.edit(field, next)}
            language='json'
            options={{
              readOnly: isLocked(model, field),
              ariaLabel: field.label,
            }}
          />
        </Suspense>
        {model.errors[key] && (
          <SettingNote tone='error'>{model.errors[key]}</SettingNote>
        )}
      </WideRow>
    );
  const width =
    kind === 'boolean'
      ? {}
      : {
          width:
            field.namespace === 'dcc' || key === 'runtime.time_zone'
              ? 320
              : 220,
        };
  return (
    <SettingRow
      field={key}
      label={rowLabels[key] ?? field.label}
      description={describe(model, field)}
      {...width}
    >
      <FieldControl model={model} field={field} />
    </SettingRow>
  );
}

export const OomLimitWarning = () => (
  <SettingNote>
    Порог не ниже лимита контейнера: память может закончиться раньше, чем
    сработает защита.
  </SettingNote>
);

export function RuntimeEditor({
  model,
  section,
  oomWarning = false,
}: {
  model: RuntimeDrafts;
  section: RuntimeSection;
  /** The guard threshold is not below the worker memory limit. */
  oomWarning?: boolean;
}) {
  if (model.error)
    return (
      <SettingsBody>
        <SettingNote tone='error'>{model.error.message}</SettingNote>
      </SettingsBody>
    );
  if (model.loading)
    return (
      <SettingsBody sx={{ pt: '16px' }}>
        <CircularProgress size={20} />
      </SettingsBody>
    );
  const fields = model.fields
    .filter(field => field.section === section)
    .sort(compareFields);
  const dirty = model.dirty(section);
  const shown = groups
    .filter(group => group.section === section)
    .map(group => ({ ...group, fields: fields.filter(group.has) }));
  // Settings that a newer backend adds still get a place.
  const rest = fields.filter(
    field => !shown.some(group => group.fields.includes(field))
  );
  const rows = (list: RuntimeField[]) =>
    list.map(field => (
      <FieldRow
        key={field.key}
        model={model}
        field={field}
        oomWarning={oomWarning}
      />
    ));
  return (
    <>
      <SettingsBody>
        {!fields.length && (
          <SettingNote tone='info'>
            В этой версии DVT здесь нет настроек.
          </SettingNote>
        )}
        {shown.map((group, index) => {
          if (!group.fields.length) return null;
          const credentials = group.fields.filter(field =>
            account.includes(field.key)
          );
          return (
            <SettingGroup
              key={index}
              title={group.title}
              description={group.description}
            >
              {rows(group.fields.filter(field => !credentials.includes(field)))}
              {credentials.length > 0 && (
                <SettingRow
                  label='Учётная запись'
                  description='С ней DVT подключается к DCC'
                  width={320}
                  alignTop
                >
                  <Box sx={{ display: 'grid', gap: '10px' }}>
                    {credentials.map(field => (
                      <Box
                        key={field.key}
                        id={settingRowId(field.key)}
                        tabIndex={-1}
                        sx={spotlight('-6px -10px -10px')}
                      >
                        <CaptionedField label={rowLabels[field.key]}>
                          <FieldControl model={model} field={field} />
                        </CaptionedField>
                      </Box>
                    ))}
                  </Box>
                </SettingRow>
              )}
            </SettingGroup>
          );
        })}
        {rest.length > 0 && (
          <SettingGroup
            title={rest.length < fields.length ? 'Другое' : undefined}
          >
            {rows(rest)}
          </SettingGroup>
        )}
      </SettingsBody>
      <SettingsActions
        hint='Без перезапуска сервисов'
        error={
          model.saveError?.section === section
            ? model.saveError.message
            : undefined
        }
        dirty={dirty.length > 0}
        disabled={dirty.some(field => !!model.errors[field.key])}
        pending={model.saving}
        action='Сохранить'
        onSubmit={() => void model.save(section)}
        onDiscard={() => model.discard(section)}
      />
    </>
  );
}
