import * as React from 'react';
import { ButtonBase, styled } from '@mui/material';
import { IconArrowBackUp, IconChevronDown } from '@tabler/icons-react';

import { FONT_FAMILY, tokens } from '@/shared/ui/clean-minimal/tokens';
import { Select } from '@/shared/ui/primitives';

const focusVisible = { boxShadow: `0 0 0 2px ${tokens.accent}` };

const ButtonRoot = styled(ButtonBase, {
  shouldForwardProp: prop => prop !== 'primary',
})<{ primary: boolean }>(({ primary }) => ({
  height: 34,
  flex: 'none',
  gap: 6,
  padding: '0 14px',
  border: `1px solid ${primary ? tokens.accent : tokens.controlBorder}`,
  borderRadius: 8,
  backgroundColor: primary ? tokens.accent : tokens.surface,
  color: primary ? tokens.surface : tokens.text,
  fontFamily: FONT_FAMILY,
  fontSize: 13,
  fontWeight: primary ? 600 : 500,
  whiteSpace: 'nowrap',
  '&:hover': primary
    ? { borderColor: tokens.accentStrong, backgroundColor: tokens.accentStrong }
    : { backgroundColor: tokens.surfaceMuted },
  '&.Mui-focusVisible': focusVisible,
  '&.Mui-disabled': primary
    ? {
        borderColor: tokens.buttonDisabled,
        backgroundColor: tokens.buttonDisabled,
        color: tokens.textMuted,
      }
    : { color: tokens.placeholder },
}));

type ButtonRootProps = Omit<
  React.ComponentProps<typeof ButtonRoot>,
  'primary' | 'disableRipple'
>;

export const SettingButton = ({
  primary = false,
  ...props
}: ButtonRootProps & { primary?: boolean }) => (
  <ButtonRoot disableRipple primary={primary} {...props} />
);

/** A link that looks like SettingButton and opens in a new tab. */
export const SettingLinkButton = ({
  href,
  primary = false,
  children,
}: {
  href: string;
  primary?: boolean;
  children: React.ReactNode;
}) => (
  <ButtonRoot
    disableRipple
    primary={primary}
    {...{ href, target: '_blank', rel: 'noopener noreferrer' }}
  >
    {children}
  </ButtonRoot>
);

const IconButtonRoot = styled(ButtonBase)({
  width: 28,
  height: 28,
  flex: 'none',
  borderRadius: 8,
  color: tokens.textMuted,
  '&:hover': { backgroundColor: tokens.hoverStrong, color: tokens.text },
  '&.Mui-focusVisible': focusVisible,
  '&.Mui-disabled': { color: tokens.iconDisabled },
});

export const SettingIconButton = (
  props: React.ComponentProps<typeof IconButtonRoot>
) => <IconButtonRoot disableRipple {...props} />;

export const SettingAddButton = styled(SettingIconButton)({
  marginTop: 6,
  backgroundColor: tokens.accentSoft,
  color: tokens.accentStrong,
  '&:hover': { backgroundColor: tokens.accent, color: tokens.surface },
  '&.Mui-disabled': { opacity: 0.5, color: tokens.accentStrong },
});

const SwitchRoot = styled(ButtonBase)({
  position: 'relative',
  width: 34,
  height: 20,
  flex: 'none',
  borderRadius: 10,
  backgroundColor: tokens.controlBorderHover,
  transition: 'background-color 180ms',
  '&::after': {
    content: '""',
    position: 'absolute',
    top: 2,
    left: 2,
    width: 16,
    height: 16,
    borderRadius: '50%',
    backgroundColor: tokens.surface,
    boxShadow: '0 1px 2px rgba(20, 24, 40, 0.18)',
    transition: 'transform 180ms cubic-bezier(0.3, 0.7, 0.2, 1)',
  },
  '&[aria-checked=true]': { backgroundColor: tokens.accent },
  '&[aria-checked=true]::after': { transform: 'translateX(14px)' },
  '&.Mui-focusVisible': { boxShadow: tokens.focusRing },
  '&.Mui-disabled': { opacity: 0.5 },
});

export const SettingSwitch = ({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <SwitchRoot
    disableRipple
    role='switch'
    aria-label={label}
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
  />
);

const InputBox = styled('div', {
  shouldForwardProp: prop =>
    !['error', 'changed', 'disabled'].includes(String(prop)),
})<{ error: boolean; changed: boolean; disabled: boolean }>(
  ({ error, changed, disabled }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    height: 36,
    boxSizing: 'border-box',
    padding: '0 12px',
    border: `1px solid ${
      error
        ? tokens.errorBorder
        : changed
          ? tokens.changedBorder
          : disabled
            ? tokens.border
            : tokens.controlBorder
    }`,
    borderRadius: 9,
    backgroundColor: disabled
      ? tokens.controlDisabled
      : changed && !error
        ? tokens.changedSurface
        : tokens.surface,
    transition: 'border-color 150ms, box-shadow 150ms',
    ...(!error &&
      !changed &&
      !disabled && { '&:hover': { borderColor: tokens.controlBorderHover } }),
    '&:focus-within': {
      borderColor: error ? tokens.errorBorder : tokens.accent,
      boxShadow: error ? tokens.errorRing : tokens.focusRing,
    },
    // A button at the end sits closer to the border than text does.
    '&:has(> button:last-child)': { paddingRight: 4 },
  })
);

const NativeInput = styled('input')({
  flex: 1,
  width: '100%',
  minWidth: 0,
  height: '100%',
  padding: 0,
  border: 0,
  outline: 'none',
  background: 'transparent',
  fontFamily: 'inherit',
  fontSize: 13,
  color: tokens.text,
  '&::placeholder': { color: tokens.placeholder, opacity: 1 },
  '&:disabled': { color: tokens.placeholder },
});

const Unit = styled('span')({
  flex: 'none',
  fontSize: 12.5,
  color: tokens.textMuted,
  whiteSpace: 'nowrap',
});

export interface SettingInputProps extends Omit<
  React.ComponentProps<'input'>,
  'onChange' | 'value'
> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: boolean;
  changed?: boolean;
  unit?: React.ReactNode;
  end?: React.ReactNode;
}

export const SettingInput = ({
  label,
  value,
  onChange,
  error = false,
  changed = false,
  disabled = false,
  unit,
  end,
  ...props
}: SettingInputProps) => (
  <InputBox error={error} changed={changed} disabled={disabled}>
    <NativeInput
      autoComplete='off'
      {...props}
      aria-label={label}
      aria-invalid={error || undefined}
      value={value}
      disabled={disabled}
      onChange={event => onChange(event.target.value)}
    />
    {unit ? <Unit>{unit}</Unit> : null}
    {end}
  </InputBox>
);

const menuSx = {
  mt: 0.5,
  borderRadius: '10px',
  border: `1px solid ${tokens.border}`,
  boxShadow: tokens.menuShadow,
  '& .MuiList-root': { p: '4px' },
  '& .MuiMenuItem-root': {
    minHeight: 32,
    px: '10px',
    py: '6px',
    borderRadius: '7px',
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    color: tokens.text,
  },
  '& .MuiMenuItem-root:hover, & .MuiMenuItem-root.Mui-focusVisible': {
    backgroundColor: tokens.hoverStrong,
  },
  '& .MuiMenuItem-root.Mui-selected': {
    backgroundColor: tokens.accentSoft,
    color: tokens.accentStrong,
  },
} as const;

export const SettingSelect = ({
  label,
  value,
  options,
  onChange,
  error = false,
  changed = false,
  disabled = false,
  placeholder,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
  error?: boolean;
  changed?: boolean;
  disabled?: boolean;
  placeholder?: string;
}) => (
  <Select
    value={value}
    options={options}
    onChange={onChange}
    disabled={disabled}
    error={error}
    placeholder={placeholder}
    IconComponent={IconChevronDown}
    SelectDisplayProps={{ 'aria-label': label }}
    MenuProps={{ PaperProps: { sx: menuSx } }}
    sx={{
      minHeight: 36,
      height: 36,
      borderRadius: '9px',
      fontFamily: FONT_FAMILY,
      fontSize: 13,
      color: tokens.text,
      backgroundColor: changed ? tokens.changedSurface : tokens.surface,
      '& fieldset': {
        borderRadius: '9px',
        borderColor: changed ? tokens.changedBorder : tokens.controlBorder,
      },
      '&:hover fieldset': {
        borderColor: changed ? tokens.changedBorder : tokens.controlBorderHover,
      },
      '&.Mui-focused fieldset': { borderColor: tokens.accent },
      '&.Mui-focused': { boxShadow: tokens.focusRing },
      '&.Mui-disabled': { backgroundColor: tokens.controlDisabled },
      '&.Mui-disabled fieldset, &.Mui-disabled:hover fieldset': {
        borderColor: `${tokens.border} !important`,
      },
      '& .MuiSelect-select': { pl: '13px !important' },
      '& .MuiSelect-icon': {
        width: 16,
        height: 16,
        top: 'calc(50% - 8px)',
        right: 12,
        color: tokens.textMuted,
      },
    }}
  />
);

export const ErrorText = styled('p')({
  margin: '5px 0 0',
  fontSize: 12,
  lineHeight: '16px',
  color: tokens.errorText,
  overflowWrap: 'anywhere',
});

const ControlRoot = styled('div')({
  position: 'relative',
  width: '100%',
});

const UndoButton = styled(SettingIconButton)({
  position: 'absolute',
  left: -34,
  top: 4,
  color: tokens.accent,
  '@media (max-width: 720px)': { left: 'auto', right: 0, top: -32 },
});

/** A control with its undo arrow on the left and a message below. */
export const SettingControl = ({
  undoLabel,
  onUndo,
  error,
  warning,
  children,
}: {
  /** Set when the value differs from the saved one. */
  undoLabel?: string | undefined;
  onUndo?: () => void;
  error?: string | undefined;
  warning?: string | undefined;
  children: React.ReactNode;
}) => (
  <ControlRoot>
    {undoLabel ? (
      <UndoButton
        title={undoLabel}
        aria-label={undoLabel}
        {...(onUndo ? { onClick: onUndo } : {})}
      >
        <IconArrowBackUp size={16} />
      </UndoButton>
    ) : null}
    {children}
    {error ? <ErrorText role='alert'>{error}</ErrorText> : null}
    {warning && !error ? (
      <ErrorText style={{ color: tokens.warningText }}>{warning}</ErrorText>
    ) : null}
  </ControlRoot>
);

/** Text field of a setting. The error waits until typing is over. */
export const SettingTextField = ({
  previous,
  onUndo,
  error,
  warning,
  label,
  ...props
}: Omit<SettingInputProps, 'error' | 'changed'> & {
  /** The saved value, set when the current one differs. */
  previous?: string | undefined;
  onUndo?: () => void;
  error?: string | undefined;
  warning?: string | undefined;
}) => {
  const [focused, setFocused] = React.useState(false);
  const visibleError = focused ? undefined : error;
  return (
    <SettingControl
      undoLabel={
        previous === undefined ? undefined : `Вернуть ${label}: ${previous}`
      }
      {...(onUndo ? { onUndo } : {})}
      error={visibleError}
      warning={warning}
    >
      <SettingInput
        {...props}
        label={label}
        changed={previous !== undefined}
        error={!!visibleError}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </SettingControl>
  );
};
