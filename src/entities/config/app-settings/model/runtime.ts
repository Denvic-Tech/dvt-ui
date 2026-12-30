import {
  createAppSettingsFieldDescriptor,
  normalizeFieldValue,
} from './adapters';
import type {
  AppSettingsDefinition,
  AppSettingsFieldDescriptor,
  AppSettingsFormValues,
} from './types';

// Label for search and history, then the description in the settings window.
const copy: Record<string, [string, string]> = {
  'runtime.time_zone': [
    'Часовой пояс DVT',
    'Для пользователей с настройкой «Как в DVT» и новых расписаний. Время существующих запусков не меняется.',
  ],
  'runtime.zoned_schedules_enabled': [
    'Расписания в местном времени',
    'Разрешить создание и перевод расписаний в выбранный часовой пояс. Выключение не останавливает существующие запуски.',
  ],
  'runtime.datetime_precision': [
    'Точность даты и времени',
    'Как хранить дату и время при обработке в Dask',
  ],
  'master_forms.max_rows_per_form': [
    'Лимит строк мастер-формы',
    'Активных строк в одной форме',
  ],
  'master_forms.max_excel_upload_mb': [
    'Размер файла Excel',
    'Для импорта .xlsx в мастер-форму',
  ],
  'runtime.max_task_duration_sec': [
    'Максимальное время задачи',
    'Считается с момента запуска, без очереди. Уже запущенные задачи сохранят свой лимит',
  ],
  'runtime.oom_guard': ['Защита от нехватки памяти', ''],
  'dcc.url': ['Адрес DCC', ''],
  'dcc.connector_id': ['ID коннектора DCC', ''],
  'dcc.username': ['Пользователь DCC', ''],
  'dcc.password': ['Пароль DCC', ''],
  'ai_mcp.enabled': ['MCP-сервер', 'Доступ AI-агентов к проектам и данным DVT'],
  'ai_mcp.skills_fetch_enabled': [
    'Загрузка навыков',
    'Автоматически обновлять навыки агентов',
  ],
  'ai_mcp.skills_fetch_interval_sec': ['Интервал проверки навыков', ''],
};
// Other words people search these settings by.
const synonyms: Record<string, string> = {
  'runtime.datetime_precision': 'datetime dask',
  'master_forms.max_rows_per_form': 'строки формы',
  'master_forms.max_excel_upload_mb': 'xlsx импорт',
  'runtime.max_task_duration_sec': 'timeout таймаут',
  'runtime.oom_guard': 'oom память ram',
  'dcc.connector_id': 'connector',
  'dcc.username': 'логин учётная запись',
  'dcc.password': 'password учётная запись',
  'ai_mcp.enabled': 'ai агенты токены',
};
const order = Object.keys(copy);
/** Known settings in the order of the window, then the rest. */
export const compareFields = (a: { key: string }, b: { key: string }) => {
  const place = (key: string) =>
    order.includes(key) ? order.indexOf(key) : order.length;
  return place(a.key) - place(b.key);
};
export const runtimeSections = [
  'general',
  'rules',
  'integrations',
  'ai',
] as const;
export type RuntimeSection = (typeof runtimeSections)[number];
export function runtimeField(definition: AppSettingsDefinition) {
  const field = createAppSettingsFieldDescriptor(definition);
  const [label, description] = copy[field.key] ?? [
    field.label,
    field.description,
  ];
  const section =
    (definition.section === 'execution'
      ? 'rules'
      : runtimeSections.find(id => id === definition.section)) ??
    (field.namespace === 'dcc'
      ? 'integrations'
      : field.namespace === 'ai_mcp'
        ? 'ai'
        : field.kind === 'oom_guard'
          ? 'rules'
          : 'general');
  return {
    ...field,
    label,
    description,
    section,
    keywords: [
      synonyms[field.key],
      definition.description,
      definition.setup_label,
      ...(definition.keywords ?? []),
    ].join(' '),
    unit:
      definition.unit === 's'
        ? 'с'
        : definition.unit === 'MiB'
          ? 'МиБ'
          : definition.unit,
  };
}
export type RuntimeField = ReturnType<typeof runtimeField>;
export function display(
  field: AppSettingsFieldDescriptor & { unit?: string | null | undefined },
  value: AppSettingsFormValues[string]
) {
  if (field.secret || field.kind === 'password')
    return value ? 'пароль задан' : 'пароль не задан';
  if (value === undefined || value === '')
    return field.kind === 'number' && field.nullable
      ? 'без ограничения'
      : 'не задано';
  if (typeof value === 'boolean') return value ? 'включено' : 'выключено';
  if (typeof value === 'object') {
    if (value.mode === 'HOST_PRESSURE')
      return 'хост · ' + value.host_threshold_percent + '%';
    if (value.mode === 'WORKER_THRESHOLD')
      return (
        'воркер · ' +
        (value.worker_threshold_type === 'PERCENT'
          ? value.worker_threshold_percent + '%'
          : value.worker_threshold_mb + ' МБ')
      );
    return 'выключена';
  }
  if (field.kind === 'number' && Number.isFinite(Number(value)))
    return (
      Number(value).toLocaleString('ru-RU') +
      (field.unit ? ' ' + field.unit : '')
    );
  return (
    field.enumOptions.find(item => item.value === value)?.label ?? String(value)
  );
}

export function runtimeHistoryValue(field: RuntimeField, value: unknown) {
  return display(field, normalizeFieldValue(value, field));
}
