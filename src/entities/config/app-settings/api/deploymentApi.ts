import { client, type SettingsChange } from '@/shared/gatewayClient';

const csrf = { 'X-DVT-CSRF': '1' };
const options = { silent: true, timeout: 15000, headers: csrf };
export type OperationAction = 'cancel' | 'confirm' | 'rollback';

export const deploymentApi = {
  async read() {
    return (
      await client.installation.settings.get(undefined, {
        silent: true,
        timeout: 15000,
      })
    ).data;
  },
  async preview(body: SettingsChange) {
    return (await client.installation.settings.preview.post({ body }, options))
      .data;
  },
  async apply(body: SettingsChange, key: string) {
    return (
      await client.installation.settings.apply.post(
        { body, headers: { 'Idempotency-Key': key, ...csrf } },
        { silent: true, timeout: 15000 }
      )
    ).data;
  },
  async action(id: string, action: OperationAction) {
    return (
      await client.installation.settings
        .operationId(id)
        .action(action)
        .post({ body: {} }, options)
    ).data;
  },
};
