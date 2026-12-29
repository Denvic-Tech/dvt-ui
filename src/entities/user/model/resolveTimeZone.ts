import type { UserReadSchema } from '@/shared/gatewayClient';

export function currentDevice() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

function browserSupports(zone: string) {
  if (zone === 'UTC') return true;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function resolveTimeZone(
  user: UserReadSchema | null,
  deviceZone: string | null
) {
  const supported = user?.time_zone_preferences_enabled === true;
  const mode = supported ? (user?.time_zone_mode ?? 'device') : 'device';
  const instanceZone = user?.instance_time_zone || 'UTC';
  const site =
    user?.instance_time_zone_available === false ? null : instanceZone;
  const named =
    user?.personal_time_zone_available === false ? null : user?.time_zone;
  const requested =
    mode === 'device' ? deviceZone : mode === 'named' ? named : site;
  const chosen = requested || site || 'UTC';
  const zone = browserSupports(chosen) ? chosen : 'UTC';
  return {
    supported,
    zone,
    mode,
    deviceZone,
    instanceZone,
    instanceRevision: user?.instance_time_zone_revision ?? 0,
    instanceSource: user?.instance_time_zone_source,
    zonedSchedulesEnabled: supported && user?.zoned_schedules_enabled === true,
    fallback: !requested || zone !== chosen,
  };
}
