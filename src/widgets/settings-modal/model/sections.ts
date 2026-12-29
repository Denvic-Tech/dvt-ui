import {
  IconAdjustmentsHorizontal,
  IconCpu,
  IconHistory,
  IconListCheck,
  IconNetwork,
  IconPlugConnected,
  IconRobot,
  IconTool,
} from '@tabler/icons-react';
import type { ElementType } from 'react';

import type { SettingsSectionId } from '@/shared/lib/settings-modal';

export interface SettingsSection {
  id: SettingsSectionId;
  label: string;
  icon: ElementType;
}

/** Sections of the menu. A line separates the groups. */
export const settingsGroups: { label: string; sections: SettingsSection[] }[] =
  [
    {
      label: 'Приложение',
      sections: [
        { id: 'general', label: 'Общие', icon: IconAdjustmentsHorizontal },
        { id: 'rules', label: 'Правила выполнения', icon: IconListCheck },
        { id: 'integrations', label: 'Интеграции', icon: IconPlugConnected },
        { id: 'ai', label: 'AI и MCP', icon: IconRobot },
      ],
    },
    {
      label: 'Установка',
      sections: [
        { id: 'network', label: 'Сеть', icon: IconNetwork },
        { id: 'workers', label: 'Воркеры', icon: IconCpu },
      ],
    },
    {
      label: 'Система',
      sections: [
        { id: 'maintenance', label: 'Обслуживание', icon: IconTool },
        { id: 'history', label: 'История', icon: IconHistory },
      ],
    },
  ];
export const settingsSections = settingsGroups.flatMap(group => group.sections);
export const sectionLabel = (id: SettingsSectionId) =>
  settingsSections.find(section => section.id === id)?.label ?? '';

export interface SearchItem {
  section: SettingsSectionId;
  field?: string;
  label: string;
  terms: string;
}

/** Settings that the installation manager stores. */
export const deploymentSearchItems: SearchItem[] = [
  {
    section: 'network',
    field: 'public_urls',
    label: 'Адрес DVT',
    terms: 'браузер NAT URL origin адреса',
  },
  {
    section: 'network',
    field: 'bindings',
    label: 'Сеть и порт',
    terms: 'ip порт привязка интерфейс прокси port binding proxy http',
  },
  {
    section: 'workers',
    field: 'count',
    label: 'Количество воркеров',
    terms: 'worker replicas реплики параллельные задачи слоты',
  },
  {
    section: 'workers',
    field: 'cpu_limit',
    label: 'CPU на воркер',
    terms: 'ядра процессор',
  },
  {
    section: 'workers',
    field: 'memory_mib',
    label: 'Память на воркер',
    terms: 'ram memory',
  },
  {
    section: 'maintenance',
    label: 'Обновление DVT',
    terms: 'версия релиз мастер обновлений update',
  },
];
