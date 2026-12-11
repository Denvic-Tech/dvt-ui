import type { MasterFormDetailsSchema } from '@/shared/gatewayClient';

export interface MasterFormDataTabProps {
  details: MasterFormDetailsSchema;
  selectedVersionNumber: number | 'migrating' | null;
  onSelectVersionNumber: (version: number | 'migrating' | null) => void;
}

export interface MasterFormFieldsTabProps {
  details: MasterFormDetailsSchema;
  onSwitchToDataTab: (targetVersion?: number | 'migrating' | null) => void;
}

export interface MasterFormVersionsTabProps {
  details: MasterFormDetailsSchema;
  onOpenVersionInDataTab: (version: number | 'migrating') => void;
}
