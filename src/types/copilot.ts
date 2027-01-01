import type { EnvironmentConditions, OrganismSimulationState } from './index';
import type { HypotheticalChangeKind } from '../genomeFoundry/types';

export type EvidenceLabel =
  | 'established'
  | 'emerging'
  | 'conflicting'
  | 'hypothetical'
  | 'insufficient';

export type ResearchArea =
  | 'cancer-research'
  | 'genome-disease'
  | 'gene-expression'
  | 'genotype-phenotype'
  | 'inherited-condition'
  | 'polygenic-multifactorial'
  | 'therapeutic-mechanism'
  | 'pathway-simulation'
  | 'virtual-lab'
  | 'general';

export type CopilotModelRole = 'research' | 'economical';

export interface CopilotEnvironment extends EnvironmentConditions {}

export interface CopilotSimulationPlan {
  engine: 'virtual-lab' | 'genome-foundry' | 'combined' | 'unsupported';
  organismId: string | null;
  durationHours: number;
  seed: number | null;
  variabilityEnabled: boolean;
  experimentalEnvironment: CopilotEnvironment | null;
  controlEnvironment: CopilotEnvironment | null;
  foundry: {
    organismId: string;
    diseaseCaseId: string | null;
    annotations: Array<{
      symbol: string;
      kind: HypotheticalChangeKind | string;
      note: string;
      evidenceClassification?: EvidenceLabel;
      rationale?: string;
      functionalConsequences?: string;
      uncertainties?: string;
    }>;
  } | null;
  unsupportedParameters: string[];
  notes: string;
}

export interface CopilotStudyDesign {
  researchTitle: string;
  researchQuestion: string;
  scientificRationale: string;
  primaryHypothesis: string;
  secondaryHypotheses: string[];
  supportingEvidence: Array<{
    statement: string;
    evidenceLabel: EvidenceLabel;
    referenceIdentifiers: string[];
  }>;
  references: Array<{
    source: string;
    title: string;
    identifier: string;
    url: string;
    evidenceLabel: EvidenceLabel;
  }>;
  genesAndPathways: Array<{
    name: string;
    role: string;
    relation: 'causal' | 'association' | 'pathway' | 'unknown';
  }>;
  independentVariables: Array<{ name: string; unit: string; plannedValues: string }>;
  dependentVariables: Array<{ name: string; unit: string }>;
  controlledVariables: Array<{ name: string; unit: string; value: string }>;
  experimentalGroups: string[];
  controlGroups: string[];
  sampleSize: { proposed: string; justification: string };
  simulationParameters: Array<{
    name: string;
    value: string;
    unit: string;
    supportedByEngine: boolean;
  }>;
  expectedOutcomes: string[];
  successCriteria: string[];
  failureCriteria: string[];
  confoundingFactors: string[];
  limitationsAndUncertainty: string[];
  statisticalAnalysis: string;
  confidenceAssessment: { overall: EvidenceLabel; rationale: string };
  causalVsAssociationNotes: string[];
  interventionCautions: string[];
  simulationPlan: CopilotSimulationPlan;
  integrityStatement: string;
}

export interface CopilotMetricComparison {
  name: string;
  unit: string;
  experimental: number | null;
  control: number | null;
  delta: number | null;
}

export interface CopilotEngineRun {
  engine: 'virtual-lab' | 'genome-foundry';
  organismId?: string;
  seed?: number;
  durationHours?: number;
  experimental?: OrganismSimulationState;
  control?: OrganismSimulationState;
  comparisons: CopilotMetricComparison[];
  foundryOutcome?: {
    category: string;
    mechanismsAddressed: string[];
    mechanismsUnresolved: string[];
    possibleDisruption: string[];
    notes: string[];
  };
  unsupportedParameters: string[];
  completedAt: string;
  provenance: 'model-output';
}

export interface CopilotAnalysis {
  observedSimulatedOutcomes: string[];
  interpretation: string[];
  experimentalVsControl: string;
  hypothesisAssessment: 'supported' | 'not-supported' | 'inconclusive';
  hypothesisRationale: string;
  anomalies: string[];
  statisticalNotes: string;
  uncertainty: string;
  recommendedFurtherStudies: string[];
  report: {
    title: string;
    summary: string;
    methods: string;
    results: string;
    interpretation: string;
    limitations: string;
    integrityStatement: string;
  };
}

export interface SavedCopilotStudy {
  id: string;
  createdAt: string;
  updatedAt: string;
  objective: string;
  researchArea: ResearchArea;
  modelRole: CopilotModelRole;
  study: CopilotStudyDesign;
  acceptedParameters: boolean;
  simulation?: CopilotEngineRun;
  analysis?: CopilotAnalysis;
  parentStudyId?: string;
}

export interface CopilotStatus {
  configured: boolean;
  authenticated: boolean;
  authorised: boolean;
  administrator: boolean;
  models: { research: string; economical: string };
  limits: {
    dailyLimitUsd: number;
    monthlyLimitUsd: number;
    expensiveRequestUsd: number;
    maxOutputTokensResearch: number;
    maxOutputTokensEconomical: number;
  };
  spend: {
    dailySpentUsd: number;
    monthlySpentUsd: number;
    reservedUsd: number;
    dailyLimitUsd: number;
    monthlyLimitUsd: number;
  };
  note: string;
}

export const RESEARCH_AREA_LABELS: Record<ResearchArea, string> = {
  'cancer-research': 'Cancer research',
  'genome-disease': 'Genetic disease susceptibility',
  'gene-expression': 'Gene expression and regulation',
  'genotype-phenotype': 'Genotype–phenotype relationships',
  'inherited-condition': 'Inherited conditions',
  'polygenic-multifactorial': 'Polygenic and multifactorial disease',
  'therapeutic-mechanism': 'Theoretical therapeutic mechanisms',
  'pathway-simulation': 'Simulated disease-associated pathways',
  'virtual-lab': 'Virtual Lab / culture simulation',
  general: 'General computational research',
};

export const COPILOT_STORAGE_KEY = 'genesis-research-copilot-studies-v1';
