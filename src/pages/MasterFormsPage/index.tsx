import { useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';

import { TimeZonePreference } from '@/features/profile/time-zone';

import { useListMasterFormsQuery } from '@/entities/master-form';
import { useCurrentUser } from '@/entities/user';

import type { MasterFormSummarySchema } from '@/shared/gatewayClient';
import { can } from '@/shared/lib/permissions';
import {
  Alert,
  Badge,
  Button,
  Input,
  Page,
  Panel,
  Select,
  Skeleton,
} from '@/shared/ui/primitives';

import { CreateMasterFormDialog } from './ui/CreateMasterFormDialog';
import { DeleteMasterFormDialog } from './ui/DeleteMasterFormDialog';
import { MasterFormsTable } from './ui/MasterFormsTable';

const RESULT_LIMIT = 200;
const formFilters = [
  { value: 'all', label: 'Все формы' },
  { value: 'drafts', label: 'Есть черновик' },
  { value: 'empty', label: 'Без строк' },
];
const filtersWithUsage = [
  ...formFilters,
  { value: 'used', label: 'Есть ссылки в проектах' },
  { value: 'unused', label: 'Без прямых ссылок' },
];

function matchesFilter(item: MasterFormSummarySchema, filter: string) {
  switch (filter) {
    case 'drafts':
      return !!item.migrating_version;
    case 'empty':
      return !item.row_count;
    case 'used':
      return (item.reader_project_count ?? 0) > 0;
    case 'unused':
      return item.reader_project_count === 0;
    default:
      return true;
  }
}

type CatalogDialog =
  | { type: 'create'; source?: MasterFormSummarySchema }
  | { type: 'delete'; form: MasterFormSummarySchema['form'] };

export default function MasterFormsPage() {
  const navigate = useNavigate();
  const { user, loading } = useCurrentUser();
  const showProjects = !loading && can(user?.permissions, 'projects');
  const filters = showProjects ? filtersWithUsage : formFilters;
  const [search, setSearch] = useState('');
  const [selectedFilter, setFilter] = useState('all');
  const filter = filters.some(item => item.value === selectedFilter)
    ? selectedFilter
    : 'all';
  const [dialog, setDialog] = useState<CatalogDialog | null>(null);
  const searchTerm = search.trim();
  const {
    currentData: forms,
    isFetching,
    isError,
    refetch,
  } = useListMasterFormsQuery({ search: searchTerm, limit: RESULT_LIMIT });
  const visibleForms = forms?.filter(item => matchesFilter(item, filter));
  const filtered = searchTerm || filter !== 'all';

  const closeDialog = () => setDialog(null);

  return (
    <Page size='narrow' sx={{ px: { xs: 2, sm: 3 }, pb: 3 }}>
      <Stack spacing={1.5}>
        <Panel>
          <Stack direction='row' gap={1.5} alignItems='center' flexWrap='wrap'>
            <Typography component='h1' variant='h5'>
              Мастер-формы
            </Typography>
            {!showProjects && <TimeZonePreference compact />}
            {visibleForms && (
              <Badge aria-label='Показано форм'>{visibleForms.length}</Badge>
            )}
            <Box sx={{ flex: '1 1 230px', maxWidth: 420, ml: 'auto' }}>
              <Input
                inputProps={{ 'aria-label': 'Поиск мастер-форм' }}
                placeholder='Поиск мастер-форм'
                type='search'
                value={search}
                onChange={event => setSearch(event.target.value)}
                startAdornment={<IconSearch size={18} />}
              />
            </Box>
            <Box sx={{ width: 235 }}>
              <Select
                inputProps={{ 'aria-label': 'Фильтр мастер-форм' }}
                value={filter}
                options={filters}
                onChange={setFilter}
              />
            </Box>
            <Button
              startIcon={<IconPlus size={18} />}
              onClick={() => setDialog({ type: 'create' })}
            >
              Создать мастер-форму
            </Button>
          </Stack>
        </Panel>
        {forms?.length === RESULT_LIMIT && (
          <Typography variant='body2' color='text.secondary'>
            Фильтр применяется к первым {RESULT_LIMIT} результатам. Уточните
            поиск, чтобы найти другие формы.
          </Typography>
        )}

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
        {visibleForms?.length ? (
          <MasterFormsTable
            forms={visibleForms}
            showProjects={showProjects}
            onClone={source => setDialog({ type: 'create', source })}
            onDelete={form => setDialog({ type: 'delete', form })}
          />
        ) : isFetching ? (
          <Panel aria-busy='true' aria-label='Загрузка мастер-форм'>
            <Skeleton rows={4} columns={showProjects ? 7 : 6} />
          </Panel>
        ) : !isError ? (
          <Panel padding='lg'>
            <Typography color='text.secondary'>
              {filtered ? 'Мастер-формы не найдены.' : 'Мастер-форм пока нет.'}
            </Typography>
            {filtered ? (
              <Button
                variant='outline'
                size='sm'
                sx={{ mt: 1 }}
                onClick={() => {
                  setFilter('all');
                  setSearch('');
                }}
              >
                Сбросить поиск и фильтр
              </Button>
            ) : (
              <Typography variant='body2' color='text.secondary'>
                Создайте справочник вручную, из Excel или по образцу другой
                формы.
              </Typography>
            )}
          </Panel>
        ) : null}
      </Stack>

      {dialog?.type === 'create' && (
        <CreateMasterFormDialog
          initialSource={dialog.source ?? null}
          onClose={closeDialog}
          onCreated={formId => {
            navigate(`/master-forms/${encodeURIComponent(formId)}`);
          }}
        />
      )}
      {dialog?.type === 'delete' && (
        <DeleteMasterFormDialog
          form={dialog.form}
          showProjects={showProjects}
          onClose={closeDialog}
        />
      )}
    </Page>
  );
}
