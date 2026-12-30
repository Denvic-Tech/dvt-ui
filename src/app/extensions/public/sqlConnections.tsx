import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Autocomplete,
  Button,
  createFilterOptions,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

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

import {
  matchSummary,
  publicAddresses,
  type SqlConnectionOption,
  sqlConnectionOptions,
} from './sqlConnectionOptions';

const filterOptions = createFilterOptions<SqlConnectionOption>({
  stringify: item => [item.label, item.details].join(' '),
});

// One source for the ready picker and for editors that draw their own select.
const useSqlCatalog = (enabled: boolean) => {
  const { connections, types, loadingState, fetchCatalog, fetchConnections } =
    useConnections();
  // A failed create or connection check must not invalidate a loaded list.
  const { listFailed, catalogFailed, isFetching, isFetchingCatalog } =
    loadingState;
  const needsCatalog = !types.length || catalogFailed;
  const started = useRef(false);

  useEffect(() => {
    if (!enabled || started.current) return;
    started.current = true;
    if (!isFetching) void fetchConnections();
    if (needsCatalog && !isFetchingCatalog) void fetchCatalog();
  }, [
    enabled,
    fetchCatalog,
    fetchConnections,
    isFetching,
    isFetchingCatalog,
    needsCatalog,
  ]);

  const rows = useMemo(
    () =>
      listFailed
        ? []
        : connections.filter(
            c => c.kind === 'sql' && !c.deleted_at && !isBrokenConnection(c)
          ),
    [connections, listFailed]
  );
  const usableTypes = useMemo(
    () => (catalogFailed ? [] : types),
    [catalogFailed, types]
  );
  const refresh = useCallback(() => {
    void fetchConnections();
    if (needsCatalog) void fetchCatalog();
  }, [fetchCatalog, fetchConnections, needsCatalog]);
  const canCreate = useCallback(
    (prefill?: SqlConnectionPrefill) =>
      !!sqlTypeForDraft(usableTypes, prefill ?? {}),
    [usableTypes]
  );

  return {
    rows,
    types: usableTypes,
    listFailed,
    catalogFailed,
    isFetching,
    isFetchingCatalog,
    refresh,
    canCreate,
  };
};

// The list for editors that draw their own select. Public fields only, never credentials.
export const useSqlConnections = (enabled = true): ExtensionSqlConnections => {
  const {
    rows,
    types,
    isFetching,
    listFailed,
    catalogFailed,
    refresh,
    canCreate,
  } = useSqlCatalog(enabled);
  const items = useMemo(() => {
    const addresses = publicAddresses(rows, types);
    return rows.map(({ id, name, type, updated_at }, index) => ({
      id,
      name,
      type,
      updated: updated_at,
      ...addresses[index]!,
    }));
  }, [rows, types]);

  return {
    items,
    isLoading: isFetching,
    isFailed: listFailed || catalogFailed,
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
    rows,
    types,
    listFailed,
    catalogFailed,
    isFetching,
    isFetchingCatalog,
    refresh,
    canCreate: canCreateFrom,
  } = useSqlCatalog(!disabled);
  const [form, setForm] = useState<SqlConnectionPrefill | null>(null);
  const activeForm = useRef(form);
  useEffect(() => {
    activeForm.current = disabled ? null : form;
    return () => {
      activeForm.current = null;
    };
  }, [disabled, form]);

  const options = useMemo(
    () => sqlConnectionOptions(rows, types, prefill),
    [rows, types, prefill]
  );
  const selected = options.find(item => item.id === value) ?? null;
  const missing = !!value && !selected && !isFetching;
  const canCreate = !disabled && canCreateFrom();
  const canPrefill = prefill && canCreateFrom(prefill);

  const showHints =
    !disabled &&
    !value &&
    !!prefill?.type &&
    !listFailed &&
    !catalogFailed &&
    !isFetching &&
    !isFetchingCatalog &&
    types.length > 0;

  return (
    <Stack spacing={0.5}>
      <Autocomplete
        size='small'
        disabled={disabled}
        loading={isFetching}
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
              isFetching ||
              isFetchingCatalog
            }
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
