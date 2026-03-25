import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const CLI_PATH = join(
  process.cwd(),
  'scripts',
  'verify-rfc-source-attribution-governance.mjs'
);

function createWorkspaceRoot(): string {
  return mkdtempSync(join(tmpdir(), 'rfc-source-attribution-gate-'));
}

function writeSpec(rootDir: string, changeId: string, content: string): void {
  const specPath = join(rootDir, 'openspec', 'changes', changeId, 'specs', 'assistant', 'spec.md');
  mkdirSync(join(rootDir, 'openspec', 'changes', changeId, 'specs', 'assistant'), {
    recursive: true
  });
  writeFileSync(specPath, content);
}

function writeMetadata(rootDir: string, changeId: string, traceabilityRequirement: string): void {
  writeMetadataPayload(rootDir, changeId, {
    rationaleEntries: [],
    traceabilityEntries: [
      {
        changeId,
        filePath: `openspec/changes/${changeId}/specs/assistant/spec.md`,
        requirement: traceabilityRequirement,
        rfcClauses: ['RFC 0008 §3.2'],
        affectedSpecs: [`openspec/changes/${changeId}/specs/assistant/spec.md`]
      }
    ],
    reconciledConflicts: []
  });
}

function writeMetadataPayload(rootDir: string, changeId: string, payload: Record<string, unknown>): void {
  const metadataPath = join(
    rootDir,
    'openspec',
    'changes',
    changeId,
    'governance',
    'rfc-source-attribution-gate.json'
  );
  mkdirSync(join(rootDir, 'openspec', 'changes', changeId, 'governance'), {
    recursive: true
  });
  writeFileSync(metadataPath, JSON.stringify(payload, null, 2));
}

function runGate(
  rootDir: string,
  changeId: string,
  options: { baselineRef?: string } = {}
) {
  const args = [CLI_PATH, '--root', rootDir, '--change-id', changeId];
  if (options.baselineRef !== undefined) {
    args.push('--baseline-ref', options.baselineRef);
  }

  const command = spawnSync(process.execPath, args, {
    encoding: 'utf8',
    env: {
      ...process.env,
      NODE_OPTIONS: ''
    }
  });

  const stdout = command.stdout.trim();
  const payload = stdout.length > 0 ? (JSON.parse(stdout) as Record<string, unknown>) : null;
  return {
    ...command,
    payload
  };
}

describe('verify-rfc-source-attribution-governance CLI', () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('returns exit code 0 with machine-readable pass output when no violations are found', () => {
    const root = createWorkspaceRoot();
    roots.push(root);
    const changeId = 'assistant-governance-fixture';

    writeSpec(
      root,
      changeId,
      [
        '### Requirement: Assistant pacing policy',
        '',
        'Assistant responses stay concise under interactive latency budgets.',
        '',
        'Source: RFC 0009, RFC 0010',
        '',
        '### Requirement: Acceptance gates require traceability proof',
        '',
        'Acceptance includes requirement-to-RFC traceability.',
        '',
        'Source: RFC 0008',
        ''
      ].join('\n')
    );
    writeMetadata(root, changeId, 'Acceptance gates require traceability proof');

    const result = runGate(root, changeId, { baselineRef: '' });
    expect(result.status).toBe(0);
    expect(result.payload?.status).toBe('pass');
    expect(result.payload?.gate).toBe('rfc-source-attribution-governance');
    expect(result.payload?.summary).toMatchObject({
      violationCount: 0,
      documentCount: 1
    });
  });

  it('returns exit code 1 and violation details when governance failures are present', () => {
    const root = createWorkspaceRoot();
    roots.push(root);
    const changeId = 'assistant-governance-fail-fixture';

    writeSpec(
      root,
      changeId,
      [
        '### Requirement: Assistant response policy',
        '',
        'Assistant responses should remain stable.',
        '',
        'Source: RFC 0002',
        ''
      ].join('\n')
    );

    const result = runGate(root, changeId, { baselineRef: '' });
    expect(result.status).toBe(1);
    expect(result.payload?.status).toBe('fail');

    const violationCodes = ((result.payload?.violations as Array<{ code: string }>) ?? []).map(
      (item) => item.code
    );
    expect(violationCodes).toContain('MISSING_SUBSYSTEM_RFC_SOURCE');
    expect(violationCodes).toContain('UMBRELLA_ONLY_ATTRIBUTION');
  });

  it('returns exit code 2 with machine-readable errors for invalid inputs', () => {
    const root = createWorkspaceRoot();
    roots.push(root);

    const result = runGate(root, 'does-not-exist');
    expect(result.status).toBe(2);
    expect(result.payload?.status).toBe('error');
    expect(result.payload?.error).toMatchObject({
      code: 'SPEC_DIR_NOT_FOUND'
    });
  });

  it('returns exit code 2 when traceability metadata omits required arrays', () => {
    const root = createWorkspaceRoot();
    roots.push(root);
    const changeId = 'assistant-governance-invalid-metadata-fixture';

    writeSpec(
      root,
      changeId,
      [
        '### Requirement: Acceptance gates require traceability proof',
        '',
        'Acceptance includes requirement-to-RFC traceability.',
        '',
        'Source: RFC 0008',
        ''
      ].join('\n')
    );
    writeMetadataPayload(root, changeId, {
      rationaleEntries: [],
      traceabilityEntries: [
        {
          changeId,
          filePath: `openspec/changes/${changeId}/specs/assistant/spec.md`,
          requirement: 'Acceptance gates require traceability proof',
          affectedSpecs: [`openspec/changes/${changeId}/specs/assistant/spec.md`]
        }
      ],
      reconciledConflicts: []
    });

    const result = runGate(root, changeId, { baselineRef: '' });
    expect(result.status).toBe(2);
    expect(result.payload?.status).toBe('error');
    expect(result.payload?.error).toMatchObject({
      code: 'INVALID_METADATA'
    });
  });

  it('returns exit code 2 when baseline ref cannot be resolved', () => {
    const root = createWorkspaceRoot();
    roots.push(root);
    const changeId = 'assistant-governance-baseline-ref-fixture';

    writeSpec(
      root,
      changeId,
      [
        '### Requirement: Acceptance gates require traceability proof',
        '',
        'Acceptance includes requirement-to-RFC traceability.',
        '',
        'Source: RFC 0008',
        ''
      ].join('\n')
    );
    writeMetadata(root, changeId, 'Acceptance gates require traceability proof');

    const result = runGate(root, changeId, {
      baselineRef: 'refs/heads/does-not-exist'
    });
    expect(result.status).toBe(2);
    expect(result.payload?.status).toBe('error');
    expect(result.payload?.error).toMatchObject({
      code: 'BASELINE_READ_FAILED'
    });
  });
});
