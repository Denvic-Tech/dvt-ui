import { validateOomGuardSettingsFormValue } from '../../model/adapters';
import type {
  AppSettingsNumericFormValue,
  OomGuardSettingsFormValue,
} from '../../model/types';
import {
  SettingsFieldError,
  SettingsInput,
  SettingsInputBox,
} from '../settings-form/styles';

import {
  applyOomGuardMode,
  applyOomGuardWorkerThresholdType,
  getVisibleOomGuardErrors,
  OOM_GUARD_MODE_OPTIONS,
  OOM_GUARD_THRESHOLD_TYPE_OPTIONS,
} from './oomGuardOptions';
import {
  RUNTIME_RADIO_MARK_CLASS,
  RuntimeRadioDescription,
  RuntimeRadioList,
  RuntimeRadioMark,
  RuntimeRadioName,
  RuntimeRadioOption,
  RuntimeRadioText,
  RuntimeThreshold,
  RuntimeThresholdHint,
  RuntimeThresholdInputBoxSx,
  RuntimeThresholdRow,
  RuntimeThresholdUnit,
  RuntimeUnitSegment,
  RuntimeUnitSegments,
} from './styles';

const THRESHOLD_HINTS = {
  host: 'Порог общей памяти — % от лимита хоста или контейнера.',
  workerPercent: 'Порог памяти воркера — % от лимита памяти.',
  workerMb: 'Абсолютный лимит памяти воркера в мегабайтах.',
};

type ThresholdInputProps = {
  label: string;
  // В форме порог бывает числом (из настроек) или строкой (во время ввода).
  value: AppSettingsNumericFormValue;
  unit: string;
  error: boolean;
  disabled: boolean;
  min: number;
  max?: number | undefined;
  onChange: (value: string) => void;
};

const ThresholdInput = ({
  label,
  value,
  unit,
  error,
  disabled,
  min,
  max,
  onChange,
}: ThresholdInputProps) => (
  <SettingsInputBox
    error={error}
    disabled={disabled}
    sx={RuntimeThresholdInputBoxSx}
  >
    <SettingsInput
      type='number'
      inputMode='decimal'
      aria-label={label}
      aria-invalid={error}
      value={value}
      min={min}
      max={max}
      disabled={disabled}
      onChange={event => onChange(event.target.value)}
    />
    <RuntimeThresholdUnit>{unit}</RuntimeThresholdUnit>
  </SettingsInputBox>
);

type OomGuardFieldProps = {
  value: OomGuardSettingsFormValue;
  error?: string | undefined;
  disabled: boolean;
  onChange: (value: OomGuardSettingsFormValue) => void;
};

export const OomGuardField = ({
  value,
  error,
  disabled,
  onChange,
}: OomGuardFieldProps) => {
  // Field errors show up once the form has flagged the setting.
  const visibleErrors = getVisibleOomGuardErrors(
    Boolean(error),
    validateOomGuardSettingsFormValue(value)
  );

  const renderHostThreshold = () => (
    <RuntimeThreshold>
      <RuntimeThresholdRow>
        <ThresholdInput
          label='Порог общей памяти'
          value={value.host_threshold_percent}
          unit='%'
          error={Boolean(visibleErrors.host_threshold_percent)}
          disabled={disabled}
          min={0}
          max={100}
          onChange={nextValue =>
            onChange({ ...value, host_threshold_percent: nextValue })
          }
        />
      </RuntimeThresholdRow>
      <RuntimeThresholdHint
        error={Boolean(visibleErrors.host_threshold_percent)}
      >
        {visibleErrors.host_threshold_percent ?? THRESHOLD_HINTS.host}
      </RuntimeThresholdHint>
    </RuntimeThreshold>
  );

  const renderWorkerThreshold = () => {
    const isPercent = value.worker_threshold_type === 'PERCENT';
    const isMb = value.worker_threshold_type === 'ABSOLUTE_MB';
    const thresholdError = isPercent
      ? visibleErrors.worker_threshold_percent
      : isMb
        ? visibleErrors.worker_threshold_mb
        : undefined;
    const hintError = visibleErrors.worker_threshold_type ?? thresholdError;

    return (
      <RuntimeThreshold>
        <RuntimeThresholdRow>
          {isPercent || isMb ? (
            <ThresholdInput
              label='Порог памяти воркера'
              value={
                isPercent
                  ? value.worker_threshold_percent
                  : value.worker_threshold_mb
              }
              unit={isPercent ? '%' : 'MB'}
              error={Boolean(thresholdError)}
              disabled={disabled}
              min={0}
              max={isPercent ? 100 : undefined}
              onChange={nextValue =>
                onChange(
                  isPercent
                    ? { ...value, worker_threshold_percent: nextValue }
                    : { ...value, worker_threshold_mb: nextValue }
                )
              }
            />
          ) : null}
          <RuntimeUnitSegments role='radiogroup' aria-label='Единица порога'>
            {OOM_GUARD_THRESHOLD_TYPE_OPTIONS.map(option => {
              const selected = value.worker_threshold_type === option.value;

              return (
                <RuntimeUnitSegment
                  key={option.value}
                  disableRipple
                  role='radio'
                  aria-checked={selected}
                  selected={selected}
                  disabled={disabled}
                  onClick={() =>
                    onChange(
                      applyOomGuardWorkerThresholdType(value, option.value)
                    )
                  }
                >
                  {option.label}
                </RuntimeUnitSegment>
              );
            })}
          </RuntimeUnitSegments>
        </RuntimeThresholdRow>
        <RuntimeThresholdHint error={Boolean(hintError)}>
          {hintError ??
            (isMb ? THRESHOLD_HINTS.workerMb : THRESHOLD_HINTS.workerPercent)}
        </RuntimeThresholdHint>
      </RuntimeThreshold>
    );
  };

  return (
    <>
      <RuntimeRadioList role='radiogroup'>
        {OOM_GUARD_MODE_OPTIONS.map(option => {
          const checked = value.mode === option.value;

          return (
            <div key={option.value}>
              <RuntimeRadioOption
                disableRipple
                role='radio'
                aria-checked={checked}
                disabled={disabled}
                onClick={() => {
                  if (!checked) {
                    onChange(applyOomGuardMode(value, option.value));
                  }
                }}
              >
                <RuntimeRadioMark
                  className={RUNTIME_RADIO_MARK_CLASS}
                  data-checked={checked}
                  checked={checked}
                  aria-hidden
                />
                <RuntimeRadioText>
                  <RuntimeRadioName>{option.label}</RuntimeRadioName>
                  <RuntimeRadioDescription>
                    {option.description}
                  </RuntimeRadioDescription>
                </RuntimeRadioText>
              </RuntimeRadioOption>

              {checked && option.value === 'HOST_PRESSURE'
                ? renderHostThreshold()
                : null}
              {checked && option.value === 'WORKER_THRESHOLD'
                ? renderWorkerThreshold()
                : null}
            </div>
          );
        })}
      </RuntimeRadioList>
      {error ? <SettingsFieldError>{error}</SettingsFieldError> : null}
    </>
  );
};
