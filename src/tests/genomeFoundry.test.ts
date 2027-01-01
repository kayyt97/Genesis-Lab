import { describe, expect, test } from 'bun:test';
import { listReferenceOrganisms, getReferenceOrganism, freezeReferenceOrganism } from '../genomeFoundry/data/library';
import { searchGenes } from '../genomeFoundry/services/libraryService';
import { PHENOTYPE_TRAITS } from '../genomeFoundry/data/traits';
import { MECHANISMS } from '../genomeFoundry/data/mechanisms';
import {
  addHypotheticalAnnotation,
  assertReferenceImmutable,
  createSimulationState,
  revertAllAnnotations,
  undoSimulation,
} from '../genomeFoundry/services/simulationLayer';
import { runComparativeAnalysis } from '../genomeFoundry/services/comparativeEngine';
import { assessPlausibility } from '../genomeFoundry/services/plausibilityEngine';
import {
  duplicateExperiment,
  loadFoundryExperiments,
  saveFoundryExperiments,
  upsertExperiment,
  FOUNDRY_EXPERIMENTS_KEY,
} from '../genomeFoundry/services/experimentPersistence';
import { buildFoundryReport, reportToPlainText } from '../genomeFoundry/services/reportExport';
import { buildPdfDocument } from '../genomeFoundry/services/pdfExport';
import { searchHumanDisease } from '../genomeFoundry/services/diseaseExplorer';
import { listCatalogueCases, investigationFor } from '../genomeFoundry/data/diseaseCatalogue';
import { modelInterventionOutcome, DEFAULT_ENVIRONMENT } from '../genomeFoundry/services/interventionModel';
import type { FoundryExperiment } from '../genomeFoundry/types';

const memoryStore = new Map<string, string>();

function installMemoryStorage() {
  const storage = {
    getItem: (key: string) => memoryStore.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memoryStore.set(key, value);
    },
    removeItem: (key: string) => {
      memoryStore.delete(key);
    },
    clear: () => memoryStore.clear(),
    key: (index: number) => [...memoryStore.keys()][index] ?? null,
    get length() {
      return memoryStore.size;
    },
  };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
}

describe('Genome Foundry reference library', () => {
  test('includes the six requested organisms with real NCBI accessions', () => {
    const organisms = listReferenceOrganisms();
    expect(organisms).toHaveLength(7);
    const byName = Object.fromEntries(organisms.map((item) => [item.scientificName, item]));
    expect(byName['Xenopus tropicalis'].assembly.accession).toBe('GCF_000004195.4');
    expect(byName['Ambystoma mexicanum'].assembly.accession).toBe('GCF_040938575.1');
    expect(byName['Danio rerio'].assembly.accession).toBe('GCF_052040795.2');
    expect(byName['Gallus gallus'].assembly.accession).toBe('GCF_016699485.2');
    expect(byName['Anolis carolinensis'].assembly.accession).toBe('GCF_035594765.1');
    expect(byName['Mus musculus'].assembly.accession).toBe('GCF_000001635.27');
    expect(byName['Homo sapiens'].assembly.accession).toBe('GCF_000001405.40');
    expect(byName['Homo sapiens'].assembly.assemblyName).toBe('GRCh38.p14');
    expect(byName['Homo sapiens'].taxonId).toBe(9606);
  });

  test('human reference includes chromosomes 1-22, X, Y and mitochondrial DNA', () => {
    const human = getReferenceOrganism('GF-HSAP');
    const names = human?.chromosomes.map((chr) => chr.name) ?? [];
    for (const expected of [...Array.from({ length: 22 }, (_, index) => String(index + 1)), 'X', 'Y', 'MT']) {
      expect(names).toContain(expected);
    }
    const htt = human?.seedGenes.find((gene) => gene.symbol === 'HTT');
    expect(htt?.geneId).toBe('3064');
    expect(htt?.chromosome).toBe('4');
    expect(human?.seedGenes.some((gene) => gene.symbol === 'CFTR' && gene.geneId === '1080')).toBe(true);
  });

  test('chromosome records come from assembly reports and are not empty', () => {
    for (const organism of listReferenceOrganisms()) {
      expect(organism.chromosomes.length).toBeGreaterThan(0);
      expect(organism.chromosomes.every((chr) => chr.refseq && chr.length > 0)).toBe(true);
      expect(organism.retrievedOn).toBe('2027-01-01');
    }
  });

  test('seed genes keep retrieved identifiers and do not invent missing records', () => {
    const mouse = getReferenceOrganism('GF-MMUS');
    const tyr = mouse?.seedGenes.find((gene) => gene.symbol.toLowerCase() === 'tyr');
    expect(tyr?.geneId).toBe('22173');
    expect(tyr?.chromosome).toBe('7');
    const zebrafish = getReferenceOrganism('GF-DRE');
    expect(zebrafish?.seedGenes.some((gene) => gene.symbol === 'mitfa')).toBe(true);
    const axolotl = getReferenceOrganism('GF-AMEX');
    expect(axolotl?.ensemblSpecies).toBeNull();
  });

  test('gene search finds tyr without requiring the matching chromosome to be selected first', async () => {
    const zebrafish = getReferenceOrganism('GF-DRE');
    expect(zebrafish).toBeTruthy();
    const rows = await searchGenes(zebrafish!, 'tyr');
    expect(rows.some((gene) => gene.symbol.toLowerCase() === 'tyr' && gene.chromosome === '15')).toBe(true);
  });
});

describe('Genome Foundry simulation layer', () => {
  test('hypothetical annotations do not mutate the reference organism', () => {
    const organism = freezeReferenceOrganism(getReferenceOrganism('GF-MMUS')!);
    const before = freezeReferenceOrganism(organism);
    const gene = organism.seedGenes[0];
    const state = addHypotheticalAnnotation(
      createSimulationState(organism.id),
      organism,
      gene,
      'loss-of-function-hypothesis',
      'Abstract hypothesis only',
    );
    expect(state.annotations).toHaveLength(1);
    expect(state.annotations[0].layer).toBe('simulated-experimental-annotation');
    expect(assertReferenceImmutable(before, organism)).toBe(true);
  });

  test('undo and revert restore an empty annotation list', () => {
    const organism = getReferenceOrganism('GF-DRE')!;
    let state = createSimulationState(organism.id);
    state = addHypotheticalAnnotation(state, organism, organism.seedGenes[0], 'regulatory-uncertainty', 'note');
    state = undoSimulation(state);
    expect(state.annotations).toHaveLength(0);
    state = addHypotheticalAnnotation(state, organism, organism.seedGenes[0], 'regulatory-uncertainty', 'note');
    state = revertAllAnnotations(state);
    expect(state.annotations).toHaveLength(0);
  });
});

describe('Genome Foundry analysis', () => {
  test('native zebrafish stripes are supported as species observations', async () => {
    const base = getReferenceOrganism('GF-DRE')!;
    const result = await runComparativeAnalysis({
      base,
      comparison: null,
      traits: [{ traitId: 'trait-horizontal-stripes', expression: 0.8 }],
      dataMode: 'demonstration',
    });
    expect(result.findings.some((finding) => finding.category === 'supported-by-existing-evidence')).toBe(true);
    const assessments = assessPlausibility({
      base,
      comparison: null,
      traits: [{ traitId: 'trait-horizontal-stripes', expression: 0.8 }],
      findings: result.findings,
    });
    expect(assessments[0].category).toBe('supported-by-existing-evidence');
    expect(JSON.stringify(assessments)).not.toMatch(/compatibility score/i);
  });

  test('cross-species feather request on mouse is not treated as supported transfer', async () => {
    const base = getReferenceOrganism('GF-MMUS')!;
    const comparison = getReferenceOrganism('GF-GGAL')!;
    const traits = [{ traitId: 'trait-feathers', expression: 1 }];
    const result = await runComparativeAnalysis({ base, comparison, traits, dataMode: 'demonstration' });
    const assessments = assessPlausibility({ base, comparison, traits, findings: result.findings });
    expect(['highly-speculative', 'insufficient-evidence', 'plausible-but-unvalidated']).toContain(assessments[0].category);
    expect(assessments[0].category).not.toBe('supported-by-existing-evidence');
  });

  test('conflicting pigment traits are flagged', async () => {
    const base = getReferenceOrganism('GF-MMUS')!;
    const traits = [
      { traitId: 'trait-reduced-melanin', expression: 1 },
      { traitId: 'trait-increased-melanin', expression: 1 },
    ];
    const result = await runComparativeAnalysis({ base, comparison: null, traits, dataMode: 'demonstration' });
    const assessments = assessPlausibility({ base, comparison: null, traits, findings: result.findings });
    expect(assessments.every((item) => item.category === 'conflicting-evidence')).toBe(true);
  });

  test('trait catalogue distinguishes complexity classes', () => {
    expect(PHENOTYPE_TRAITS.some((trait) => trait.complexity === 'developmentally-complex')).toBe(true);
    expect(PHENOTYPE_TRAITS.some((trait) => trait.complexity === 'polygenic')).toBe(true);
    expect(MECHANISMS.every((item) => item.references.length > 0)).toBe(true);
  });
});

describe('Genome Foundry persistence and reports', () => {
  test('experiments persist and reload', () => {
    installMemoryStorage();
    const experiment: FoundryExperiment = {
      id: 'GF-EXP-TEST',
      specimenId: 'GF-SPC-TEST',
      name: 'Persistence check',
      baseOrganismId: 'GF-MMUS',
      comparisonOrganismId: null,
      referenceGenomeVersion: 'GRCm39',
      referenceAssemblyAccession: 'GCF_000001635.27',
      desiredCharacteristics: [],
      hypotheticalModifications: [],
      comparativeFindings: [],
      plausibilityAssessment: [],
      visualPreview: { label: 'Speculative visual hypothesis', viewingAngle: 'lateral', speculative: true },
      scientificReferences: [],
      researchNotes: 'note',
      createdAt: '2027-01-01T00:00:00.000Z',
      updatedAt: '2027-01-01T00:00:00.000Z',
      version: 1,
      versionHistory: [],
    };
    expect(saveFoundryExperiments([experiment]).ok).toBe(true);
    expect(loadFoundryExperiments()[0]?.specimenId).toBe('GF-SPC-TEST');
    const updated = upsertExperiment(loadFoundryExperiments(), { ...experiment, name: 'Persistence check v2' });
    expect(updated[0].version).toBe(2);
    expect(updated[0].versionHistory).toHaveLength(1);
    const copy = duplicateExperiment(updated[0]);
    expect(copy.id).not.toBe(updated[0].id);
    expect(localStorage.getItem(FOUNDRY_EXPERIMENTS_KEY)).toBeTruthy();
  });

  test('reports include limitations and exclude engineering instructions', async () => {
    const organism = getReferenceOrganism('GF-XTROP')!;
    const analysis = await runComparativeAnalysis({
      base: organism,
      comparison: null,
      traits: [{ traitId: 'trait-webbed-feet', expression: 0.5 }],
      dataMode: 'demonstration',
    });
    const report = buildFoundryReport({
      objective: 'Document uncertainty',
      organism,
      traits: [{ traitId: 'trait-webbed-feet', expression: 0.5 }],
      analysis: {
        generatedAt: new Date().toISOString(),
        dataMode: 'demonstration',
        findings: analysis.findings,
        assessments: [],
        limitations: analysis.limitations,
        references: analysis.references,
      },
    });
    const text = reportToPlainText(report);
    expect(text).toContain('does not contain executable biological engineering designs');
    expect(text.toLowerCase()).not.toContain('guide rna');
    expect(text.toLowerCase()).not.toContain('pam site');
    expect(text.toLowerCase()).toContain('clinical treatment recommendations');
    const pdf = buildPdfDocument(report.title, text);
    expect(pdf.type).toBe('application/pdf');
    expect(pdf.size).toBeGreaterThan(100);
  });
});

describe('Genome Foundry human disease genetics', () => {
  test('case library distinguishes disease classes and includes the requested conditions', () => {
    const names = listCatalogueCases().map((item) => item.name);
    expect(names).toContain('Cystic fibrosis');
    expect(names).toContain('Sickle cell disease');
    expect(names).toContain('Phenylketonuria');
    expect(names).toContain("Huntington's disease");
    expect(names).toContain('Duchenne muscular dystrophy');
    expect(names).toContain('Hereditary cancer susceptibility');
    expect(names).toContain('Russell-Silver syndrome');
    expect(listCatalogueCases().some((item) => item.diseaseClass === 'imprinting')).toBe(true);
    expect(listCatalogueCases().some((item) => item.diseaseClass === 'polygenic')).toBe(true);
    expect(listCatalogueCases().some((item) => item.diseaseClass === 'chromosomal')).toBe(true);
    expect(names).toContain("Ménière's disease");
    expect(names).toContain('Asthma');
    expect(names).toContain('Rheumatoid arthritis');
    expect(names).toContain('Marfan syndrome');
    const meniere = listCatalogueCases().find((item) => item.id === 'case-meniere')!;
    expect(investigationFor(meniere).causativeGenes).toHaveLength(0);
    expect(investigationFor(meniere).originClass).toBe('unresolved');
  });

  test('disease search resolves cystic fibrosis and HTT without substituting SLC6A4', async () => {
    const human = getReferenceOrganism('GF-HSAP')!;
    const byCondition = await searchHumanDisease({
      organism: human,
      field: 'condition',
      query: 'cystic fibrosis',
      dataMode: 'demonstration',
    });
    expect(byCondition.caseStudy?.geneIds).toContain('1080');
    expect(byCondition.genes.some((gene) => gene.symbol === 'CFTR')).toBe(true);

    const byGene = await searchHumanDisease({
      organism: human,
      field: 'gene',
      query: 'HTT',
      dataMode: 'demonstration',
    });
    expect(byGene.genes.some((gene) => gene.geneId === '3064' && gene.symbol === 'HTT')).toBe(true);
    expect(byGene.genes.some((gene) => gene.symbol === 'SLC6A4')).toBe(false);
  });

  test('human restoration annotations remain simulation-only and reports stay non-clinical', async () => {
    const human = freezeReferenceOrganism(getReferenceOrganism('GF-HSAP')!);
    const before = freezeReferenceOrganism(human);
    const cftr = human.seedGenes.find((gene) => gene.symbol === 'CFTR')!;
    const state = addHypotheticalAnnotation(
      createSimulationState(human.id),
      human,
      cftr,
      'restoration-of-function-hypothesis',
      'Educational hypothesis only',
    );
    expect(state.annotations[0]?.kind).toBe('restoration-of-function-hypothesis');
    expect(assertReferenceImmutable(before, human)).toBe(true);

    const report = buildFoundryReport({
      objective: 'Inspect documented CFTR mechanism',
      organism: human,
      traits: [],
      analysis: {
        generatedAt: new Date().toISOString(),
        dataMode: 'demonstration',
        findings: [],
        assessments: [],
        limitations: ['Educational model only'],
        references: human.references,
      },
      experiment: {
        id: 'GF-EXP-HUMAN',
        specimenId: 'GF-SPC-HUMAN',
        name: 'Human CF case',
        baseOrganismId: human.id,
        comparisonOrganismId: null,
        referenceGenomeVersion: human.assembly.assemblyName,
        referenceAssemblyAccession: human.assembly.accession,
        desiredCharacteristics: [],
        hypotheticalModifications: state.annotations,
        comparativeFindings: [],
        plausibilityAssessment: [],
        visualPreview: { label: 'Speculative visual hypothesis', viewingAngle: 'lateral', speculative: true },
        scientificReferences: human.references,
        researchNotes: 'note',
        createdAt: '2027-01-01T00:00:00.000Z',
        updatedAt: '2027-01-01T00:00:00.000Z',
        version: 1,
        versionHistory: [],
        selectedConditionId: 'case-cf',
      },
    });
    const text = reportToPlainText(report);
    expect(text).toContain('Cystic fibrosis');
    expect(text).toContain('CFTR');
    expect(text.toLowerCase()).not.toContain('prescribe');
    expect(text.toLowerCase()).not.toContain('guide rna');
  });

  test('loss-of-function hypotheses are potentially disruptive and do not claim disease elimination', () => {
    const asthma = listCatalogueCases().find((item) => item.id === 'case-asthma')!;
    const outcome = modelInterventionOutcome(
      asthma,
      [{
        id: 'ANN-1',
        organismId: 'GF-HSAP',
        geneId: '94103',
        symbol: 'ORMDL3',
        chromosome: '17',
        kind: 'loss-of-function-hypothesis',
        note: 'abstract',
        createdAt: '2027-01-01T00:00:00.000Z',
        layer: 'simulated-experimental-annotation',
      }],
      DEFAULT_ENVIRONMENT.map((item) => item.id === 'env-allergen' ? { ...item, active: true } : item),
    );
    expect(outcome.category).toBe('potentially-disruptive');
    expect(outcome.possibleDisruption.join(' ')).toContain('not assumed to eliminate disease');
    expect(outcome.unknownInteractions.join(' ')).toContain('not as a genetic mutation');
  });
});
