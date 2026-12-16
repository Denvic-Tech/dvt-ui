import { z } from 'zod';

import type {
  DeploymentConfig,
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
  cpu_limit: 'Ядра CPU на воркер',
  memory_mib: 'Память на воркер, МиБ',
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
      return 'Укажите не меньше 0,01 ядра.';
  } else if (
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(n) ||
    n < (key === 'count' ? 1 : 6)
  ) {
    return key === 'count'
      ? 'Укажите целое число от 1.'
      : 'Укажите целое число от 6 МиБ.';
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
export function bindingError(values: NetworkDraft, index: number) {
  const { address, port } = values.bindings[index];
  if (!addressSchema.safeParse(address.trim()).success)
    return 'Выберите адрес интерфейса или введите IPv4 или IPv6.';
  if (!/^\d{1,5}$/.test(port) || +port < 1 || +port > 65535)
    return 'Укажите порт от 1 до 65535.';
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
    return 'Привязки на этом порту пересекаются.';
  return undefined;
}
export function urlError(values: NetworkDraft, index: number) {
  const origin = browserOrigin(values.public_urls[index]);
  if (!origin) return 'Укажите адрес HTTP или HTTPS без пути, логина и пароля.';
  if (
    index === 0 &&
    origin.startsWith('http:') &&
    values.public_urls.some(url => browserOrigin(url)?.startsWith('https:'))
  )
    return 'Выберите HTTPS для основного адреса, чтобы браузер мог передавать защищённые cookie.';
  if (
    values.public_urls
      .slice(0, index)
      .some(url => browserOrigin(url) === origin)
  )
    return 'Этот адрес уже указан.';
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

export const stages: Record<SettingsOperation['stage'], string> = {
  waiting: 'Ожидание завершения задач',
  applying: 'Применение и проверка',
  confirming: 'Подтвердите доступ',
  succeeded: 'Изменения применены и проверены',
  cancelled: 'Операция отменена',
  rolled_back: 'Восстановлены предыдущие настройки',
  failed: 'Операция завершилась с ошибкой',
  recovery_required: 'Требуется восстановление через менеджер установки',
};

export const groupLabel = { workers: 'Воркеры', network: 'Сеть' };
