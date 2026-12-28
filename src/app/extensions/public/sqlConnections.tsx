import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Autocomplete, Button, Stack, TextField } from '@mui/material';

import type {
  ExtensionSqlConnectionCreateDialogProps,
  ExtensionSqlConnectionPickerProps,
  ExtensionSqlConnections,
} from '@/app/extensions/types';

import {
  DatabaseConnectionCreateUpdateModal,
  isBrokenConnection,
  type SqlConnectionPrefill,
  useConnections,
} from '@/entities/data/db-connection';
import { sqlTypeForDraft } from '@/entities/data/db-connection/model/sqlPrefill';

// The list for editors that draw their own select. Public fields only, never credentials.
export const useSqlConnections = (enabled = true): ExtensionSqlConnections => {
  const {
    connections,
    types,
    loadingState,
    error,
    fetchCatalog,
    fetchConnections,
  } = useConnections();
  const started = useRef(false);

  useEffect(() => {
    if (!enabled || started.current) return;
    started.current = true;
    if (!loadingState.isFetching) void fetchConnections();
    if (!types.length && !loadingState.isFetchingCatalog) void fetchCatalog();
  }, [enabled, fetchCatalog, fetchConnections, loadingState, types.length]);

  const items = useMemo(
    () =>
      connections
        .filter(c => c.kind === 'sql' && !c.deleted_at && !isBrokenConnection(c))
        .map(({ id, name, type }) => ({ id, name, type })),
    [connections]
  );
  const refresh = useCallback(() => {
    void fetchConnections();
    if (!types.length) void fetchCatalog();
  }, [fetchCatalog, fetchConnections, types.length]);
  const canCreate = useCallback(
    (prefill?: SqlConnectionPrefill) => !!sqlTypeForDraft(types, prefill ?? {}),
    [types]
  );

  return {
    items,
    isLoading: loadingState.isFetching,
    isFailed: !!error,
    refresh,
    canCreate,
  };
};

// The standard DVT form owns credentials. Mount to open, unmount to close.
export const SqlConnectionCreateDialog = ({
  prefill,
  onCreated,
  onClose,
}: ExtensionSqlConnectionCreateDialogProps) => {
  const { types } = useConnections();
  const [draft] = useState<SqlConnectionPrefill>(() =>
    prefill && sqlTypeForDraft(types, prefill) ? prefill : {}
  );
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  return (
    <DatabaseConnectionCreateUpdateModal
      open
      sqlCreate={draft}
      onCreated={id => {
        if (mounted.current) onCreated(id);
      }}
      onClose={onClose}
    />
  );
};

export const SqlConnectionPicker = ({
  value,
  onChange,
  disabled = false,
  prefill,
  label = 'SQL-подключение',
}: ExtensionSqlConnectionPickerProps) => {
  const {
    items: options,
    isLoading,
    isFailed,
    refresh,
    canCreate: canCreateFrom,
  } = useSqlConnections(!disabled);
  const [form, setForm] = useState<SqlConnectionPrefill | null>(null);
  const activeForm = useRef(form);
  useEffect(() => {
    activeForm.current = disabled ? null : form;
    return () => {
      activeForm.current = null;
    };
  }, [disabled, form]);

  const selected = options.find(item => item.id === value) ?? null;
  const missing = !!value && !selected && !isLoading;
  const canCreate = !disabled && canCreateFrom();
  const canPrefill = prefill && canCreateFrom(prefill);

  return (
    <Stack spacing={0.5}>
      <Autocomplete
        size='small'
        disabled={disabled}
        loading={isLoading}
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
            error={missing || isFailed}
            helperText={
              isFailed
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
        {(isFailed || missing) && (
          <Button
            size='small'
            disabled={disabled || isLoading}
            onClick={refresh}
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
