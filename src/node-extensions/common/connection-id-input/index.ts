import { NodeExtension } from '@/app/providers/node-extensions/lib/types';

import { Io } from '@/shared/gatewayClient';
import { expandIoTypes } from '@/shared/lib/node-io';

import { ConnectionIDInput } from './ui/ConnectionIDInput';
import { SqlConnectionName } from './ui/SqlConnectionName';

const CONNECTION_NODE_IO_TYPES: Io[] = [
  'DB_CONNECTION_ID',
  'S3_CONNECTION_ID',
  'FTP_CONNECTION_ID',
  'SMB_CONNECTION_ID',
  'KAFKA_CONNECTION_ID',
  'ICEBERG_CONNECTION_ID',
  'ONE_C_CONNECTION_ID',
];

const ConnectionIDInputExtension: NodeExtension = {
  id: 'connection-id-input',
  name: 'Connection ID Input',
  condition: (ctx): boolean => {
    return CONNECTION_NODE_IO_TYPES.includes(ctx.inputDefinition.type as Io);
  },
  type: 'input_definition',
  component: ConnectionIDInput,
};

export const SqlConnectionNameExtension: NodeExtension = {
  id: 'sql-connection-name',
  name: 'SQL connection name',
  type: 'node_content_bottom',
  condition: node => {
    const field = node.input_definitions?.['sql_connection_id'];
    return Boolean(
      node.extension_name &&
      field?.is_hidden &&
      expandIoTypes(field.type).includes('DB_CONNECTION_ID')
    );
  },
  component: SqlConnectionName,
};

export default ConnectionIDInputExtension;
