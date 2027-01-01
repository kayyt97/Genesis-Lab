import { describe, expect, test } from 'bun:test';
import { detectResearchArea } from '../services/researchAreaDetect';
import { assessSimulationCompatibility, validateStudyDesign } from '../services/copilotStudyValidation';
import { runApprovedCopilotSimulation } from '../services/copilotSimulation';
import { duplicateCopilotStudy, exportCopilotStudy } from '../services/copilotPersistence';
import { defaultEnvironment } from '../data/demoData';
import type { CopilotStudyDesign, SavedCopilotStudy } from '../types/copilot';

const study: CopilotStudyDesign = {
  researchTitle: 'Educational oxygen comparison',
  researchQuestion: 'Does modelled oxygen change A549 viability?',
  scientificRationale: 'Virtual Lab includes oxygen in the tumour-cell educational stress rule.',
  primaryHypothesis: 'Lower modelled oxygen will change simulated viability versus control.',
  secondaryHypotheses: [],
  supportingEvidence: [],
  references: [],
  genesAndPathways: [],
  independentVariables: [{ name: 'oxygen', unit: '%', plannedValues: '5 vs 21' }],
  dependentVariables: [{ name: 'viability', unit: '%' }],
  controlledVariables: [{ name: 'temperature', unit: '°C', value: '37' }],
  experimentalGroups: ['5% oxygen'],
  controlGroups: ['21% oxygen'],
  sampleSize: { proposed: '1 paired run', justification: 'Deterministic engine' },
  simulationParameters: [{ name: 'durationHours', value: '2', unit: 'h', supportedByEngine: true }],
  expectedOutcomes: ['Engine completes'],
  successCriteria: ['Both groups finish'],
  failureCriteria: ['Organism unsupported'],
  confoundingFactors: [],
  limitationsAndUncertainty: ['Educational model'],
  statisticalAnalysis: 'Descriptive comparison',
  confidenceAssessment: { overall: 'hypothetical', rationale: 'Educational model' },
  causalVsAssociationNotes: [],
  interventionCautions: ['No gene deletion is assumed to cure disease.'],
  simulationPlan: {
    engine: 'virtual-lab',
    organismId: 'ORG-CL-A549',
    durationHours: 2,
    seed: 42,
    variabilityEnabled: false,
    experimentalEnvironment: { ...defaultEnvironment, oxygen: 5 },
    controlEnvironment: { ...defaultEnvironment, oxygen: 21 },
    foundry: null,
    unsupportedParameters: [],
    notes: 'Educational comparison',
  },
  integrityStatement: 'In silico only.',
};

describe('research area detection', () => {
  test('detects cancer and genome objectives', () => {
    expect(detectResearchArea('A549 tumour oxygen response')).toBe('cancer-research');
    expect(detectResearchArea('CFTR inherited cystic fibrosis')).toBe('inherited-condition');
    expect(detectResearchArea('TP53 gene expression regulation', '/genome-foundry')).toBe('gene-expression');
  });
});

describe('simulation compatibility', () => {
  test('accepts a simulation-ready cell line and rejects taxonomy ids', () => {
    expect(validateStudyDesign(study)).toEqual([]);
    expect(assessSimulationCompatibility(study.simulationPlan).runnable).toBe(true);
    const blocked = assessSimulationCompatibility({
      ...study.simulationPlan,
      organismId: 'ORG-TUM-C4029',
    });
    expect(blocked.runnable).toBe(false);
  });

  test('runs the real engine and does not invent metrics', () => {
    const result = runApprovedCopilotSimulation(study);
    expect(result.provenance).toBe('model-output');
    expect(result.experimental?.viability).toBeGreaterThanOrEqual(0);
    expect(result.control?.viability).toBeGreaterThanOrEqual(0);
    expect(result.comparisons.some((row) => row.name === 'viability')).toBe(true);
  });

  test('records unsupported parameters instead of pretending they ran', () => {
    const result = runApprovedCopilotSimulation({
      ...study,
      simulationPlan: { ...study.simulationPlan, unsupportedParameters: ['CRISPR efficiency'] },
    });
    expect(result.unsupportedParameters).toContain('CRISPR efficiency');
  });
});

describe('study persistence helpers', () => {
  test('duplicate and export keep engine provenance labels', () => {
    const saved: SavedCopilotStudy = {
      id: 'COPILOT-1',
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:00Z',
      objective: 'test',
      researchArea: 'cancer-research',
      modelRole: 'research',
      study,
      acceptedParameters: true,
      simulation: runApprovedCopilotSimulation(study),
    };
    const copy = duplicateCopilotStudy(saved);
    expect(copy.parentStudyId).toBe('COPILOT-1');
    expect(copy.simulation).toBeUndefined();
    const exported = exportCopilotStudy(saved);
    expect(exported).toContain('genesis-simulation-engine');
    expect(exported).toContain('not clinical findings');
  });
});
