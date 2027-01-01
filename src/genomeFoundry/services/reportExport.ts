import { getTrait } from '../data/traits';
import { getCatalogueCase } from '../data/diseaseCatalogue';
import type { AnalysisBundle, FoundryExperiment, OrganismRecord, SelectedTrait } from '../types';
import { buildPdfDocument, downloadBlob } from './pdfExport';

export interface FoundryReport {
  title: string;
  generatedAt: string;
  researchObjective: string;
  referenceOrganism: {
    scientificName: string;
    commonName: string;
    taxonId: number;
    assemblyName: string;
    assemblyAccession: string;
    datasetVersion: string;
    retrievedOn: string;
  };
  desiredPhenotype: Array<{ traitId: string; label: string; expression: number; complexity: string }>;
  comparativeAnalysis: AnalysisBundle['findings'];
  supportingEvidence: AnalysisBundle['references'];
  theoreticalConstraints: string[];
  hypotheticalOutcomes: string[];
  limitationsAndUncertainties: string[];
  references: AnalysisBundle['references'];
  experiment?: {
    id: string;
    specimenId: string;
    version: number;
    notes: string;
  };
  humanDiseaseGenetics?: {
    condition: string;
    genes: string[];
    documentedMechanism: string;
    hypotheticalModifications: string[];
    limitations: string[];
    researchQuestions: string[];
  };
  disclaimer: string;
}

export function buildFoundryReport(options: {
  objective: string;
  organism: OrganismRecord;
  traits: SelectedTrait[];
  analysis: AnalysisBundle;
  experiment?: FoundryExperiment | null;
}): FoundryReport {
  return {
    title: `Genome Foundry report — ${options.organism.scientificName}`,
    generatedAt: new Date().toISOString(),
    researchObjective: options.objective || 'Explore reference genomic context and hypothetical phenotype hypotheses.',
    referenceOrganism: {
      scientificName: options.organism.scientificName,
      commonName: options.organism.commonName,
      taxonId: options.organism.taxonId,
      assemblyName: options.organism.assembly.assemblyName,
      assemblyAccession: options.organism.assembly.accession,
      datasetVersion: options.organism.datasetVersion,
      retrievedOn: options.organism.retrievedOn,
    },
    desiredPhenotype: options.traits.map((selected) => {
      const trait = getTrait(selected.traitId);
      return {
        traitId: selected.traitId,
        label: trait?.label ?? selected.traitId,
        expression: selected.expression,
        complexity: trait?.complexity ?? 'unknown',
      };
    }),
    comparativeAnalysis: options.analysis.findings,
    supportingEvidence: options.analysis.references,
    theoreticalConstraints: options.analysis.assessments.flatMap((item) => item.developmentalDependencies),
    hypotheticalOutcomes: options.analysis.assessments.map(
      (item) => `${item.traitLabel}: ${item.category.replaceAll('-', ' ')}. ${item.theoreticalFeasibility}`,
    ),
    limitationsAndUncertainties: options.analysis.limitations,
    references: options.analysis.references,
    experiment: options.experiment
      ? {
          id: options.experiment.id,
          specimenId: options.experiment.specimenId,
          version: options.experiment.version,
          notes: options.experiment.researchNotes,
        }
      : undefined,
    humanDiseaseGenetics: (() => {
      const study = options.experiment?.selectedConditionId ? getCatalogueCase(options.experiment.selectedConditionId) : undefined;
      if (!study) return undefined;
      return {
        condition: study.name,
        genes: study.geneSymbols,
        documentedMechanism: study.mechanism,
        hypotheticalModifications: (options.experiment?.hypotheticalModifications ?? []).map((item) => `${item.symbol}: ${item.kind}`),
        limitations: study.limitations,
        researchQuestions: study.researchQuestions,
      };
    })(),
    disclaimer:
      'This report contains research annotations and simulation results. It does not contain executable biological engineering designs, synthesis-ready sequences, gene-editing instructions, or clinical treatment recommendations.',
  };
}

export function reportToPlainText(report: FoundryReport): string {
  const lines = [
    report.title,
    `Generated: ${report.generatedAt}`,
    '',
    'Research objective',
    report.researchObjective,
    '',
    'Reference organism',
    `${report.referenceOrganism.scientificName} (${report.referenceOrganism.commonName})`,
    `Taxon ${report.referenceOrganism.taxonId}; ${report.referenceOrganism.assemblyName} ${report.referenceOrganism.assemblyAccession}`,
    `Dataset retrieved ${report.referenceOrganism.retrievedOn}`,
    '',
    'Desired phenotype',
    ...report.desiredPhenotype.map((item) => `- ${item.label} [${item.complexity}] expression display ${item.expression}`),
    '',
    'Comparative analysis',
    ...report.comparativeAnalysis.map((item) => `- ${item.title}: ${item.detail}`),
    '',
    'Theoretical constraints',
    ...report.theoreticalConstraints.map((item) => `- ${item}`),
    '',
    'Hypothetical outcomes',
    ...report.hypotheticalOutcomes.map((item) => `- ${item}`),
    '',
    'Limitations and uncertainties',
    ...report.limitationsAndUncertainties.map((item) => `- ${item}`),
    '',
    'References',
    ...report.references.map((item) => `- ${item.label} ${item.url}`),
    '',
    ...(report.humanDiseaseGenetics
      ? [
          'Human disease genetics',
          `Condition: ${report.humanDiseaseGenetics.condition}`,
          `Genes: ${report.humanDiseaseGenetics.genes.join(', ') || 'none asserted'}`,
          report.humanDiseaseGenetics.documentedMechanism,
          'Hypothetical modifications',
          ...report.humanDiseaseGenetics.hypotheticalModifications.map((item) => `- ${item}`),
          'Biological limitations',
          ...report.humanDiseaseGenetics.limitations.map((item) => `- ${item}`),
          'Research questions',
          ...report.humanDiseaseGenetics.researchQuestions.map((item) => `- ${item}`),
          '',
        ]
      : []),
    report.disclaimer,
  ];
  return lines.join('\n');
}

export function exportFoundryReportJson(report: FoundryReport): void {
  downloadBlob(
    `${report.referenceOrganism.scientificName.replaceAll(' ', '_')}_genome_foundry_report.json`,
    new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
  );
}

export function exportFoundryReportPdf(report: FoundryReport): void {
  downloadBlob(
    `${report.referenceOrganism.scientificName.replaceAll(' ', '_')}_genome_foundry_report.pdf`,
    buildPdfDocument(report.title, reportToPlainText(report)),
  );
}
