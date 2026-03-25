import { describe, expect, it } from 'vitest';
import {
  CONFIG_RESERVED_EVENT_PREFIX,
  CONFIG_UNKNOWN_CAPABILITY,
  ConfigCapabilityValidationError,
  validateCapabilityName,
  validateCapabilityNames
} from '../../src/config/capability-vocabulary';

describe('validateCapabilityName', () => {
  it('accepts canonical fixed and parameterized capability names', () => {
    expect(validateCapabilityName('create_tiles')).toBe('create_tiles');
    expect(validateCapabilityName('publish_zone:subtitle')).toBe('publish_zone:subtitle');
    expect(validateCapabilityName('publish_zone:*')).toBe('publish_zone:*');
    expect(validateCapabilityName('emit_scene_event:doorbell.ring')).toBe('emit_scene_event:doorbell.ring');
    expect(validateCapabilityName('lease:priority:7')).toBe('lease:priority:7');
  });

  it('rejects reserved scene/system event prefixes', () => {
    try {
      validateCapabilityName('emit_scene_event:system.shutdown');
      expect.fail('Expected validateCapabilityName to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigCapabilityValidationError);
      const typedError = error as ConfigCapabilityValidationError;
      expect(typedError.code).toBe(CONFIG_RESERVED_EVENT_PREFIX);
      expect(typedError.details).toEqual({
        capability: 'emit_scene_event:system.shutdown',
        prefix: 'system.'
      });
    }
  });

  it('rejects non-canonical names with closest-match hint', () => {
    try {
      validateCapabilityName('createTiles');
      expect.fail('Expected validateCapabilityName to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigCapabilityValidationError);
      const typedError = error as ConfigCapabilityValidationError;
      expect(typedError.code).toBe(CONFIG_UNKNOWN_CAPABILITY);
      expect(typedError.details).toEqual({
        unknown: 'createTiles',
        hint: 'did you mean create_tiles?'
      });
    }
  });

  it('rejects legacy aliases with explicit replacement hints', () => {
    const scenarios = [
      { unknown: 'read_scene', hint: 'did you mean read_scene_topology?' },
      { unknown: 'receive_input', hint: 'did you mean access_input_events?' },
      { unknown: 'zone_publish', hint: 'did you mean publish_zone:<zone_name>?' }
    ];

    for (const scenario of scenarios) {
      try {
        validateCapabilityName(scenario.unknown);
        expect.fail(`expected ${scenario.unknown} to throw`);
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigCapabilityValidationError);
        const typedError = error as ConfigCapabilityValidationError;
        expect(typedError.code).toBe(CONFIG_UNKNOWN_CAPABILITY);
        expect(typedError.details).toEqual({
          unknown: scenario.unknown,
          hint: scenario.hint
        });
      }
    }
  });

  it('rejects malformed parameterized capability names', () => {
    const malformed = [
      'publish_zone:',
      'emit_scene_event:',
      'lease:priority:high',
      'lease:priority:-1'
    ];

    for (const capability of malformed) {
      expect(() => validateCapabilityName(capability)).toThrowError(CONFIG_UNKNOWN_CAPABILITY);
    }
  });
});

describe('validateCapabilityNames', () => {
  it('accepts a fully valid capability list', () => {
    const validated = validateCapabilityNames([
      'create_tiles',
      'publish_zone:subtitle',
      'emit_scene_event:doorbell.ring',
      'lease:priority:2',
      'resident_mcp'
    ]);

    expect(validated).toEqual([
      'create_tiles',
      'publish_zone:subtitle',
      'emit_scene_event:doorbell.ring',
      'lease:priority:2',
      'resident_mcp'
    ]);
  });
});
