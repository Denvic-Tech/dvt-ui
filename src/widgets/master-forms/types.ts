import type { MasterFormDetailsSchema } from '@/shared/gatewayClient';

export interface MasterFormDataTabProps {
  readOnly?: boolean;
  showProjects?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  details: MasterFormDetailsSchema;
  selectedVersionNumber: number | 'migrating' | null;
  onSelectVersionNumber: (version: number | 'migrating' | null) => void;
}

export interface MasterFormFieldsTabProps {
  readOnly?: boolean;
  details: MasterFormDetailsSchema;
  onSwitchToDataTab: (targetVersion?: number | 'migrating' | null) => void;
}

export interface MasterFormVersionsTabProps {
  readOnly?: boolean;
  disableOpen?: boolean;
  details: MasterFormDetailsSchema;
  onOpenVersionInDataTab: (version: number | 'migrating') => void;
}
