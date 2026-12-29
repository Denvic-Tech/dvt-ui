import { z } from 'zod';

import type {
  DeploymentConfig,
  HostInterface,
  NetworkSettings,
  SettingsOperation,
  WorkerSettings,
} from '@/shared/gatewayClient';

export type Group = keyof DeploymentConfig;
export type WorkerDraft = { [K in keyof WorkerSettings]-?: string };
export interface NetworkDraft {
  bindings: { address: string; port: string }[];
  public_urls: string[];
}
export type Drafts = { network: NetworkDraft; workers: WorkerDraft };
export const workerLabels = {
  count: 'Количество воркеров',
  cpu_limit: 'CPU на воркер',
  memory_mib: 'Память на воркер',
};
export const workerKeys = Object.keys(workerLabels) as (keyof WorkerDraft)[];
export function toDraft(config: DeploymentConfig): Drafts {
  const { workers, network } = config;
  return {
    workers: {
      count: String(workers.count),
      cpu_limit: String(workers.cpu_limit ?? ''),
      memory_mib: String(workers.memory_mib ?? ''),
    },
    network: {
      bindings: network.bindings.map(({ address, port }) => ({
        address,
        port: String(port),
      })),
      public_urls: network.public_urls,
    },
  };
}
export function workerError(key: keyof WorkerDraft, value: string) {
  if (key !== 'count' && value === '') return;
  const n = Number(value);
  if (key === 'cpu_limit') {
    if (!/^\d*(\.\d+)?$/.test(value) || !Number.isFinite(n) || n < 0.01)
      return 'Не меньше 0.01';
  } else if (
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(n) ||
    n < (key === 'count' ? 1 : 6)
  ) {
    return key === 'count' ? 'Целое число от 1' : 'Целое число от 6';
  }
  return undefined;
}
export function parseWorkers(values: WorkerDraft): WorkerSettings {
  return {
    count: Number(values.count),
    cpu_limit: values.cpu_limit ? Number(values.cpu_limit) : null,
    memory_mib: values.memory_mib ? Number(values.memory_mib) : null,
  };
}

export function browserOrigin(value: string) {
  try {
    if (value.length > 512 || !/^https?:\/\/[^\s\\/?#@]+\/?$/i.test(value))
      return null;
    const url = new URL(value);
    if (url.port === '0') return null;
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      ['0.0.0.0', '[::]', '*'].includes(url.hostname)
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

const addressSchema = z.union([z.ipv4(), z.ipv6()]);
export const validAddress = (address: string) =>
  addressSchema.safeParse(address.trim()).success;
export function bindingError(values: NetworkDraft, index: number) {
  const { address, port } = values.bindings[index];
  if (!validAddress(address)) return 'Введите IPv4 или IPv6';
  if (!/^\d{1,5}$/.test(port) || +port < 1 || +port > 65535)
    return 'Порт — от 1 до 65535';
  if (
    values.bindings
      .slice(0, index)
      .some(
        row =>
          Number(row.port) === Number(port) &&
          (row.address === address ||
            (row.address.includes(':') === address.includes(':') &&
              [row.address, address].some(
                ip => ip === '0.0.0.0' || ip === '::'
              )))
      )
  )
    return 'Этот порт уже занят другой сетью';
  return undefined;
}
export function urlError(values: NetworkDraft, index: number) {
  const origin = browserOrigin(values.public_urls[index]);
  if (!origin) return 'Адрес с http:// или https://, без пути';
  if (
    index === 0 &&
    origin.startsWith('http:') &&
    values.public_urls.some(url => browserOrigin(url)?.startsWith('https:'))
  )
    return 'Основной адрес должен быть HTTPS, как и один из других';
  if (
    values.public_urls
      .slice(0, index)
      .some(url => browserOrigin(url) === origin)
  )
    return 'Этот адрес уже указан';
  return undefined;
}
export function parseNetwork(values: NetworkDraft): NetworkSettings {
  return {
    bindings: values.bindings.map(({ address, port }) => ({
      address: address.trim(),
      port: Number(port),
    })),
    public_urls: values.public_urls.map(url => browserOrigin(url) ?? url),
  };
}
export function validNetwork(values: NetworkDraft) {
  return (
    values.bindings.length > 0 &&
    values.public_urls.length > 0 &&
    !values.bindings.some((_, i) => bindingError(values, i)) &&
    !values.public_urls.some((_, i) => urlError(values, i))
  );
}

// Docker can report the same bindings in a different order. The primary
// browser origin, however, is determined by its position.
export function hasDrift(
  group: Group,
  expected: DeploymentConfig,
  actual: DeploymentConfig
) {
  if (group === 'workers')
    return workerKeys.some(
      key => (expected.workers[key] ?? null) !== (actual.workers[key] ?? null)
    );
  const bindings = (network: NetworkSettings) =>
    network.bindings.map(({ address, port }) => address + ':' + port).sort();
  return (
    JSON.stringify(bindings(expected.network)) !==
      JSON.stringify(bindings(actual.network)) ||
    JSON.stringify(expected.network.public_urls) !==
      JSON.stringify(actual.network.public_urls)
  );
}

const isLocal = (address: string) =>
  address.startsWith('127.') || address === '::1';
export const isAnyAddress = (address: string) =>
  address === '0.0.0.0' || address === '::';

/** Networks to choose from: interfaces of the host, then the special ones. */
export function networkOptions(interfaces: HostInterface[]) {
  const options = new Map<string, string>();
  interfaces
    .filter(({ address }) => !isLocal(address) && !isAnyAddress(address))
    .forEach(({ address, name }) =>
      options.set(address, name ? name + ' · ' + address : address)
    );
  options.set('127.0.0.1', 'Только этот сервер');
  options.set('0.0.0.0', 'Все сети');
  if (interfaces.some(({ address }) => address.includes(':'))) {
    options.set('::1', 'Только этот сервер, IPv6');
    options.set('::', 'Все сети, IPv6');
  }
  return Array.from(options, ([value, label]) => ({ value, label }));
}
export function bindingName(
  { address, port }: { address: string; port: string | number },
  interfaces: HostInterface[]
) {
  const name = isAnyAddress(address)
    ? 'Все сети'
    : isLocal(address)
      ? 'Только этот сервер'
      : [interfaces.find(i => i.address === address)?.name, address]
          .filter(Boolean)
          .join(' ');
  return name + ', порт ' + port;
}
/** Warns about an address of this host whose port no network opens. */
export function closedPortWarning(
  url: string,
  { bindings }: NetworkDraft,
  interfaces: HostInterface[]
) {
  const match = /^http:\/\/([\d.]+)(?::(\d+))?\/?$/.exec(url);
  if (!match || !interfaces.some(({ address }) => address === match[1])) return;
  const port = match[2] ?? '80';
  return bindings.some(
    row =>
      (row.address === match[1] || row.address === '0.0.0.0') &&
      Number(row.port) === Number(port)
  )
    ? undefined
    : 'Порт ' + port + ' на ' + match[1] + ' не открыт';
}

const cores = new Intl.PluralRules('ru-RU');
export const formatCores = (value: number) =>
  value.toLocaleString('ru-RU') +
  ({ one: ' ядро', few: ' ядра', many: ' ядер' }[
    cores.select(value) as string
  ] ?? ' ядра');
export const formatMib = (value: number) =>
  value.toLocaleString('ru-RU') + ' МиБ';
/** Changed settings of a group in words, or all of them when none changed. */
export function describeChanges(
  group: Group,
  before: DeploymentConfig,
  after: DeploymentConfig,
  interfaces: HostInterface[]
) {
  const worker = (config: DeploymentConfig, key: keyof WorkerSettings) => {
    const value = config.workers[key];
    if (value == null) return 'без ограничения';
    if (key === 'cpu_limit') return formatCores(value);
    return key === 'memory_mib'
      ? formatMib(value)
      : value.toLocaleString('ru-RU');
  };
  const rows =
    group === 'workers'
      ? workerKeys.map(key => ({
          label: workerLabels[key],
          from: worker(before, key),
          to: worker(after, key),
        }))
      : [
          {
            label: 'Адрес DVT',
            from: before.network.public_urls.join('\n'),
            to: after.network.public_urls.join('\n'),
          },
          {
            label: 'Сеть и порт',
            from: before.network.bindings
              .map(row => bindingName(row, interfaces))
              .join('\n'),
            to: after.network.bindings
              .map(row => bindingName(row, interfaces))
              .join('\n'),
          },
        ];
  const changed = rows.filter(({ from, to }) => from !== to);
  return changed.length ? changed : rows;
}

export const stages: Record<SettingsOperation['stage'], string> = {
  waiting: 'Ожидание завершения задач',
  applying: 'Применяем и проверяем',
  confirming: 'Подтвердите доступ',
  succeeded: 'Применено',
  cancelled: 'Отменено',
  rolled_back: 'Вернулись прежние настройки',
  failed: 'Не удалось применить',
  recovery_required: 'Нужно восстановление через менеджер установки',
};

export const groupLabel = { workers: 'Воркеры', network: 'Сеть' };
