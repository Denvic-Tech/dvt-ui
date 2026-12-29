import {
  createAppSettingsFieldDescriptor,
  normalizeFieldValue,
} from './adapters';
import type {
  AppSettingsDefinition,
  AppSettingsFieldDescriptor,
  AppSettingsFormValues,
} from './types';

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
    'Точность представления даты и времени при обработке данных в Dask.',
  ],
  'runtime.oom_guard': [
    'Защита от нехватки памяти',
    'Останавливает задачу при превышении порога. Лимит памяти контейнера задаётся отдельно.',
  ],
  'runtime.max_task_duration_sec': [
    'Максимальное время задачи',
    'Отсчёт начинается при запуске, без времени в очереди. Пустое поле отключает ограничение. Уже запущенные задачи сохранят свой лимит.',
  ],
  'master_forms.max_rows_per_form': [
    'Лимит строк мастер-формы',
    'Максимальное число активных строк в одной мастер-форме.',
  ],
  'master_forms.max_excel_upload_mb': [
    'Размер файла Excel',
    'Максимальный размер файла .xlsx для импорта в мастер-форму.',
  ],
  'dcc.connector_id': ['ID коннектора DCC', ''],
  'dcc.url': ['Адрес DCC', 'URL для подключения к DCC.'],
  'dcc.username': ['Пользователь', 'Имя пользователя DCC.'],
  'dcc.password': ['Пароль', 'Введите новый пароль только для его замены.'],
  'ai_mcp.enabled': [
    'MCP-сервер для AI-агентов',
    'AI-агенты работают с проектами и данными через MCP-токены. Когда сервер выключен, агенты не могут подключиться, а токены нельзя выпустить.',
  ],
  'ai_mcp.skills_fetch_enabled': [
    'Загрузка навыков агентов',
    'Автоматически загружать обновления навыков, если в системе задан адрес загрузки.',
  ],
  'ai_mcp.skills_fetch_interval_sec': [
    'Интервал проверки навыков',
    'Как часто проверять обновления.',
  ],
};
export const runtimeSections = [
  'execution',
  'general',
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
    runtimeSections.find(id => id === definition.section) ??
    (field.namespace === 'dcc'
      ? 'integrations'
      : field.namespace === 'ai_mcp'
        ? 'ai'
        : field.kind === 'oom_guard'
          ? 'execution'
          : 'general');
  return {
    ...field,
    label,
    description,
    section,
    keywords: [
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
  field: AppSettingsFieldDescriptor,
  value: AppSettingsFormValues[string]
) {
  if (field.secret || field.kind === 'password')
    return value ? 'пароль задан' : 'пароль не задан';
  if (value === undefined || value === '') return 'не задано';
  if (typeof value === 'boolean') return value ? 'включено' : 'выключено';
  if (typeof value === 'object') {
    if (value.mode === 'HOST_PRESSURE')
      return 'Хост · ' + value.host_threshold_percent + '%';
    if (value.mode === 'WORKER_THRESHOLD')
      return (
        'Воркер · ' +
        (value.worker_threshold_type === 'PERCENT'
          ? value.worker_threshold_percent + '%'
          : value.worker_threshold_mb + ' МБ')
      );
    return 'выключено';
  }
  return (
    field.enumOptions.find(item => item.value === value)?.label ?? String(value)
  );
}

export function runtimeHistoryValue(field: RuntimeField, value: unknown) {
  return display(field, normalizeFieldValue(value, field));
}
