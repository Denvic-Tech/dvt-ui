import type { NodeExtension } from '@/app/providers/node-extensions/lib/types';

import { ReadMasterFormModal } from './ui/ReadMasterFormModal';

export const ReadMasterFormExtension: NodeExtension = {
  id: 'read_master_form',
  name: 'Read Master Form',
  condition: definition => definition.name === 'ReadMasterForm',
  type: 'modal',
  presentation: { type: 'workspace' },
  dialogSize: { width: 1180, height: 720 },
  component: ReadMasterFormModal,
};
