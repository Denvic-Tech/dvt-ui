import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Autocomplete,
  Button,
  createFilterOptions,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import type { ExtensionSqlConnectionPickerProps } from '@/app/extensions/types';

import {
  DatabaseConnectionCreateUpdateModal,
  isBrokenConnection,
  type SqlConnectionPrefill,
  useConnections,
} from '@/entities/data/db-connection';
import { sqlTypeForDraft } from '@/entities/data/db-connection/model/sqlPrefill';

import {
  matchSummary,
  type SqlConnectionOption,
  sqlConnectionOptions,
} from './sqlConnectionOptions';

const filterOptions = createFilterOptions<SqlConnectionOption>({
  stringify: item => [item.label, item.details].join(' '),
});

export const SqlConnectionPicker = ({
  value,
  onChange,
  disabled = false,
  prefill,
  label = 'SQL-подключение',
}: ExtensionSqlConnectionPickerProps) => {
  const { connections, types, loadingState, fetchCatalog, fetchConnections } =
    useConnections();
  // A failed create or connection check must not invalidate a loaded list.
  const { listFailed, catalogFailed } = loadingState;
  const [form, setForm] = useState<SqlConnectionPrefill | null>(null);
  const started = useRef(false);
  const activeForm = useRef(form);
  useEffect(() => {
    activeForm.current = disabled ? null : form;
    return () => {
      activeForm.current = null;
    };
  }, [disabled, form]);

  useEffect(() => {
    if (disabled || started.current) return;
    started.current = true;
    if (!loadingState.isFetching) void fetchConnections();
    if ((!types.length || catalogFailed) && !loadingState.isFetchingCatalog)
      void fetchCatalog();
  }, [
    disabled,
    fetchCatalog,
    fetchConnections,
    loadingState,
    types.length,
    catalogFailed,
  ]);

  const options = useMemo(
    () =>
      sqlConnectionOptions(
        listFailed
          ? []
          : connections.filter(
              c => c.kind === 'sql' && !c.deleted_at && !isBrokenConnection(c)
            ),
        catalogFailed ? [] : types,
        prefill
      ),
    [connections, types, prefill, listFailed, catalogFailed]
  );
  const selected = options.find(item => item.id === value) ?? null;
  const missing = !!value && !selected && !loadingState.isFetching;
  const canCreate = !disabled && !catalogFailed && !!sqlTypeForDraft(types, {});
  const canPrefill =
    !catalogFailed && prefill && !!sqlTypeForDraft(types, prefill);

  const showHints =
    !disabled &&
    !value &&
    !!prefill?.type &&
    !listFailed &&
    !catalogFailed &&
    !loadingState.isFetching &&
    !loadingState.isFetchingCatalog &&
    types.length > 0;

  return (
    <Stack spacing={0.5}>
      <Autocomplete
        size='small'
        disabled={disabled}
        loading={loadingState.isFetching}
        loadingText='Загрузка подключений…'
        noOptionsText='Нет доступных SQL-подключений'
        options={options}
        getOptionLabel={item => item.label}
        filterOptions={filterOptions}
        getOptionKey={item => item.id}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        renderOption={({ key, ...props }, item) => (
          <li key={key} {...props}>
            <Stack sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <Typography variant='body2'>{item.label}</Typography>
              {item.details && (
                <Typography variant='caption' color='text.secondary'>
                  {item.details}
                </Typography>
              )}
              {item.reason && (
                <Typography
                  variant='caption'
                  color={item.rank > 1 ? 'primary.main' : 'text.secondary'}
                >
                  {item.reason}
                </Typography>
              )}
            </Stack>
          </li>
        )}
        value={selected}
        onChange={(_, item) => onChange(item?.id ?? null)}
        renderInput={({ InputLabelProps: _inputLabelProps, ...params }) => (
          <TextField
            {...params}
            size='small'
            label={label}
            error={missing || listFailed}
            helperText={
              listFailed
                ? 'Не удалось загрузить подключения.'
                : catalogFailed
                  ? 'Не удалось загрузить параметры СУБД.'
                  : missing
                    ? 'Сохранённое подключение недоступно. Выберите другое.'
                    : showHints
                      ? matchSummary(options, !!canPrefill)
                      : null
            }
          />
        )}
      />
      <Stack direction='row' flexWrap='wrap' gap={1}>
        <Button size='small' disabled={!canCreate} onClick={() => setForm({})}>
          Создать вручную
        </Button>
        {canPrefill && (
          <Button
            size='small'
            disabled={!canCreate}
            onClick={() => setForm(prefill)}
          >
            Создать с предзаполнением
          </Button>
        )}
        {(listFailed || catalogFailed || missing) && (
          <Button
            size='small'
            disabled={
              disabled ||
              loadingState.isFetching ||
              loadingState.isFetchingCatalog
            }
            onClick={() => {
              void fetchConnections();
              if (!types.length || catalogFailed) void fetchCatalog();
            }}
          >
            Обновить список
          </Button>
        )}
      </Stack>
      {form && (
        <DatabaseConnectionCreateUpdateModal
          open
          sqlCreate={form}
          onCreated={id => {
            if (activeForm.current === form) onChange(id);
          }}
          onClose={() =>
            setForm(current => (current === form ? null : current))
          }
        />
      )}
    </Stack>
  );
};
