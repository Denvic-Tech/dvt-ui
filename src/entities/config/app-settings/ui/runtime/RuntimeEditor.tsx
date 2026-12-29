import { lazy, Suspense, useState } from 'react';
import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import { IconEye, IconEyeOff } from '@tabler/icons-react';

import { useTimeZone } from '@/entities/user/model/useTimeZone';

import { HeaderCopyChip } from '@/shared/ui/header-copy-chip';
import {
  Alert,
  Button,
  Field,
  IconButton,
  Input,
  Select,
  Switch,
} from '@/shared/ui/primitives';
import { TimeZoneSelect } from '@/shared/ui/time-zone-select';
import { zoneSources } from '@/shared/ui/time-zone-select/sources';

import { normalizeOomGuardSettingsFormValue } from '../../model/adapters';
import type { RuntimeDrafts } from '../../model/hooks/useRuntimeDrafts';
import {
  display,
  type RuntimeField,
  type RuntimeSection,
} from '../../model/runtime';
import type { AppSettingsFormValue } from '../../model/types';
import { SettingsActions, Undo } from '../SettingsActions';

import { OomGuardField } from './OomGuardField';

const CodeEditor = lazy(() =>
  import('@/shared/ui/code-editor').then(m => ({ default: m.CodeEditor }))
);

function SiteTimeZone({
  value,
  onChange,
  disabled,
  error,
}: React.ComponentProps<typeof TimeZoneSelect>) {
  const { instanceSource } = useTimeZone();
  return (
    <Stack spacing={0.5}>
      <TimeZoneSelect
        value={value}
        onChange={onChange}
        disabled={disabled}
        error={error}
      />
      {instanceSource && (
        <Typography variant='caption' color='text.secondary'>
          Источник текущей настройки ·{' '}
          {zoneSources[instanceSource] ?? instanceSource}
        </Typography>
      )}
    </Stack>
  );
}

function FieldControl({
  model,
  field,
}: {
  model: RuntimeDrafts;
  field: RuntimeField;
}) {
  const [visible, setVisible] = useState(false);
  const { key, kind, label } = field;
  const secret = field.secret || kind === 'password';
  const modified = key in model.draft;
  const value = secret ? (model.draft[key] ?? '') : model.values[key];
  const disabled =
    model.saving ||
    !field.runtimeEditable ||
    (key.startsWith('ai_mcp.skills_fetch_') &&
      (model.values['ai_mcp.enabled'] === false ||
        (key === 'ai_mcp.skills_fetch_interval_sec' &&
          model.values['ai_mcp.skills_fetch_enabled'] === false)));
  const error = model.errors[key];
  const change = (next: AppSettingsFormValue) => model.edit(field, next);
  const inputProps = { 'aria-label': label };
  if (!field.runtimeEditable && value && !secret)
    return (
      <HeaderCopyChip
        label='Только чтение'
        value={display(field, value)}
        copyLabel={'Скопировать ' + label}
      />
    );
  if (key === 'runtime.time_zone')
    return (
      <SiteTimeZone
        value={String(value ?? 'UTC')}
        onChange={change}
        disabled={disabled}
        error={error}
      />
    );
  if (kind === 'oom_guard')
    return (
      <OomGuardField
        value={normalizeOomGuardSettingsFormValue(value)}
        error={error}
        disabled={disabled}
        onChange={change}
      />
    );
  if (kind === 'boolean')
    return (
      <Switch
        checked={value === true}
        inputProps={{ ...inputProps, role: 'switch' }}
        disabled={disabled}
        onCheckedChange={change}
      />
    );
  if (kind === 'select')
    return (
      <Select
        value={String(value)}
        options={
          field.nullable
            ? [{ label: 'Не задано', value: '' }, ...field.enumOptions]
            : field.enumOptions
        }
        inputProps={inputProps}
        disabled={disabled}
        error={!!error}
        onChange={change}
      />
    );
  if (kind === 'json')
    return (
      <Suspense fallback={<CircularProgress size={18} />}>
        <CodeEditor
          value={String(value)}
          onChange={change}
          language='json'
          options={{ readOnly: disabled, ariaLabel: label }}
        />
      </Suspense>
    );
  return (
    <>
      <Input
        disabled={disabled}
        value={String(value ?? '')}
        onChange={e => change(e.target.value)}
        type={secret && !visible ? 'password' : 'text'}
        autoComplete={secret ? 'new-password' : 'off'}
        placeholder={
          secret
            ? modified
              ? 'Пароль будет удалён'
              : model.initial[key]
                ? 'Пароль задан'
                : 'Не задан'
            : field.nullable && kind === 'number'
              ? 'Без ограничения'
              : ''
        }
        inputProps={{
          ...inputProps,
          inputMode: kind === 'number' ? 'numeric' : 'text',
        }}
        error={!!error}
        endAdornment={
          secret ? (
            <IconButton
              aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
              onClick={() => setVisible(!visible)}
              disabled={!value}
            >
              {visible ? <IconEyeOff size={17} /> : <IconEye size={17} />}
            </IconButton>
          ) : (
            field.unit
          )
        }
      />
      {secret && field.nullable && model.initial[key] && (
        <Button
          variant='ghost'
          size='xs'
          sx={{ justifySelf: 'start' }}
          disabled={disabled || (modified && !value)}
          onClick={() => model.edit(field, '', true)}
        >
          Удалить пароль
        </Button>
      )}
    </>
  );
}

export function RuntimeEditor({
  model,
  section,
}: {
  model: RuntimeDrafts;
  section: RuntimeSection;
}) {
  const fields = model.fields.filter(field => field.section === section);
  if (model.error)
    return <Alert variant='destructive'>{model.error.message}</Alert>;
  if (model.loading) return <CircularProgress size={22} />;
  if (!fields.length)
    return (
      <Alert>В этой версии DVT нет доступных параметров для раздела.</Alert>
    );
  const dirty = model.dirty(section);
  return (
    <Stack flex={1} gap={2}>
      {fields.map(field => {
        const { key } = field;
        const changed = key in model.draft;
        const limits = [
          field.ge != null ? 'от ' + field.ge : '',
          field.le != null ? 'до ' + field.le : '',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <Box
            key={key}
            id={key}
            tabIndex={-1}
            sx={
              changed
                ? { pl: 1.5, borderLeft: 2, borderColor: 'primary.main' }
                : {}
            }
          >
            <Field
              label={field.label}
              required={field.required}
              error={field.kind !== 'oom_guard' && model.errors[key]}
              description={[
                field.description,
                limits ? 'Допустимо ' + limits : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <FieldControl model={model} field={field} />
            </Field>
            {changed && (
              <Undo
                label={field.label}
                previous={display(field, model.initial[key])}
                onUndo={() => model.edit(field, undefined)}
              />
            )}
          </Box>
        );
      })}
      {model.saveError?.section === section && (
        <Alert variant='destructive'>{model.saveError.message}</Alert>
      )}
      <Box flex={1} />
      <SettingsActions
        dirty={!!dirty.length}
        disabled={dirty.some(field => !!model.errors[field.key])}
        pending={model.saving}
        action='Сохранить'
        onSubmit={() => void model.save(section)}
        onDiscard={() => model.discard(section)}
      >
        {model.saved === section
          ? 'Сохранено'
          : section === 'execution'
            ? 'Только правила выполнения'
            : 'Без перезапуска сервисов'}
      </SettingsActions>
    </Stack>
  );
}
