import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import {
  evaluateRfcSourceAttributionGovernance,
  type SourceAttributionDocument,
  type SourceAttributionGovernanceReport,
  type SourceAttributionRationaleEntry,
  type SourceAttributionTraceabilityEntry,
  type SourceAttributionViolation
} from './rfc-source-attribution-governance.ts';

const DEFAULT_CHANGE_ID = 'rfc-assistant-governance-alignment-wave-2';
const DEFAULT_BASELINE_REF = 'origin/main';
const DEFAULT_METADATA_RELATIVE_PATH = 'governance/rfc-source-attribution-gate.json';

type GateStatus = 'pass' | 'fail';

interface SourceAttributionGovernanceGateMetadata {
  rationaleEntries: SourceAttributionRationaleEntry[];
  traceabilityEntries: SourceAttributionTraceabilityEntry[];
  reconciledConflicts: string[];
}

export interface SourceAttributionGovernanceGateOptions {
  rootDir?: string;
  changeId?: string;
  baselineRef?: string;
  metadataPath?: string;
}

export interface SourceAttributionGovernanceGateResult {
  gate: 'rfc-source-attribution-governance';
  status: GateStatus;
  changeId: string;
  evaluatedAt: string;
  baselineRef: string;
  metadataPath: string | null;
  documents: string[];
  summary: {
    documentCount: number;
    baselineDocumentCount: number;
    rationaleEntryCount: number;
    traceabilityEntryCount: number;
    reconciledConflictCount: number;
    violationCount: number;
  };
  violations: SourceAttributionViolation[];
}

export type SourceAttributionGovernanceGateErrorCode =
  | 'SPEC_DIR_NOT_FOUND'
  | 'NO_SPEC_FILES'
  | 'METADATA_FILE_NOT_FOUND'
  | 'INVALID_METADATA'
  | 'BASELINE_READ_FAILED';

export class SourceAttributionGovernanceGateError extends Error {
  readonly code: SourceAttributionGovernanceGateErrorCode;

  constructor(code: SourceAttributionGovernanceGateErrorCode, message: string) {
    super(message);
    this.name = 'SourceAttributionGovernanceGateError';
    this.code = code;
  }
}

export function runRfcSourceAttributionGovernanceGate(
  options: SourceAttributionGovernanceGateOptions = {}
): SourceAttributionGovernanceGateResult {
  const rootDir = resolve(options.rootDir ?? process.cwd());
  const changeId = options.changeId ?? DEFAULT_CHANGE_ID;
  const baselineRef = options.baselineRef ?? DEFAULT_BASELINE_REF;
  const normalizedBaselineRef = baselineRef.trim();

  const specsRoot = join(rootDir, 'openspec', 'changes', changeId, 'specs');
  if (!existsSync(specsRoot)) {
    throw new SourceAttributionGovernanceGateError(
      'SPEC_DIR_NOT_FOUND',
      `Spec directory not found: ${toPosixRelative(rootDir, specsRoot)}`
    );
  }

  const specFiles = listSpecFiles(specsRoot).sort();
  if (specFiles.length === 0) {
    throw new SourceAttributionGovernanceGateError(
      'NO_SPEC_FILES',
      `No spec.md files found under: ${toPosixRelative(rootDir, specsRoot)}`
    );
  }

  const metadataPath = resolveMetadataPath(rootDir, changeId, options.metadataPath);
  const metadata = loadMetadata(rootDir, metadataPath, options.metadataPath !== undefined);

  const documents = specFiles.map((absoluteFilePath) =>
    loadDocument(rootDir, changeId, absoluteFilePath)
  );
  let baselineDocuments: SourceAttributionDocument[] = [];
  if (normalizedBaselineRef.length > 0) {
    assertBaselineRefIsReadable(rootDir, baselineRef);
    baselineDocuments = loadBaselineDocuments(rootDir, baselineRef, documents);
  }
  const report = evaluateRfcSourceAttributionGovernance({
    documents,
    baselineDocuments,
    rationaleEntries: metadata.rationaleEntries,
    traceabilityEntries: metadata.traceabilityEntries,
    reconciledConflicts: metadata.reconciledConflicts
  });

  return formatGateResult(
    rootDir,
    changeId,
    normalizedBaselineRef,
    metadataPath,
    documents,
    report,
    metadata,
    baselineDocuments
  );
}

function formatGateResult(
  rootDir: string,
  changeId: string,
  baselineRef: string,
  metadataPath: string,
  documents: SourceAttributionDocument[],
  report: SourceAttributionGovernanceReport,
  metadata: SourceAttributionGovernanceGateMetadata,
  baselineDocuments: SourceAttributionDocument[]
): SourceAttributionGovernanceGateResult {
  return {
    gate: 'rfc-source-attribution-governance',
    status: report.blocking ? 'fail' : 'pass',
    changeId,
    evaluatedAt: new Date().toISOString(),
    baselineRef,
    metadataPath: existsSync(metadataPath) ? toPosixRelative(rootDir, metadataPath) : null,
    documents: documents.map((document) => document.filePath),
    summary: {
      documentCount: documents.length,
      baselineDocumentCount: baselineDocuments.length,
      rationaleEntryCount: metadata.rationaleEntries.length,
      traceabilityEntryCount: metadata.traceabilityEntries.length,
      reconciledConflictCount: metadata.reconciledConflicts.length,
      violationCount: report.violations.length
    },
    violations: report.violations
  };
}

function resolveMetadataPath(rootDir: string, changeId: string, metadataPath?: string): string {
  if (metadataPath) {
    return resolve(rootDir, metadataPath);
  }
  return resolve(
    rootDir,
    'openspec',
    'changes',
    changeId,
    DEFAULT_METADATA_RELATIVE_PATH
  );
}

function loadMetadata(
  rootDir: string,
  metadataPath: string,
  wasExplicit: boolean
): SourceAttributionGovernanceGateMetadata {
  if (!existsSync(metadataPath)) {
    if (wasExplicit) {
      throw new SourceAttributionGovernanceGateError(
        'METADATA_FILE_NOT_FOUND',
        `Metadata file not found: ${toPosixRelative(rootDir, metadataPath)}`
      );
    }

    return {
      rationaleEntries: [],
      traceabilityEntries: [],
      reconciledConflicts: []
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(metadataPath, 'utf8')) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new SourceAttributionGovernanceGateError(
      'INVALID_METADATA',
      `Failed to parse metadata JSON (${toPosixRelative(rootDir, metadataPath)}): ${message}`
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new SourceAttributionGovernanceGateError(
      'INVALID_METADATA',
      `Metadata root must be a JSON object (${toPosixRelative(rootDir, metadataPath)}).`
    );
  }

  const record = parsed as Record<string, unknown>;
  return {
    rationaleEntries: parseRationaleEntries(
      rootDir,
      metadataPath,
      record.rationaleEntries
    ),
    traceabilityEntries: parseTraceabilityEntries(
      rootDir,
      metadataPath,
      record.traceabilityEntries
    ),
    reconciledConflicts: parseStringArray(
      rootDir,
      metadataPath,
      record.reconciledConflicts,
      'reconciledConflicts'
    )
  };
}

function parseRationaleEntries(
  rootDir: string,
  metadataPath: string,
  value: unknown
): SourceAttributionRationaleEntry[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw invalidMetadataField(rootDir, metadataPath, 'rationaleEntries', 'array');
  }

  return value.map((item, index) => {
    const record = assertRecord(
      rootDir,
      metadataPath,
      `rationaleEntries[${index}]`,
      item
    );
    return {
      changeId: assertString(rootDir, metadataPath, `rationaleEntries[${index}].changeId`, record.changeId),
      filePath: assertString(rootDir, metadataPath, `rationaleEntries[${index}].filePath`, record.filePath),
      requirement: assertString(
        rootDir,
        metadataPath,
        `rationaleEntries[${index}].requirement`,
        record.requirement
      ),
      rationale: assertString(rootDir, metadataPath, `rationaleEntries[${index}].rationale`, record.rationale),
      historyRef: assertString(rootDir, metadataPath, `rationaleEntries[${index}].historyRef`, record.historyRef)
    };
  });
}

function parseTraceabilityEntries(
  rootDir: string,
  metadataPath: string,
  value: unknown
): SourceAttributionTraceabilityEntry[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw invalidMetadataField(rootDir, metadataPath, 'traceabilityEntries', 'array');
  }

  return value.map((item, index) => {
    const record = assertRecord(
      rootDir,
      metadataPath,
      `traceabilityEntries[${index}]`,
      item
    );

    return {
      changeId: assertString(
        rootDir,
        metadataPath,
        `traceabilityEntries[${index}].changeId`,
        record.changeId
      ),
      filePath: assertString(
        rootDir,
        metadataPath,
        `traceabilityEntries[${index}].filePath`,
        record.filePath
      ),
      requirement: assertString(
        rootDir,
        metadataPath,
        `traceabilityEntries[${index}].requirement`,
        record.requirement
      ),
      rfcClauses: parseRequiredStringArray(
        rootDir,
        metadataPath,
        record.rfcClauses,
        `traceabilityEntries[${index}].rfcClauses`
      ),
      affectedSpecs: parseRequiredStringArray(
        rootDir,
        metadataPath,
        record.affectedSpecs,
        `traceabilityEntries[${index}].affectedSpecs`
      )
    };
  });
}

function assertRecord(
  rootDir: string,
  metadataPath: string,
  field: string,
  value: unknown
): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalidMetadataField(rootDir, metadataPath, field, 'object');
  }
  return value as Record<string, unknown>;
}

function parseStringArray(
  rootDir: string,
  metadataPath: string,
  value: unknown,
  field: string
): string[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw invalidMetadataField(rootDir, metadataPath, field, 'array');
  }

  return value.map((item, index) =>
    assertString(rootDir, metadataPath, `${field}[${index}]`, item)
  );
}

function parseRequiredStringArray(
  rootDir: string,
  metadataPath: string,
  value: unknown,
  field: string
): string[] {
  if (value === undefined) {
    throw invalidMetadataField(rootDir, metadataPath, field, 'array');
  }
  return parseStringArray(rootDir, metadataPath, value, field);
}

function assertString(
  rootDir: string,
  metadataPath: string,
  field: string,
  value: unknown
): string {
  if (typeof value !== 'string') {
    throw invalidMetadataField(rootDir, metadataPath, field, 'string');
  }
  return value;
}

function invalidMetadataField(
  rootDir: string,
  metadataPath: string,
  field: string,
  expected: string
): SourceAttributionGovernanceGateError {
  return new SourceAttributionGovernanceGateError(
    'INVALID_METADATA',
    `Invalid metadata field ${field}: expected ${expected} (${toPosixRelative(rootDir, metadataPath)}).`
  );
}

function listSpecFiles(directory: string): string[] {
  const collected: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = join(directory, entry.name);
    if (entry.isDirectory()) {
      collected.push(...listSpecFiles(absolutePath));
      continue;
    }

    if (entry.isFile() && entry.name === 'spec.md') {
      collected.push(absolutePath);
    }
  }
  return collected;
}

function loadDocument(rootDir: string, changeId: string, absoluteFilePath: string): SourceAttributionDocument {
  return {
    changeId,
    filePath: toPosixRelative(rootDir, absoluteFilePath),
    content: readFileSync(absoluteFilePath, 'utf8')
  };
}

function loadBaselineDocuments(
  rootDir: string,
  baselineRef: string,
  documents: SourceAttributionDocument[]
): SourceAttributionDocument[] {
  const baselineDocuments: SourceAttributionDocument[] = [];
  for (const document of documents) {
    const content = readGitFileAtRef(rootDir, baselineRef, document.filePath);
    if (content === null) {
      continue;
    }
    baselineDocuments.push({
      ...document,
      content
    });
  }
  return baselineDocuments;
}

function assertBaselineRefIsReadable(rootDir: string, baselineRef: string): void {
  try {
    execFileSync('git', ['rev-parse', '--verify', `${baselineRef}^{commit}`], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
  } catch (error) {
    throw new SourceAttributionGovernanceGateError(
      'BASELINE_READ_FAILED',
      `Unable to resolve baseline ref ${baselineRef}: ${formatExecFileError(error)}`
    );
  }
}

function readGitFileAtRef(rootDir: string, baselineRef: string, filePath: string): string | null {
  try {
    return execFileSync('git', ['show', `${baselineRef}:${filePath}`], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
  } catch (error) {
    if (isMissingPathAtRefError(error)) {
      return null;
    }
    throw new SourceAttributionGovernanceGateError(
      'BASELINE_READ_FAILED',
      `Unable to read ${filePath} from baseline ref ${baselineRef}: ${formatExecFileError(error)}`
    );
  }
}

function isMissingPathAtRefError(error: unknown): boolean {
  const stderr = formatExecFileError(error);
  return stderr.includes('does not exist in') || stderr.includes('exists on disk, but not in');
}

function formatExecFileError(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return String(error);
  }

  const maybe = error as {
    message?: unknown;
    stderr?: unknown;
  };
  if (typeof maybe.stderr === 'string' && maybe.stderr.trim().length > 0) {
    return maybe.stderr.trim();
  }
  if (Buffer.isBuffer(maybe.stderr)) {
    return maybe.stderr.toString('utf8').trim();
  }
  if (typeof maybe.message === 'string' && maybe.message.trim().length > 0) {
    return maybe.message.trim();
  }
  return String(error);
}

function toPosixRelative(rootDir: string, absolutePath: string): string {
  return relative(rootDir, absolutePath).split(sep).join('/');
}
