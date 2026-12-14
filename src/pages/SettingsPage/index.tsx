import { useEffect, useState } from 'react';
import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import {
  IconAdjustmentsHorizontal,
  IconCpu,
  IconHistory,
  IconNetwork,
  IconPlugConnected,
  IconRobot,
  IconSearch,
  IconShieldCheck,
  IconTool,
} from '@tabler/icons-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';

import { OperatorUpdatePanel } from '@/widgets/profile/system-update-panel';

import {
  DeploymentEditor,
  History,
  ManagerUnavailable,
  OperationStatus,
  ReviewDialog,
  RuntimeEditor,
  type RuntimeSection,
  useDeployment,
  useRuntimeDrafts,
  workerKeys,
  workerLabels,
} from '@/entities/config/app-settings';
import { normalizeRole, useCurrentUser } from '@/entities/user';

import type { UserReadSchema } from '@/shared/gatewayClient';
import { useConfirmDraftLeave } from '@/shared/lib/useConfirmDraftLeave';
import { Alert, Button, Input, Panel } from '@/shared/ui/primitives';

const sections = [
  {
    id: 'network',
    label: 'Сеть',
    icon: IconNetwork,
    help: 'Публикация DVT на одном или нескольких адресах хоста. Каждая привязка ведёт на порт HTTP 80 прокси.',
  },
  {
    id: 'execution',
    label: 'Выполнение и ресурсы',
    icon: IconCpu,
    help: 'Количество параллельных задач, ресурсы контейнеров и правила остановки задач.',
  },
  {
    id: 'general',
    label: 'Общие',
    icon: IconAdjustmentsHorizontal,
    help: 'Параметры обработки данных и ограничения мастер-форм.',
  },
  {
    id: 'integrations',
    label: 'Интеграции',
    icon: IconPlugConnected,
    help: 'Подключение к DCC для всей установки.',
  },
  {
    id: 'ai',
    label: 'AI и MCP',
    icon: IconRobot,
    help: 'Доступ AI-агентов к проектам и данным DVT.',
  },
  {
    id: 'maintenance',
    label: 'Обслуживание',
    icon: IconTool,
    help: 'Обновление DVT и управление текущей операцией.',
  },
  {
    id: 'history',
    label: 'История',
    icon: IconHistory,
    help: 'Предыдущие значения загружаются в черновик. После проверки сохраните их или примените как новое изменение. Результаты выполнения задач сохранятся.',
  },
] as const;
const fields = [
  {
    section: 'network',
    label: 'IP хоста и порт',
    id: 'bindings',
    terms: 'привязка интерфейс прокси IP port binding proxy HTTP address',
  },
  {
    section: 'network',
    label: 'Основной адрес DVT',
    id: 'public_urls',
    terms: 'браузер NAT URL origin адреса',
  },
  ...workerKeys.map(key => ({
    section: 'execution',
    label: workerLabels[key],
    id: key,
    terms: {
      count: 'воркеры worker replicas реплики параллельные задачи слоты',
      cpu_limit: 'cpu ядра процессор',
      memory_mib: 'ram memory память',
    }[key],
  })),
];
function Settings({ user }: { user: UserReadSchema }) {
  const d = useDeployment();
  const runtime = useRuntimeDrafts();
  const { pathname, hash, search, key } = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const section =
    sections.find(item => pathname === '/settings/' + item.id) ?? sections[0];
  const id = section.id;
  const policy =
    id === 'execution' && new URLSearchParams(search).get('group') === 'policy';
  const edited = (target: string) =>
    (target === 'network' && !!d.drafts.network) ||
    (target === 'execution' && !!d.drafts.workers) ||
    runtime.dirty(target).length > 0;
  useConfirmDraftLeave(
    !!(d.drafts.network || d.drafts.workers || runtime.pending),
    'В настройках есть несохранённые изменения. Уйти и потерять их?',
    '/settings'
  );
  const go = (target: string, field?: string) => {
    setQuery('');
    const group =
      target === 'execution' && field && !workerKeys.some(k => k === field)
        ? '?group=policy'
        : '';
    navigate('/settings/' + target + group + (field ? '#' + field : ''));
  };
  const q = query.trim().toLowerCase();
  const results = [
    ...fields,
    ...runtime.fields.map(field => ({
      section: field.section,
      label: field.label,
      id: field.key,
      terms: [field.description, field.key, field.keywords].join(' '),
    })),
  ].filter(item => (item.label + ' ' + item.terms).toLowerCase().includes(q));
  const matches = sections.filter(
    item => !q || (item.label + ' ' + item.help).toLowerCase().includes(q)
  );
  const deploymentLoaded = Boolean(d.live);
  useEffect(() => {
    if (!hash) {
      document.getElementById('settings-content')?.scrollTo?.(0, 0);
      return;
    }
    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    const control =
      target.querySelector<HTMLElement>(
        'input:enabled,button:enabled,[role="combobox"]'
      ) ?? target;
    control.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: 'center' });
  }, [key, hash, deploymentLoaded, runtime.loading]);
  const guard = runtime.values['runtime.oom_guard'];
  const current = runtime.initial['runtime.oom_guard'];
  const memory = d.drafts.workers?.memory_mib ?? d.live?.workers.memory_mib;
  const warn = [guard, current].some(
    rule =>
      typeof rule === 'object' &&
      rule.mode === 'WORKER_THRESHOLD' &&
      rule.worker_threshold_type === 'ABSOLUTE_MB' &&
      [memory, d.live?.workers.memory_mib].some(
        mib => !!mib && Number(rule.worker_threshold_mb) >= Number(mib)
      )
  );
  return (
    <Panel
      sx={{
        p: 0,
        height: '100%',
        maxWidth: 1180,
        mx: 'auto',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '258px minmax(0,1fr)' },
        gridTemplateRows: { xs: 'auto minmax(0,1fr)', md: 'minmax(0,1fr)' },
        background: 'none',
        bgcolor: 'background.paper',
        borderRadius: '14px',
      }}
    >
      <Stack
        component='aside'
        sx={{
          p: { xs: 1.5, md: 2 },
          gap: 1.5,
          bgcolor: 'background.default',
          overflow: 'auto',
          maxHeight: { xs: '32vh', md: 'none' },
          borderRight: { md: 1 },
          borderBottom: { xs: 1, md: 0 },
          borderColor: { xs: 'divider', md: 'divider' },
        }}
      >
        <Typography
          component='h1'
          fontSize={17}
          fontWeight={650}
          sx={{ px: 1, display: { xs: 'none', md: 'block' } }}
        >
          Настройки
        </Typography>
        <Input
          type='search'
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder='Поиск настроек'
          inputProps={{ 'aria-label': 'Поиск настроек' }}
          startAdornment={<IconSearch size={17} />}
          onKeyDown={e => {
            if (e.key === 'Escape') setQuery('');
            if (e.key === 'Enter' && q) {
              const first = results[0];
              if (first) go(first.section, first.id);
              else if (matches.length) go(matches[0].id);
            }
          }}
        />
        <Box
          component='nav'
          aria-label='Настройки DVT'
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            flexDirection: { xs: 'row', md: 'column' },
            gap: 0.5,
          }}
        >
          {q &&
            results.map(item => (
              <Button
                key={item.id}
                size='sm'
                variant='ghost'
                sx={{ justifyContent: 'start', textAlign: 'left' }}
                onClick={() => go(item.section, item.id)}
              >
                {item.label}
              </Button>
            ))}
          {matches.map(({ id: target, label, icon: Icon }) => (
            <Button
              key={target}
              variant='ghost'
              aria-current={target === id ? 'page' : undefined}
              onClick={() => go(target)}
              sx={{
                textAlign: 'left',
                justifyContent: 'start',
                gap: 1,
                px: 1,
                fontSize: 13.5,
                minHeight: 38,
                ...(target === id && {
                  bgcolor: 'action.selected',
                  color: 'primary.main',
                  fontWeight: 600,
                }),
              }}
            >
              <Icon size={17} style={{ flexShrink: 0 }} />
              {label}
              {edited(target) && (
                <Box
                  role='img'
                  aria-label='Есть изменения'
                  sx={{
                    ml: 'auto',
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    bgcolor: 'primary.main',
                  }}
                />
              )}
            </Button>
          ))}
          {q && !results.length && !matches.length && (
            <Typography variant='body2' color='text.secondary'>
              Совпадений нет
            </Typography>
          )}
        </Box>
        <Stack
          direction='row'
          alignItems='center'
          gap={1}
          color='text.secondary'
          mt='auto'
          px={1}
          fontSize={13}
          display={{ xs: 'none', md: 'flex' }}
        >
          <IconShieldCheck size={16} />
          Суперадминистратор
        </Stack>
      </Stack>
      <Stack
        component='main'
        id='settings-content'
        sx={{
          overflow: 'auto',
          minWidth: 0,
          overflowWrap: 'anywhere',
          gap: 2.5,
          pt: 3,
          px: { xs: 2, md: 3.5 },
          '& > *': { flexShrink: 0 },
        }}
      >
        <Box>
          <Typography component='h2' fontSize={21} fontWeight={640}>
            {section.label}
          </Typography>
          <Typography mt={0.5} color='text.secondary' variant='body2'>
            {section.help}
          </Typography>
        </Box>
        <OperationStatus deployment={d} />
        {(id === 'network' ||
          id === 'execution' ||
          id === 'history' ||
          d.state?.active) && <ManagerUnavailable deployment={d} />}
        {id === 'execution' && (
          <>
            <Stack direction='row' gap={1} flexWrap='wrap'>
              <Button
                size='sm'
                variant={policy ? 'ghost' : 'subtle'}
                aria-pressed={!policy}
                onClick={() => go('execution')}
              >
                Воркеры{d.drafts.workers ? ' •' : ''}
              </Button>
              <Button
                size='sm'
                variant={policy ? 'subtle' : 'ghost'}
                aria-pressed={policy}
                onClick={() => navigate('/settings/execution?group=policy')}
              >
                Правила выполнения
                {runtime.dirty('execution').length ? ' •' : ''}
              </Button>
            </Stack>
            {warn && (
              <Alert variant='warning'>
                Порог защиты не ниже лимита контейнера. Контейнер может
                исчерпать память раньше, чем сработает защита. Проверьте текущие
                значения и оба черновика перед применением.
              </Alert>
            )}
          </>
        )}
        {id === 'network' || (id === 'execution' && !policy) ? (
          <DeploymentEditor
            key={id}
            deployment={d}
            group={id === 'network' ? 'network' : 'workers'}
          />
        ) : id === 'maintenance' ? (
          <OperatorUpdatePanel currentUser={user} />
        ) : id === 'history' ? (
          <History deployment={d} runtime={runtime} go={go} />
        ) : (
          <RuntimeEditor
            model={runtime}
            section={id satisfies RuntimeSection}
          />
        )}
      </Stack>
      <ReviewDialog deployment={d} />
    </Panel>
  );
}

export default function SettingsPage() {
  const { user, loading } = useCurrentUser();
  if (loading) return <CircularProgress size={22} />;
  if (!user || normalizeRole(user.role) !== 'superadmin')
    return <Navigate replace to='/' />;
  return <Settings key={user.email} user={user} />;
}
