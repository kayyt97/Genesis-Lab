const EVIDENCE_LABELS = new Set(['established', 'emerging', 'conflicting', 'hypothetical', 'insufficient']);
const RELATIONS = new Set(['causal', 'association', 'pathway', 'unknown']);
const ENGINES = new Set(['virtual-lab', 'genome-foundry', 'combined', 'unsupported']);
const HYPOTHESES = new Set(['supported', 'not-supported', 'inconclusive']);

const STUDY_ARRAY_FIELDS = [
  'secondaryHypotheses',
  'supportingEvidence',
  'references',
  'genesAndPathways',
  'independentVariables',
  'dependentVariables',
  'controlledVariables',
  'experimentalGroups',
  'controlGroups',
  'simulationParameters',
  'expectedOutcomes',
  'successCriteria',
  'failureCriteria',
  'confoundingFactors',
  'limitationsAndUncertainty',
  'causalVsAssociationNotes',
  'interventionCautions',
] as const;

const ANALYSIS_ARRAY_FIELDS = [
  'observedSimulatedOutcomes',
  'interpretation',
  'anomalies',
  'recommendedFurtherStudies',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function camelCaseKey(key: string): string {
  return key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

function rewriteKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(rewriteKeys);
  if (!isRecord(value)) return value;
  const next: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    next[camelCaseKey(key)] = rewriteKeys(nested);
  }
  return next;
}

function unwrap(value: unknown, keys: string[]): unknown {
  if (!isRecord(value)) return value;
  for (const key of keys) {
    if (isRecord(value[key])) return value[key];
  }
  return value;
}

function asArray(value: unknown): unknown {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return value;
}

function asNumber(value: unknown): unknown {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return value;
}

function asBoolean(value: unknown): unknown {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalised = value.trim().toLowerCase();
    if (normalised === 'true') return true;
    if (normalised === 'false') return false;
  }
  return value;
}

function asEnum(value: unknown, allowed: Set<string>): unknown {
  if (typeof value !== 'string') return value;
  const normalised = value.trim().toLowerCase().replace(/[_\s]+/g, '-');
  return allowed.has(normalised) ? normalised : value;
}

function coerceEnvironment(value: unknown): unknown {
  if (value == null) return value;
  if (!isRecord(value)) return value;
  const next = { ...value };
  for (const key of [
    'temperature',
    'ph',
    'oxygen',
    'carbonDioxide',
    'humidity',
    'pressure',
    'salinity',
    'nutrientAvailability',
    'radiationExposure',
    'incubationTime',
  ]) {
    if (key in next) next[key] = asNumber(next[key]);
  }
  return next;
}

export function normaliseStudyDesign(input: unknown): unknown {
  const unwrapped = unwrap(rewriteKeys(input), ['study', 'studyDesign', 'design']);
  if (!isRecord(unwrapped)) return unwrapped;
  const next: Record<string, unknown> = { ...unwrapped };

  for (const field of STUDY_ARRAY_FIELDS) {
    if (field in next) next[field] = asArray(next[field]);
  }

  if (Array.isArray(next.supportingEvidence)) {
    next.supportingEvidence = next.supportingEvidence.map((item) => {
      if (!isRecord(item)) return item;
      return {
        ...item,
        evidenceLabel: asEnum(item.evidenceLabel, EVIDENCE_LABELS),
        referenceIdentifiers: asArray(item.referenceIdentifiers),
      };
    });
  }

  if (Array.isArray(next.references)) {
    next.references = next.references.map((item) => {
      if (!isRecord(item)) return item;
      return { ...item, evidenceLabel: asEnum(item.evidenceLabel, EVIDENCE_LABELS) };
    });
  }

  if (Array.isArray(next.genesAndPathways)) {
    next.genesAndPathways = next.genesAndPathways.map((item) => {
      if (!isRecord(item)) return item;
      return { ...item, relation: asEnum(item.relation, RELATIONS) };
    });
  }

  if (Array.isArray(next.simulationParameters)) {
    next.simulationParameters = next.simulationParameters.map((item) => {
      if (!isRecord(item)) return item;
      return {
        ...item,
        value: item.value == null ? item.value : String(item.value),
        supportedByEngine: asBoolean(item.supportedByEngine),
      };
    });
  }

  if (isRecord(next.confidenceAssessment)) {
    next.confidenceAssessment = {
      ...next.confidenceAssessment,
      overall: asEnum(next.confidenceAssessment.overall, EVIDENCE_LABELS),
    };
  }

  if (isRecord(next.simulationPlan)) {
    const plan = { ...next.simulationPlan };
    plan.engine = asEnum(plan.engine, ENGINES);
    if ('durationHours' in plan) plan.durationHours = asNumber(plan.durationHours);
    if ('seed' in plan && plan.seed != null) plan.seed = asNumber(plan.seed);
    if ('variabilityEnabled' in plan) plan.variabilityEnabled = asBoolean(plan.variabilityEnabled);
    if ('experimentalEnvironment' in plan) plan.experimentalEnvironment = coerceEnvironment(plan.experimentalEnvironment);
    if ('controlEnvironment' in plan) plan.controlEnvironment = coerceEnvironment(plan.controlEnvironment);
    if ('unsupportedParameters' in plan) plan.unsupportedParameters = asArray(plan.unsupportedParameters);
    if (isRecord(plan.foundry) && 'annotations' in plan.foundry) {
      plan.foundry = { ...plan.foundry, annotations: asArray(plan.foundry.annotations) };
    }
    next.simulationPlan = plan;
  }

  return next;
}

export function normaliseAnalysis(input: unknown): unknown {
  const unwrapped = unwrap(rewriteKeys(input), ['analysis', 'reportBundle']);
  if (!isRecord(unwrapped)) return unwrapped;
  const next: Record<string, unknown> = { ...unwrapped };
  for (const field of ANALYSIS_ARRAY_FIELDS) {
    if (field in next) next[field] = asArray(next[field]);
  }
  if ('hypothesisAssessment' in next) {
    next.hypothesisAssessment = asEnum(next.hypothesisAssessment, HYPOTHESES);
  }
  return next;
}
