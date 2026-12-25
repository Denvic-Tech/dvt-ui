import { useEffect, useRef, useState } from 'react';
import { Autocomplete, Button, Stack, TextField } from '@mui/material';

import type { ExtensionSqlConnectionPickerProps } from '@/app/extensions/types';

import {
  DatabaseConnectionCreateUpdateModal,
  isBrokenConnection,
  type SqlConnectionPrefill,
  useConnections,
} from '@/entities/data/db-connection';
import { sqlTypeForDraft } from '@/entities/data/db-connection/model/sqlPrefill';

export const SqlConnectionPicker = ({
  value,
  onChange,
  disabled = false,
  prefill,
  label = 'SQL-подключение',
}: ExtensionSqlConnectionPickerProps) => {
  const {
    connections,
    types,
    loadingState,
    error,
    fetchCatalog,
    fetchConnections,
  } = useConnections();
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
    if (!types.length && !loadingState.isFetchingCatalog) void fetchCatalog();
  }, [disabled, fetchCatalog, fetchConnections, loadingState, types.length]);

  const options = connections
    .filter(c => c.kind === 'sql' && !c.deleted_at && !isBrokenConnection(c))
    .map(({ id, name, type }) => ({ id, name, type }));
  const selected = options.find(item => item.id === value) ?? null;
  const missing = !!value && !selected && !loadingState.isFetching;
  const canCreate = !disabled && !!sqlTypeForDraft(types, {});
  const canPrefill = prefill && !!sqlTypeForDraft(types, prefill);

  return (
    <Stack spacing={0.5}>
      <Autocomplete
        size='small'
        disabled={disabled}
        loading={loadingState.isFetching}
        loadingText='Загрузка подключений…'
        noOptionsText='Нет доступных SQL-подключений'
        options={options}
        getOptionLabel={item => `${item.name} (${item.type})`}
        getOptionKey={item => item.id}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        value={selected}
        onChange={(_, item) => onChange(item?.id ?? null)}
        renderInput={({ InputLabelProps: _inputLabelProps, ...params }) => (
          <TextField
            {...params}
            size='small'
            label={label}
            error={missing || !!error}
            helperText={
              error
                ? 'Не удалось загрузить подключения.'
                : missing
                  ? 'Сохранённое подключение недоступно. Выберите другое.'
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
        {(error || missing) && (
          <Button
            size='small'
            disabled={disabled || loadingState.isFetching}
            onClick={() => {
              void fetchConnections();
              if (!types.length) void fetchCatalog();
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
