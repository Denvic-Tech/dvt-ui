import type { ReactNode } from 'react';

import type { OperationView } from '@/shared/gatewayClient';
import { MONO_FONT_FAMILY } from '@/shared/ui/clean-minimal/tokens';
import {
  SettingGroup,
  SettingNote,
  SettingRow,
} from '@/shared/ui/settings-layout';

import { updateFailureMessage } from './updateFailureMessage';

const stages: Record<OperationView['stage'], string> = {
  admitted: 'Операция сохранена',
  installer: 'Переход на установщик новой версии',
  preparing: 'Подготовка комплекта',
  prepared: 'Комплект проверен',
  maintenance: 'Окно обслуживания',
  backup: 'Подготовка резервной копии',
  migrating: 'Миграция базы данных',
  applying: 'Применение комплекта',
  verifying: 'Проверка готовности',
  resuming: 'Подтверждение возобновления',
  recovery_required: 'Требуется восстановление',
  recovering: 'Восстановление',
  succeeded: 'Операция завершена',
  cancelled: 'Операция отменена',
  failed: 'Операция завершилась ошибкой',
};

const gib = (bytes: number) => (bytes / 1024 ** 3).toFixed(2);

export function OperationDetails({
  operation,
  children,
}: {
  operation: OperationView;
  children: ReactNode;
}) {
  const plan = operation.plan;
  const list = (names: string[]) => (
    <div style={{ textAlign: 'right' }}>{names.join(', ')}</div>
  );
  const code = { fontFamily: MONO_FONT_FAMILY, fontSize: 12 };
  return (
    <SettingGroup title={'Обновление до ' + operation.version}>
      <SettingRow label='Состояние'>
        <span role='status'>{stages[operation.stage]}</span>
      </SettingRow>
      {operation.failure && (
        <SettingNote tone='error'>
          {updateFailureMessage(operation.failure)}
        </SettingNote>
      )}
      {operation.actions.includes('restore_start') && (
        <SettingNote>
          Запуск восстановленного DVT подтверждается в мастере обновлений.
        </SettingNote>
      )}
      {plan && (
        <>
          <SettingRow label='Версия'>
            {plan.source_version} → {plan.target_version}
          </SettingRow>
          <SettingRow label='Схема базы'>
            {plan.source_revision} → {plan.target_revision}
          </SettingRow>
          {plan.add.length > 0 && (
            <SettingRow label='Добавятся' width={320}>
              {list(plan.add)}
            </SettingRow>
          )}
          {plan.recreate.length > 0 && (
            <SettingRow label='Пересоздадутся' width={320}>
              {list(plan.recreate)}
            </SettingRow>
          )}
          {plan.retire.length > 0 && (
            <SettingRow label='Удалятся' width={320}>
              {list(plan.retire)}
            </SettingRow>
          )}
          <SettingRow
            label='Место на диске'
            description='Образы с распаковкой и резерв под данные'
          >
            {gib(plan.pull_and_unpack_bytes)} + {gib(plan.data_reserve_bytes)}{' '}
            ГиБ
          </SettingRow>
          <SettingRow
            label='Ожидание задач'
            description='Активные задачи завершатся, непринятые запуски отменятся, запуски по расписанию пропустятся. Повторы сохранятся'
          >
            до {plan.maintenance_drain_seconds} с
          </SettingRow>
          {plan.rollback === 'restore_backup' && (
            <SettingNote>
              Для отката после миграции понадобится резервная копия. Записи,
              сделанные после её создания, пропадут.
            </SettingNote>
          )}
        </>
      )}
      <SettingRow label='ID операции'>
        <span style={code}>{operation.id}</span>
      </SettingRow>
      <SettingRow label='Манифест' width={320}>
        <div style={{ ...code, textAlign: 'right' }}>
          {operation.manifest_digest}
        </div>
      </SettingRow>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 8 }}>
        {children}
      </div>
    </SettingGroup>
  );
}
