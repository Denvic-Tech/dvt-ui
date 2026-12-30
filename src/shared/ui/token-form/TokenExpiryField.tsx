import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';

import { formatInstant, viewerZone } from '@/shared/lib/time';
import {
  formatTokenExpiry,
  resolveTokenExpiresAt,
  type TokenExpiryValue,
} from '@/shared/lib/token/tokenExpiryForm';

import { TokenExpiryCalendar } from './TokenExpiryCalendar';
import { TokenPickerField } from './TokenPickerField';

const EXPIRY_POPOVER_HEIGHT = 400;

const calendarIcon = (
  <CalendarTodayOutlinedIcon
    sx={{ flexShrink: 0, color: '#6B7385', fontSize: 15 }}
  />
);

type TokenExpiryFieldProps<T extends TokenExpiryValue> = {
  form: T;
  onChange: (form: T) => void;
};

export const TokenExpiryField = <T extends TokenExpiryValue>({
  form,
  onChange,
}: TokenExpiryFieldProps<T>) => {
  let expiry: number | null;
  try {
    expiry = resolveTokenExpiresAt(form);
  } catch {
    expiry = NaN;
  }
  const zone = form.expiryZone ?? viewerZone();
  return (
    <>
      <TokenPickerField
        label='Срок'
        value={formatTokenExpiry(form)}
        icon={calendarIcon}
        estimatedHeight={EXPIRY_POPOVER_HEIGHT}
      >
        {close => (
          <TokenExpiryCalendar
            form={form}
            onChange={onChange}
            onClose={close}
          />
        )}
      </TokenPickerField>
      {expiry !== null && (
        <div style={{ fontSize: 12, marginTop: 5 }}>
          {Number.isFinite(expiry) ? (
            <>
              Истекает {formatInstant(expiry * 1000, zone)} · {zone}
              <br />
              {new Date(expiry * 1000).toISOString()}
            </>
          ) : (
            'Выберите существующую дату'
          )}
        </div>
      )}
    </>
  );
};
