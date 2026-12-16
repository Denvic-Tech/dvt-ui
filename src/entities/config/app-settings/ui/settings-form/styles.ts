import { styled } from '@mui/material';

export const SETTINGS_ACCENT = '#5B5BEF';

export const SettingsInputBox = styled('div', {
  shouldForwardProp: prop => prop !== 'error' && prop !== 'disabled',
})<{ error: boolean; disabled?: boolean }>(({ error, disabled = false }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  height: 36,
  boxSizing: 'border-box',
  padding: '0 4px 0 12px',
  border: `1px solid ${error ? '#F0B4B0' : '#DDE2EA'}`,
  borderRadius: 9,
  backgroundColor: disabled ? '#FAFBFC' : '#fff',
  transition: 'border-color 150ms ease, box-shadow 150ms ease',
  '&:hover': { borderColor: error ? '#F0B4B0' : '#CDD3DE' },
  '&:focus-within': {
    borderColor: error ? '#E5484D' : SETTINGS_ACCENT,
    boxShadow: `0 0 0 3px ${error ? '#FDECEC' : '#EEF0FF'}`,
  },
}));

export const SettingsInput = styled('input')({
  flex: 1,
  minWidth: 0,
  height: '100%',
  padding: 0,
  border: 'none',
  outline: 'none',
  background: 'transparent',
  fontFamily: 'inherit',
  fontSize: 13.5,
  color: '#1B1F2A',
  '&::placeholder': { color: '#A3A9B6', opacity: 1 },
  '&:disabled': { color: '#9AA0AD' },
  // Number fields without the browser's spin buttons.
  '&[type=number]': { MozAppearance: 'textfield' },
  '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
    WebkitAppearance: 'none',
    margin: 0,
  },
});

export const SettingsFieldError = styled('div')({
  marginTop: 6,
  fontSize: 12,
  lineHeight: '16px',
  color: '#B42318',
});
