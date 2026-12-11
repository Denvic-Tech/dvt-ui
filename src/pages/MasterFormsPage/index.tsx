import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';

import { useListMasterFormsQuery } from '@/entities/master-form';

import type { MasterFormSummarySchema } from '@/shared/gatewayClient';
import {
  Alert,
  Button,
  Input,
  Page,
  Panel,
  Skeleton,
} from '@/shared/ui/primitives';

import { CreateMasterFormDialog } from './ui/CreateMasterFormDialog';
import { DeleteMasterFormDialog } from './ui/DeleteMasterFormDialog';
import { MasterFormsTable } from './ui/MasterFormsTable';

type CatalogDialog =
  | { type: 'create'; source?: MasterFormSummarySchema }
  | { type: 'delete'; form: MasterFormSummarySchema['form'] };

export default function MasterFormsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<CatalogDialog | null>(null);
  const searchTerm = search.trim();
  const {
    currentData: forms,
    isFetching,
    isError,
    refetch,
  } = useListMasterFormsQuery({ search: searchTerm });

  const closeDialog = () => setDialog(null);

  return (
    <Page size='narrow' sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack spacing={2.5}>
        <Panel padding='lg'>
          <Stack spacing={2}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              alignItems={{ sm: 'flex-start' }}
              justifyContent='space-between'
              spacing={2}
            >
              <Stack spacing={0.5}>
                <Typography component='h1' variant='h4'>
                  Мастер-формы
                </Typography>
                <Typography color='text.secondary'>
                  Справочники и таблицы организации для ETL-пайплайнов
                </Typography>
              </Stack>
              <Button
                startIcon={<IconPlus size={18} />}
                onClick={() => setDialog({ type: 'create' })}
              >
                Создать мастер-форму
              </Button>
            </Stack>
            <Input
              label='Поиск мастер-форм'
              type='search'
              value={search}
              onChange={event => setSearch(event.target.value)}
              startAdornment={<IconSearch size={18} />}
              sx={{ maxWidth: 420 }}
            />
          </Stack>
        </Panel>

        {isError && (
          <Alert
            variant='destructive'
            action={
              <Button size='sm' variant='ghost' onClick={() => void refetch()}>
                Повторить
              </Button>
            }
          >
            Не удалось загрузить список мастер-форм.
          </Alert>
        )}
        {forms?.length ? (
          <MasterFormsTable
            forms={forms}
            onClone={source => setDialog({ type: 'create', source })}
            onDelete={form => setDialog({ type: 'delete', form })}
          />
        ) : isFetching ? (
          <Panel aria-busy='true' aria-label='Загрузка мастер-форм'>
            <Skeleton rows={4} columns={5} />
          </Panel>
        ) : !isError ? (
          <Panel padding='lg'>
            <Typography color='text.secondary'>
              {searchTerm
                ? 'Мастер-формы не найдены.'
                : 'Мастер-форм пока нет.'}
            </Typography>
          </Panel>
        ) : null}
      </Stack>

      {dialog?.type === 'create' && (
        <CreateMasterFormDialog
          initialSource={dialog.source ?? null}
          onClose={closeDialog}
          onCreated={(formId, isClone) => {
            navigate(
              `/master-forms/${encodeURIComponent(formId)}${isClone ? '' : '?tab=fields'}`
            );
          }}
        />
      )}
      {dialog?.type === 'delete' && (
        <DeleteMasterFormDialog form={dialog.form} onClose={closeDialog} />
      )}
    </Page>
  );
}
