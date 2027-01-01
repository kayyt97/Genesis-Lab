import { describe, expect, test } from 'bun:test';
import {
  HUMAN_FOUNDRY_ORGANISM_ID,
  matchDiseaseCase,
  resolveFoundryOrganismId,
  resolveVirtualLabOrganismId,
} from '../services/copilotCatalogue';
import { enrichCopilotStudy } from '../services/copilotFoundryEnrichment';
import { assessSimulationCompatibility } from '../services/copilotStudyValidation';
import { runApprovedCopilotSimulation } from '../services/copilotSimulation';
import type { CopilotStudyDesign } from '../types/copilot';

function baseStudy(overrides: Partial<CopilotStudyDesign> = {}): CopilotStudyDesign {
  return {
    researchTitle: 'Genome Foundry investigation',
    researchQuestion: 'Which catalogue genes can be examined computationally?',
    scientificRationale: 'Genome Foundry supports hypothetical annotations on reference genomes.',
    primaryHypothesis: 'A catalogue-supported annotation can be assessed qualitatively.',
    secondaryHypotheses: [],
    supportingEvidence: [],
    references: [],
    genesAndPathways: [],
    independentVariables: [],
    dependentVariables: [],
    controlledVariables: [],
    experimentalGroups: [],
    controlGroups: [],
    sampleSize: { proposed: 'qualitative review', justification: 'Foundry assessments are not numerical culture runs.' },
    simulationParameters: [],
    expectedOutcomes: [],
    successCriteria: [],
    failureCriteria: [],
    confoundingFactors: [],
    limitationsAndUncertainty: [],
    statisticalAnalysis: 'Not applicable to qualitative Foundry assessment.',
    confidenceAssessment: { overall: 'insufficient', rationale: 'Depends on catalogue evidence.' },
    causalVsAssociationNotes: [],
    interventionCautions: ['Do not treat annotations as treatments.'],
    simulationPlan: {
      engine: 'genome-foundry',
      organismId: null,
      durationHours: 1,
      seed: null,
      variabilityEnabled: false,
      experimentalEnvironment: null,
      controlEnvironment: null,
      foundry: { organismId: '', diseaseCaseId: null, annotations: [] },
      unsupportedParameters: [],
      notes: '',
    },
    integrityStatement: 'In silico only.',
    ...overrides,
  };
}

describe('catalogue resolution', () => {
  test('selects GF-HSAP for human names and rejects invented identifiers', () => {
    expect(resolveFoundryOrganismId('human')).toBe(HUMAN_FOUNDRY_ORGANISM_ID);
    expect(resolveFoundryOrganismId('Homo sapiens')).toBe('GF-HSAP');
    expect(resolveFoundryOrganismId('GF-HSAP')).toBe('GF-HSAP');
    expect(resolveFoundryOrganismId('ORG-ECOLI')).toBeNull();
    expect(resolveFoundryOrganismId('GF-NOT-A-REAL-GENOME')).toBeNull();
    expect(resolveVirtualLabOrganismId('Escherichia coli')).toBe('ORG-ECOLI');
    expect(resolveVirtualLabOrganismId('GF-HSAP')).toBeNull();
  });

  test('recognises Ménière disease spellings', () => {
    expect(matchDiseaseCase("genetic contributors to Ménière's disease")?.id).toBe('case-meniere');
    expect(matchDiseaseCase('Meniere disease investigation')?.id).toBe('case-meniere');
    expect(matchDiseaseCase('Ménière syndrome research')?.id).toBe('case-meniere');
  });
});

describe('Foundry study enrichment and execution', () => {
  test('Ménière study stays non-executable without invented genes', () => {
    const enriched = enrichCopilotStudy(baseStudy(), "Investigate genetic contributors to Ménière's disease");
    expect(enriched.simulationPlan.foundry?.organismId).toBe('GF-HSAP');
    expect(enriched.simulationPlan.foundry?.diseaseCaseId).toBe('case-meniere');
    expect(enriched.simulationPlan.foundry?.annotations).toEqual([]);
    expect(enriched.simulationPlan.engine).toBe('unsupported');
    const compatibility = assessSimulationCompatibility(enriched.simulationPlan);
    expect(compatibility.runnable).toBe(false);
    expect(enriched.limitationsAndUncertainty.join(' ')).toMatch(/causative gene|unresolved|annotation/i);
  });

  test('cystic fibrosis enrichment creates a valid executable Foundry study', () => {
    const enriched = enrichCopilotStudy(baseStudy(), 'Investigate CFTR in cystic fibrosis using Genome Foundry');
    expect(enriched.simulationPlan.engine).toBe('genome-foundry');
    expect(enriched.simulationPlan.foundry?.organismId).toBe('GF-HSAP');
    expect(enriched.simulationPlan.foundry?.annotations.some((item) => item.symbol === 'CFTR')).toBe(true);
    expect(assessSimulationCompatibility(enriched.simulationPlan).runnable).toBe(true);
    const result = runApprovedCopilotSimulation(enriched);
    expect(result.engine).toBe('genome-foundry');
    expect(result.foundryOutcome?.notes.join(' ')).toContain('qualitative');
    expect(result.comparisons).toEqual([]);
  });

  test('invalid genes and annotation types fail validation', () => {
    const invalidGene = assessSimulationCompatibility({
      ...baseStudy().simulationPlan,
      foundry: {
        organismId: 'GF-HSAP',
        diseaseCaseId: 'case-cf',
        annotations: [{ symbol: 'NOTAGENE', kind: 'loss-of-function-hypothesis', note: 'invalid' }],
      },
    });
    expect(invalidGene.runnable).toBe(false);

    const invalidKind = assessSimulationCompatibility({
      ...baseStudy().simulationPlan,
      foundry: {
        organismId: 'GF-HSAP',
        diseaseCaseId: 'case-cf',
        annotations: [{ symbol: 'CFTR', kind: 'crispr-knockout', note: 'unsupported' }],
      },
    });
    expect(invalidKind.runnable).toBe(false);
  });

  test('manual annotation correction can make a study executable without inventing genes', () => {
    const meniere = enrichCopilotStudy(baseStudy(), "Ménière's disease");
    expect(assessSimulationCompatibility(meniere.simulationPlan).runnable).toBe(false);
    const corrected: CopilotStudyDesign = {
      ...meniere,
      simulationPlan: {
        ...meniere.simulationPlan,
        engine: 'genome-foundry',
        foundry: {
          organismId: 'GF-HSAP',
          diseaseCaseId: 'case-meniere',
          annotations: [{
            symbol: 'CFTR',
            kind: 'regulatory-uncertainty',
            note: 'Manual catalogue annotation for computational review only. Not a claim that CFTR causes Ménière’s disease.',
            evidenceClassification: 'hypothetical',
          }],
        },
        unsupportedParameters: [],
      },
    };
    expect(assessSimulationCompatibility(corrected.simulationPlan).runnable).toBe(true);
    expect(runApprovedCopilotSimulation(corrected).engine).toBe('genome-foundry');
  });
});
