import { useEffect, useId, useState } from 'react';
import { Autocomplete, Box, Link, TextField, Typography } from '@mui/material';

import type { NodeModalExtensionProps } from '@/app/providers/node-extensions/lib/types';

import { DataPreviewTableSkeleton } from '@/features/node/data-preview-table';

import {
  useGetMasterFormQuery,
  useListMasterFormsQuery,
  useListMasterFormVersionsQuery,
} from '@/entities/master-form';

import type {
  MasterFormSummarySchema,
  MasterFormVersionReadSchema,
} from '@/shared/gatewayClient';
import { Alert, Field, Select } from '@/shared/ui/primitives';
import { textFieldControlSx } from '@/shared/ui/primitives/components/control-styles';
import type { SelectOption } from '@/shared/ui/primitives/components/select';

import { ReadMasterFormPreview } from './ReadMasterFormPreview';

type ReadMasterFormInputData = {
  form_id?: string | null;
  version_number?: number | null;
};

const ACTIVE_VERSION = 'active';

const formatVersion = (
  version: MasterFormVersionReadSchema,
  separator = ' · '
) =>
  `v${version.version_number}${version.version_tag ? `${separator}${version.version_tag}` : ''}`;

const describeForm = ({ active_version, row_count }: MasterFormSummarySchema) =>
  `${active_version ? formatVersion(active_version) : 'Нет активной версии'} · Строк: ${row_count}`;

const versionLabel = (text: string) => (
  <Typography component='span' title={text} noWrap>
    {text}
  </Typography>
);

export const ReadMasterFormModal = ({
  localInputData,
  setLocalInputData,
  setValidationCallback,
}: NodeModalExtensionProps<ReadMasterFormInputData>) => {
  const versionLabelId = useId();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [selectedOption, setSelectedOption] =
    useState<MasterFormSummarySchema | null>(null);
  const formId =
    typeof localInputData?.form_id === 'string'
      ? localInputData.form_id.trim()
      : '';
  const pinnedVersion = localInputData?.version_number ?? null;

  useEffect(() => {
    const timeout = window.setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  useEffect(() => {
    setValidationCallback?.(() => () => Boolean(formId));
  }, [formId, setValidationCallback]);

  const formList = useListMasterFormsQuery(search ? { search } : undefined);
  const formDetails = useGetMasterFormQuery(formId, { skip: !formId });
  const formVersions = useListMasterFormVersionsQuery(formId, {
    skip: !formId,
  });
  const forms = formList.currentData ?? [];
  const listedForm = forms.find(option => option.form.id === formId);
  const selectedForm =
    formDetails.currentData ??
    listedForm ??
    (selectedOption?.form.id === formId ? selectedOption : null);
  const options =
    selectedForm && !listedForm ? [selectedForm, ...forms] : forms;

  const detailError = formDetails.error;
  const formMissing =
    !!detailError && 'status' in detailError && detailError.status === 404;
  const activeVersion =
    selectedForm?.active_version ??
    formVersions.currentData?.find(version => version.status === 'ACTIVE');
  const publishedVersions = (
    formVersions.currentData ?? (activeVersion ? [activeVersion] : [])
  ).filter(version => version.status !== 'MIGRATING');
  const resolvedVersion =
    pinnedVersion === null
      ? activeVersion
      : publishedVersions.find(
          version => version.version_number === pinnedVersion
        );
  const unresolvedPin = pinnedVersion !== null && !resolvedVersion;
  const missingPin =
    unresolvedPin && !!formVersions.currentData && !formVersions.isFetching;
  const versionOptions: SelectOption[] = [
    {
      value: ACTIVE_VERSION,
      label: versionLabel(
        activeVersion
          ? `Последняя активная версия (v${activeVersion.version_number})`
          : 'Последняя активная версия'
      ),
    },
    ...publishedVersions.map(version => ({
      value: String(version.version_number),
      label: versionLabel(
        `${formatVersion(version, ' — ')} (${version.status === 'ACTIVE' ? 'активна' : 'заблокирована'})`
      ),
    })),
  ];
  if (unresolvedPin) {
    versionOptions.push({
      value: String(pinnedVersion),
      label: `v${pinnedVersion}`,
      disabled: true,
    });
  }

  return (
    <Box
      sx={{
        display: 'grid',
        height: '100%',
        overflow: 'auto',
        gridTemplateColumns: {
          xs: 'minmax(0, 1fr)',
          md: 'minmax(352px, 34%) minmax(0, 1fr)',
        },
        gridTemplateRows: { xs: 'auto 1fr', md: 'minmax(0, 1fr)' },
      }}
    >
      <Box
        sx={{
          display: 'grid',
          alignContent: 'start',
          gridTemplateColumns: 'minmax(0, 1fr)',
          overflow: { md: 'auto' },
          p: 2.5,
          gap: 2,
          borderRight: { md: 1 },
          borderColor: { md: 'divider' },
        }}
      >
        <Autocomplete
          fullWidth
          size='small'
          options={options}
          value={selectedForm}
          getOptionLabel={option => option.form.name}
          getOptionKey={option => option.form.id}
          isOptionEqualToValue={(option, value) =>
            option.form.id === value.form.id
          }
          onInputChange={(_event, value, reason) =>
            setSearchInput(reason === 'input' ? value : '')
          }
          onChange={(_event, option) => {
            setSelectedOption(option);
            const nextId = option?.form.id ?? null;
            if (nextId !== (formId || null)) {
              setLocalInputData(prev => ({
                ...prev,
                form_id: nextId,
                version_number: null,
              }));
            }
          }}
          loading={formList.isFetching}
          loadingText='Загрузка мастер-форм…'
          noOptionsText='Мастер-формы не найдены'
          renderOption={({ key, ...props }, option) => (
            <Box key={key} component='li' {...props}>
              <Box>
                <Typography variant='body2'>{option.form.name}</Typography>
                <Typography variant='caption' color='text.secondary'>
                  {describeForm(option)}
                </Typography>
              </Box>
            </Box>
          )}
          renderInput={({ InputLabelProps: _labelProps, ...params }) => (
            <TextField
              {...params}
              size='small'
              label='Мастер-форма'
              error={!formId}
              helperText={
                formId
                  ? selectedForm && describeForm(selectedForm)
                  : 'Выберите мастер-форму'
              }
              sx={textFieldControlSx}
            />
          )}
        />
        {formList.isError && (
          <Alert variant='warning'>
            Не удалось загрузить список мастер-форм.
          </Alert>
        )}

        <Field
          label={<span id={versionLabelId}>Версия</span>}
          contentSx={{ minWidth: 0 }}
        >
          <Select
            labelId={versionLabelId}
            value={
              pinnedVersion === null ? ACTIVE_VERSION : String(pinnedVersion)
            }
            options={versionOptions}
            disabled={!formId || formMissing}
            onChange={value =>
              setLocalInputData(prev => ({
                ...prev,
                version_number: value === ACTIVE_VERSION ? null : Number(value),
              }))
            }
          />
        </Field>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
          {formId && (
            <Link
              component='button'
              type='button'
              variant='body2'
              onClick={() => {
                window.open(
                  `/master-forms/${encodeURIComponent(formId)}`,
                  '_blank',
                  'noopener,noreferrer'
                );
              }}
            >
              Открыть мастер-форму ↗
            </Link>
          )}
          <Link
            href='/master-forms'
            target='_blank'
            rel='noopener noreferrer'
            variant='body2'
          >
            Все мастер-формы ↗
          </Link>
        </Box>

        {formMissing ? (
          <Alert variant='warning'>
            Сохранённая мастер-форма не найдена. Выберите другую мастер-форму.
          </Alert>
        ) : formDetails.isError ? (
          <Alert variant='warning'>Не удалось загрузить мастер-форму.</Alert>
        ) : missingPin ? (
          <Alert variant='warning'>
            Опубликованная версия v{pinnedVersion} не найдена. Выберите другую
            версию.
          </Alert>
        ) : formId &&
          pinnedVersion === null &&
          !activeVersion &&
          formDetails.currentData ? (
          <Alert variant='warning'>У мастер-формы нет активной версии.</Alert>
        ) : null}

        {formVersions.isError && !formMissing && (
          <Alert variant='warning'>Не удалось загрузить список версий.</Alert>
        )}
      </Box>

      {formId && !formMissing && (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: { xs: 420, md: 0 },
            pt: 2,
            overflow: 'auto',
          }}
        >
          {resolvedVersion ? (
            <ReadMasterFormPreview
              key={resolvedVersion.id}
              formId={formId}
              version={resolvedVersion}
            />
          ) : formDetails.isFetching || formVersions.isFetching ? (
            <DataPreviewTableSkeleton />
          ) : null}
        </Box>
      )}
    </Box>
  );
};
