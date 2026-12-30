import { SettingButton, SettingsFooter } from '@/shared/ui/settings-layout';

/** Bottom bar of a section. It appears with the first unsaved change. */
export function SettingsActions({
  hint,
  error,
  dirty,
  onDiscard,
  onSubmit,
  disabled,
  pending,
  action,
}: {
  hint: string;
  error?: string | undefined;
  dirty: boolean;
  onDiscard: () => void;
  onSubmit: () => void;
  disabled: boolean;
  pending: boolean;
  action: string;
}) {
  if (!dirty) return null;
  return (
    <SettingsFooter hint={hint} error={error}>
      <SettingButton disabled={pending} onClick={onDiscard}>
        Сбросить
      </SettingButton>
      <SettingButton primary disabled={pending || disabled} onClick={onSubmit}>
        {pending ? 'Подождите…' : action}
      </SettingButton>
    </SettingsFooter>
  );
}
