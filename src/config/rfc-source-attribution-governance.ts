const UMBRELLA_RFCS = new Set(['RFC 0001', 'RFC 0002']);
const ASSISTANT_PRIMARY_RFCS = new Set(['RFC 0008', 'RFC 0009', 'RFC 0010']);
const PERFORMANCE_RFC = 'RFC 0010';

export const RFC_SOURCE_ATTRIBUTION_GOVERNANCE_REQUIREMENTS = [
  'assistant-facing-subsystem-sources',
  'umbrella-only-attribution-drift',
  'source-updates-versioned-and-reviewable',
  'cross-change-source-consistency',
  'acceptance-gates-traceability-proof',
  'performance-policy-rfc0010-linkage'
] as const;

export interface SourceAttributionDocument {
  changeId: string;
  filePath: string;
  content: string;
}

export interface SourceAttributionRationaleEntry {
  changeId: string;
  filePath: string;
  requirement: string;
  rationale: string;
  historyRef: string;
}

export interface SourceAttributionTraceabilityEntry {
  changeId: string;
  filePath: string;
  requirement: string;
  rfcClauses: string[];
  affectedSpecs: string[];
}

export interface SourceAttributionGovernanceInput {
  documents: SourceAttributionDocument[];
  baselineDocuments: SourceAttributionDocument[];
  rationaleEntries: SourceAttributionRationaleEntry[];
  traceabilityEntries: SourceAttributionTraceabilityEntry[];
  reconciledConflicts: string[];
}

export type SourceAttributionViolationCode =
  | 'MISSING_SUBSYSTEM_RFC_SOURCE'
  | 'UMBRELLA_ONLY_ATTRIBUTION'
  | 'SOURCE_CHANGE_MISSING_RATIONALE'
  | 'CROSS_CHANGE_SOURCE_CONFLICT'
  | 'TRACEABILITY_PROOF_MISSING'
  | 'PERFORMANCE_POLICY_RFC0010_REQUIRED';

export interface SourceAttributionViolation {
  code: SourceAttributionViolationCode;
  changeId: string;
  filePath: string;
  requirement: string;
  message: string;
}

export interface SourceAttributionGovernanceReport {
  blocking: boolean;
  violations: SourceAttributionViolation[];
}

interface ParsedRequirement {
  document: SourceAttributionDocument;
  title: string;
  normalizedTitle: string;
  sourceRefs: string[];
  sourceRfcs: string[];
  body: string;
}

export function evaluateRfcSourceAttributionGovernance(
  input: SourceAttributionGovernanceInput
): SourceAttributionGovernanceReport {
  const violations: SourceAttributionViolation[] = [];
  const parsedDocuments = input.documents.flatMap(parseRequirementsFromDocument);

  const baselineIndex = new Map<string, ParsedRequirement>();
  for (const requirement of input.baselineDocuments.flatMap(parseRequirementsFromDocument)) {
    baselineIndex.set(requirementKey(requirement.document.filePath, requirement.title), requirement);
  }

  for (const requirement of parsedDocuments) {
    if (!isAssistantFacing(requirement)) {
      continue;
    }

    const hasPrimaryAssistantSource = requirement.sourceRfcs.some((rfc) => ASSISTANT_PRIMARY_RFCS.has(rfc));
    if (!hasPrimaryAssistantSource) {
      violations.push({
        code: 'MISSING_SUBSYSTEM_RFC_SOURCE',
        changeId: requirement.document.changeId,
        filePath: requirement.document.filePath,
        requirement: requirement.title,
        message:
          'Assistant-facing requirement lacks subsystem RFC source (expected RFC 0008/0009/0010 or related assistant contract).'
      });
    }

    const hasOnlyUmbrellaSources =
      requirement.sourceRfcs.length > 0 &&
      requirement.sourceRfcs.every((rfc) => UMBRELLA_RFCS.has(rfc));
    if (hasOnlyUmbrellaSources) {
      violations.push({
        code: 'UMBRELLA_ONLY_ATTRIBUTION',
        changeId: requirement.document.changeId,
        filePath: requirement.document.filePath,
        requirement: requirement.title,
        message: 'Assistant-facing requirement is attributed only to umbrella RFC 0001/0002.'
      });
    }

    if (isPerformanceSensitive(requirement) && !requirement.sourceRfcs.includes(PERFORMANCE_RFC)) {
      violations.push({
        code: 'PERFORMANCE_POLICY_RFC0010_REQUIRED',
        changeId: requirement.document.changeId,
        filePath: requirement.document.filePath,
        requirement: requirement.title,
        message: 'Performance-sensitive assistant policy is missing RFC 0010 linkage.'
      });
    }

    if (requiresTraceabilityProof(requirement) && !hasTraceabilityEntry(requirement, input.traceabilityEntries)) {
      violations.push({
        code: 'TRACEABILITY_PROOF_MISSING',
        changeId: requirement.document.changeId,
        filePath: requirement.document.filePath,
        requirement: requirement.title,
        message: 'Acceptance requirement is missing traceability matrix proof entry.'
      });
    }

    const previous = baselineIndex.get(requirementKey(requirement.document.filePath, requirement.title));
    if (!previous) {
      continue;
    }

    if (!equalStringSets(previous.sourceRfcs, requirement.sourceRfcs)) {
      const hasRationale = input.rationaleEntries.some((entry) => {
        return (
          entry.changeId === requirement.document.changeId &&
          entry.filePath === requirement.document.filePath &&
          normalizeRequirementTitle(entry.requirement) === requirement.normalizedTitle &&
          entry.rationale.trim().length > 0 &&
          entry.historyRef.trim().length > 0
        );
      });

      if (!hasRationale) {
        violations.push({
          code: 'SOURCE_CHANGE_MISSING_RATIONALE',
          changeId: requirement.document.changeId,
          filePath: requirement.document.filePath,
          requirement: requirement.title,
          message: 'Attribution source changed without rationale and reviewable history reference.'
        });
      }
    }
  }

  for (const conflict of detectCrossChangeConflicts(
    parsedDocuments,
    new Set(input.reconciledConflicts.map(normalizeRequirementTitle))
  )) {
    violations.push(conflict);
  }

  return {
    blocking: violations.length > 0,
    violations
  };
}

function parseRequirementsFromDocument(document: SourceAttributionDocument): ParsedRequirement[] {
  const lines = document.content.split(/\r?\n/);
  const requirements: ParsedRequirement[] = [];

  let currentTitle = '';
  let currentLines: string[] = [];

  const flush = () => {
    if (!currentTitle) {
      return;
    }

    const sourceLine = currentLines.find((line) => line.trimStart().startsWith('Source:'));
    const sourceRefs = parseSourceReferences(sourceLine);
    requirements.push({
      document,
      title: currentTitle,
      normalizedTitle: normalizeRequirementTitle(currentTitle),
      sourceRefs,
      sourceRfcs: sourceRefs.flatMap(extractRfcReferences),
      body: currentLines.join('\n')
    });
  };

  for (const line of lines) {
    const match = /^###\s+Requirement:\s+(.+)\s*$/.exec(line);
    if (match) {
      flush();
      currentTitle = match[1].trim();
      currentLines = [];
      continue;
    }

    if (currentTitle) {
      currentLines.push(line);
    }
  }

  flush();
  return requirements;
}

function parseSourceReferences(sourceLine: string | undefined): string[] {
  if (!sourceLine) {
    return [];
  }

  const sourceValue = sourceLine.slice(sourceLine.indexOf(':') + 1);
  return sourceValue
    .split(',')
    .map((item) => item.trim().replace(/^`|`$/g, ''))
    .filter((item) => item.length > 0);
}

function extractRfcReferences(sourceRef: string): string[] {
  const matches = sourceRef.matchAll(/RFC\s*0*(\d{1,4})/gi);
  const rfcs = new Set<string>();

  for (const match of matches) {
    const number = Number.parseInt(match[1], 10);
    if (!Number.isNaN(number)) {
      rfcs.add(`RFC ${String(number).padStart(4, '0')}`);
    }
  }

  return Array.from(rfcs);
}

function isAssistantFacing(requirement: ParsedRequirement): boolean {
  const fileSignal = /assistant|planner|intent|conversation|response/i.test(requirement.document.filePath);
  const textSignal = /assistant|planner|intent|conversation|response|truthful|state vocabulary/i.test(
    `${requirement.title}\n${requirement.body}`
  );
  return fileSignal || textSignal;
}

function isPerformanceSensitive(requirement: ParsedRequirement): boolean {
  return /latency|verbosity|pacing|response length|workflow latency|performance|budget/i.test(
    `${requirement.title}\n${requirement.body}`
  );
}

function requiresTraceabilityProof(requirement: ParsedRequirement): boolean {
  return /traceability proof/i.test(requirement.title);
}

function hasTraceabilityEntry(
  requirement: ParsedRequirement,
  entries: SourceAttributionTraceabilityEntry[]
): boolean {
  return entries.some((entry) => {
    return (
      entry.changeId === requirement.document.changeId &&
      entry.filePath === requirement.document.filePath &&
      normalizeRequirementTitle(entry.requirement) === requirement.normalizedTitle &&
      entry.rfcClauses.length > 0 &&
      entry.affectedSpecs.length > 0
    );
  });
}

function detectCrossChangeConflicts(
  requirements: ParsedRequirement[],
  reconciledConflicts: Set<string>
): SourceAttributionViolation[] {
  const grouped = new Map<string, ParsedRequirement[]>();
  for (const requirement of requirements) {
    if (!isAssistantFacing(requirement)) {
      continue;
    }

    const existing = grouped.get(requirement.normalizedTitle);
    if (existing) {
      existing.push(requirement);
    } else {
      grouped.set(requirement.normalizedTitle, [requirement]);
    }
  }

  const conflicts: SourceAttributionViolation[] = [];

  for (const [titleKey, group] of grouped) {
    if (group.length < 2) {
      continue;
    }

    const byChange = new Map<string, ParsedRequirement>();
    for (const requirement of group) {
      if (!byChange.has(requirement.document.changeId)) {
        byChange.set(requirement.document.changeId, requirement);
      }
    }

    if (byChange.size < 2) {
      continue;
    }

    const unique = Array.from(byChange.values());
    const first = unique[0];
    const firstSources = normalizeStringSet(first.sourceRfcs);

    for (const compared of unique.slice(1)) {
      const comparedSources = normalizeStringSet(compared.sourceRfcs);
      const firstAssistantAuthority = firstSources.filter((source) => ASSISTANT_PRIMARY_RFCS.has(source));
      const comparedAssistantAuthority = comparedSources.filter((source) =>
        ASSISTANT_PRIMARY_RFCS.has(source)
      );

      if (firstAssistantAuthority.length === 0 || comparedAssistantAuthority.length === 0) {
        continue;
      }

      if (equalStringSets(firstAssistantAuthority, comparedAssistantAuthority)) {
        continue;
      }

      if (reconciledConflicts.has(titleKey)) {
        continue;
      }

      conflicts.push({
        code: 'CROSS_CHANGE_SOURCE_CONFLICT',
        changeId: compared.document.changeId,
        filePath: compared.document.filePath,
        requirement: compared.title,
        message:
          'Overlapping assistant-facing requirement has incompatible subsystem source authority across changes.'
      });
      break;
    }
  }

  return conflicts;
}

function requirementKey(filePath: string, title: string): string {
  return `${filePath}::${normalizeRequirementTitle(title)}`;
}

function normalizeRequirementTitle(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeStringSet(values: string[]): string[] {
  return Array.from(new Set(values)).sort();
}

function equalStringSets(left: string[], right: string[]): boolean {
  const normalizedLeft = normalizeStringSet(left);
  const normalizedRight = normalizeStringSet(right);
  if (normalizedLeft.length !== normalizedRight.length) {
    return false;
  }

  return normalizedLeft.every((value, index) => value === normalizedRight[index]);
}
