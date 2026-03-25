export const CONFIG_UNKNOWN_CAPABILITY = 'CONFIG_UNKNOWN_CAPABILITY' as const;
export const CONFIG_RESERVED_EVENT_PREFIX = 'CONFIG_RESERVED_EVENT_PREFIX' as const;

const FIXED_CANONICAL_CAPABILITIES = [
  'create_tiles',
  'modify_own_tiles',
  'manage_tabs',
  'manage_sync_groups',
  'upload_resource',
  'read_scene_topology',
  'subscribe_scene_events',
  'overlay_privileges',
  'access_input_events',
  'high_priority_z_order',
  'exceed_default_budgets',
  'read_telemetry',
  'resident_mcp'
] as const;

const LEGACY_REPLACEMENTS: Record<string, string> = {
  read_scene: 'read_scene_topology',
  receive_input: 'access_input_events',
  zone_publish: 'publish_zone:<zone_name>'
};

const CANONICAL_HINT_CANDIDATES = [
  ...FIXED_CANONICAL_CAPABILITIES,
  'publish_zone:<zone_name>',
  'publish_zone:*',
  'emit_scene_event:<event_name>',
  'lease:priority:<N>'
] as const;

const FIXED_CANONICAL_CAPABILITY_SET = new Set<string>(FIXED_CANONICAL_CAPABILITIES);

export const CANONICAL_V1_CAPABILITIES = Object.freeze([...CANONICAL_HINT_CANDIDATES]);

type CapabilityValidationCode = typeof CONFIG_UNKNOWN_CAPABILITY | typeof CONFIG_RESERVED_EVENT_PREFIX;

interface ReservedEventPrefixDetails {
  capability: string;
  prefix: 'system.' | 'scene.';
}

interface UnknownCapabilityDetails {
  unknown: string;
  hint: string;
}

export class ConfigCapabilityValidationError extends Error {
  readonly code: CapabilityValidationCode;
  readonly details: ReservedEventPrefixDetails | UnknownCapabilityDetails;

  constructor(code: CapabilityValidationCode, details: ReservedEventPrefixDetails | UnknownCapabilityDetails) {
    super(`${code}: ${JSON.stringify(details)}`);
    this.name = 'ConfigCapabilityValidationError';
    this.code = code;
    this.details = details;
  }
}

export function validateCapabilityNames(capabilities: readonly string[]): string[] {
  return capabilities.map((capability) => validateCapabilityName(capability));
}

export function validateCapabilityName(capability: string): string {
  if (FIXED_CANONICAL_CAPABILITY_SET.has(capability)) {
    return capability;
  }

  if (capability === 'publish_zone:*') {
    return capability;
  }

  if (capability.startsWith('publish_zone:')) {
    const zoneName = capability.slice('publish_zone:'.length);
    if (zoneName.length > 0) {
      return capability;
    }
    throw unknownCapability(capability);
  }

  if (capability.startsWith('emit_scene_event:')) {
    const eventName = capability.slice('emit_scene_event:'.length);
    if (eventName.length === 0) {
      throw unknownCapability(capability);
    }
    if (eventName.startsWith('system.')) {
      throw reservedEventPrefix(capability, 'system.');
    }
    if (eventName.startsWith('scene.')) {
      throw reservedEventPrefix(capability, 'scene.');
    }
    return capability;
  }

  if (capability.startsWith('lease:priority:')) {
    const priority = capability.slice('lease:priority:'.length);
    if (/^\d+$/.test(priority)) {
      return capability;
    }
    throw unknownCapability(capability);
  }

  throw unknownCapability(capability);
}

function reservedEventPrefix(capability: string, prefix: 'system.' | 'scene.'): ConfigCapabilityValidationError {
  return new ConfigCapabilityValidationError(CONFIG_RESERVED_EVENT_PREFIX, {
    capability,
    prefix
  });
}

function unknownCapability(unknown: string): ConfigCapabilityValidationError {
  return new ConfigCapabilityValidationError(CONFIG_UNKNOWN_CAPABILITY, {
    unknown,
    hint: `did you mean ${findBestHint(unknown)}?`
  });
}

function findBestHint(unknown: string): string {
  const legacy = LEGACY_REPLACEMENTS[unknown];
  if (legacy) {
    return legacy;
  }

  let best: string = CANONICAL_HINT_CANDIDATES[0];
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const candidate of CANONICAL_HINT_CANDIDATES) {
    const distance = levenshteinDistance(unknown, candidate);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }

  return best;
}

function levenshteinDistance(source: string, target: string): number {
  if (source === target) {
    return 0;
  }
  if (source.length === 0) {
    return target.length;
  }
  if (target.length === 0) {
    return source.length;
  }

  let prev = new Array<number>(target.length + 1);
  let next = new Array<number>(target.length + 1);

  for (let j = 0; j <= target.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= source.length; i += 1) {
    next[0] = i;
    for (let j = 1; j <= target.length; j += 1) {
      const cost = source[i - 1] === target[j - 1] ? 0 : 1;
      next[j] = Math.min(prev[j] + 1, next[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, next] = [next, prev];
  }

  return prev[target.length];
}
