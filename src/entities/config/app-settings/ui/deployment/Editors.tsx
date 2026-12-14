import { Box, Stack, Typography } from '@mui/material';
import { IconArrowRight, IconPlus, IconTrash } from '@tabler/icons-react';

import type { HostInterface } from '@/shared/gatewayClient';
import {
  Alert,
  Button,
  Field,
  IconButton,
  Input,
} from '@/shared/ui/primitives';

import {
  bindingError,
  type NetworkDraft,
  urlError,
  type WorkerDraft,
  workerError,
  workerKeys,
  workerLabels,
} from '../../model/deployment';
import { Undo } from '../SettingsActions';

type EditorProps<T> = { value: T; initial: T; change: (next: T) => void };
export function WorkerEditor({
  value,
  initial,
  change,
}: EditorProps<WorkerDraft>) {
  const valid = workerKeys.every(k => !workerError(k, value[k]));
  return (
    <Stack gap={2}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
          gap: 2,
        }}
      >
        {workerKeys.map(key => {
          const error = workerError(key, value[key]);
          const changed = value[key] !== initial[key];
          return (
            <Field
              key={key}
              sx={{ gridColumn: key === 'count' ? '1/-1' : 'auto' }}
              htmlFor={key}
              label={workerLabels[key]}
              error={error}
            >
              <Input
                id={key}
                value={value[key]}
                inputProps={{
                  inputMode: key === 'cpu_limit' ? 'decimal' : 'numeric',
                }}
                placeholder={
                  key === 'count' ? 'Обязательно' : 'Без ограничения'
                }
                error={!!error}
                sx={changed ? { bgcolor: 'action.selected' } : {}}
                onChange={e => change({ ...value, [key]: e.target.value })}
              />
              {changed && (
                <Undo
                  label={workerLabels[key]}
                  previous={initial[key] || 'без ограничения'}
                  onUndo={() => change({ ...value, [key]: initial[key] })}
                />
              )}
            </Field>
          );
        })}
      </Box>
      <Typography variant='body2' color='text.secondary'>
        Каждый воркер запускает одну задачу за раз в отдельном контейнере. Новые
        установки начинают с 4 воркеров. Пустое поле снимает ограничение
        ресурса.
      </Typography>
      {valid && (
        <Typography variant='body2'>
          Всего слотов — {Number(value.count)}. Суммарные лимиты CPU —{' '}
          {value.cpu_limit
            ? Number((+value.count * +value.cpu_limit).toFixed(4))
            : 'нет'}
          , памяти —{' '}
          {value.memory_mib ? +value.count * +value.memory_mib + ' МиБ' : 'нет'}
          .
        </Typography>
      )}
      {Number(value.count) === 1 && (
        <Alert variant='warning'>
          При одном воркере вложенная задача не сможет начаться, пока
          родительская ждёт её завершения.
        </Alert>
      )}
    </Stack>
  );
}

export function NetworkEditor({
  value,
  initial,
  change,
  interfaces,
}: EditorProps<NetworkDraft> & { interfaces: HostInterface[] }) {
  const { bindings, public_urls: urls } = value;
  const setBinding = (
    index: number,
    patch: Partial<NetworkDraft['bindings'][number]>
  ) =>
    change({
      ...value,
      bindings: bindings.map((row, i) =>
        i === index ? { ...row, ...patch } : row
      ),
    });
  const suggestions = new Map(
    interfaces.map(({ address, name }) => [address, name])
  );
  suggestions.set('127.0.0.1', 'Только этот хост');
  suggestions.set('0.0.0.0', 'Все интерфейсы IPv4');
  if (interfaces.some(i => i.address.includes(':'))) {
    suggestions.set('::1', 'Только этот хост');
    suggestions.set('::', 'Все интерфейсы IPv6');
  }
  function addBinding() {
    let port = 8080;
    while (bindings.some(b => Number(b.port) === port)) port++;
    change({
      ...value,
      bindings: [...bindings, { address: '127.0.0.1', port: String(port) }],
    });
  }
  return (
    <Stack gap={2}>
      <Stack id='bindings' tabIndex={-1} gap={1.5}>
        <datalist id='interfaces'>
          {Array.from(suggestions, ([ip, name]) => (
            <option key={ip} value={ip}>
              {name}
            </option>
          ))}
        </datalist>
        {bindings.map(({ address, port }, i) => {
          const error = bindingError(value, i);
          const before = initial.bindings[i];
          return (
            <Stack key={i} gap={0.5}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: 'minmax(0,1fr) 80px 32px',
                    sm: 'minmax(0,1fr) 110px 80px 32px',
                  },
                  gap: 1.25,
                  alignItems: 'end',
                }}
              >
                <Field label='IP хоста' htmlFor={'address-' + i}>
                  <Input
                    id={'address-' + i}
                    inputProps={{
                      list: 'interfaces',
                      'aria-label': 'IP хоста ' + (i + 1),
                    }}
                    autoComplete='off'
                    value={address}
                    onChange={e => setBinding(i, { address: e.target.value })}
                    error={!address.trim()}
                    sx={
                      before?.address !== address
                        ? { bgcolor: 'action.selected' }
                        : {}
                    }
                  />
                </Field>
                <Field label='Порт' htmlFor={'port-' + i}>
                  <Input
                    id={'port-' + i}
                    inputProps={{
                      inputMode: 'numeric',
                      maxLength: 5,
                      'aria-label': 'Порт ' + (i + 1),
                    }}
                    value={port}
                    onChange={e => setBinding(i, { port: e.target.value })}
                    error={!!error}
                    sx={
                      before?.port !== port
                        ? { bgcolor: 'action.selected' }
                        : {}
                    }
                  />
                </Field>
                <Stack
                  display={{ xs: 'none', sm: 'flex' }}
                  direction='row'
                  alignItems='center'
                  height={38}
                  color='text.secondary'
                  gap={1}
                >
                  <IconArrowRight size={15} />
                  80
                </Stack>
                <IconButton
                  aria-label={'Удалить привязку ' + (i + 1)}
                  disabled={bindings.length === 1}
                  onClick={() =>
                    change({
                      ...value,
                      bindings: bindings.filter((_, j) => j !== i),
                    })
                  }
                >
                  <IconTrash size={17} />
                </IconButton>
              </Box>
              {error && (
                <Typography role='alert' color='error' fontSize={13}>
                  {error}
                </Typography>
              )}
              {suggestions.has(address) && (
                <Typography variant='caption' color='text.secondary'>
                  {suggestions.get(address)}
                </Typography>
              )}
              {before && before.address !== address && (
                <Undo
                  label={'IP ' + (i + 1)}
                  previous={before.address}
                  onUndo={() => setBinding(i, { address: before.address })}
                />
              )}
              {before && before.port !== port && (
                <Undo
                  label={'Порт ' + (i + 1)}
                  previous={before.port}
                  onUndo={() => setBinding(i, { port: before.port })}
                />
              )}
            </Stack>
          );
        })}
        <Button
          size='sm'
          variant='ghost'
          sx={{ alignSelf: 'start', color: 'primary.main' }}
          startIcon={<IconPlus size={16} />}
          disabled={bindings.length >= 128}
          onClick={addBinding}
        >
          Добавить привязку
        </Button>
        {bindings.some(b => ['0.0.0.0', '::'].includes(b.address)) && (
          <Alert variant='warning'>
            Все интерфейсы включают и внешние сети. Проверьте, кому станет
            доступен DVT.
          </Alert>
        )}
        {bindings.every(
          b => b.address.startsWith('127.') || b.address === '::1'
        ) && (
          <Alert variant='warning'>
            Напрямую открыть DVT можно будет только на этом хосте.
          </Alert>
        )}
      </Stack>
      <Stack id='public_urls' tabIndex={-1} gap={1}>
        <Typography variant='body2' color='text.secondary'>
          Укажите адреса, по которым пользователи открывают DVT. При прямом
          доступе обновите адрес и порт. За обратным прокси или NAT сохраните
          внешний адрес, если он не изменился.
        </Typography>
        {urls.map((url, i) => {
          const before = initial.public_urls[i];
          const error = urlError(value, i);
          const setUrl = (next: string) =>
            change({
              ...value,
              public_urls: urls.map((u, j) => (j === i ? next : u)),
            });
          return (
            <Field
              key={i}
              label={
                i === 0 ? 'Основной адрес DVT' : 'Дополнительный адрес ' + i
              }
              htmlFor={'url-' + i}
              error={error}
            >
              <Stack direction='row' alignItems='center' gap={1}>
                <Input
                  id={'url-' + i}
                  value={url}
                  placeholder='https://dvt.example.com'
                  error={!!error}
                  onChange={e => setUrl(e.target.value)}
                />
                <IconButton
                  aria-label={'Удалить адрес ' + (i + 1)}
                  disabled={urls.length === 1}
                  onClick={() =>
                    change({
                      ...value,
                      public_urls: urls.filter((_, j) => j !== i),
                    })
                  }
                >
                  <IconTrash size={17} />
                </IconButton>
              </Stack>
              {before && before !== url && (
                <Undo
                  label={'Адрес ' + (i + 1)}
                  previous={before}
                  onUndo={() => setUrl(before)}
                />
              )}
            </Field>
          );
        })}
        <Button
          variant='ghost'
          size='sm'
          sx={{ alignSelf: 'start', color: 'primary.main' }}
          startIcon={<IconPlus size={16} />}
          disabled={urls.length >= 32}
          onClick={() => change({ ...value, public_urls: [...urls, ''] })}
        >
          Добавить адрес
        </Button>
      </Stack>
    </Stack>
  );
}
