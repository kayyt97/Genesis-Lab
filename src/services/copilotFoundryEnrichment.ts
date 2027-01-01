import { investigationFor } from '../genomeFoundry/data/diseaseCatalogue';
import type { HypotheticalChangeKind } from '../genomeFoundry/types';
import type { CopilotStudyDesign } from '../types/copilot';
import {
  FOUNDRY_ANNOTATION_KINDS,
  HUMAN_FOUNDRY_ORGANISM_ID,
  geneExistsInFoundryCatalogue,
  isSupportedAnnotationKind,
  matchDiseaseCase,
  resolveFoundryOrganismId,
  resolveVirtualLabOrganismId,
} from './copilotCatalogue';

export type FoundryAnnotationDraft = {
  symbol: string;
  kind: HypotheticalChangeKind | string;
  note: string;
  evidenceClassification?: 'established' | 'emerging' | 'conflicting' | 'hypothetical' | 'insufficient';
  rationale?: string;
  functionalConsequences?: string;
  uncertainties?: string;
};

function annotationNote(parts: string[]): string {
  return parts.filter(Boolean).join(' ');
}

function catalogueAnnotationsForDisease(objective: string, organismId: string): FoundryAnnotationDraft[] {
  const disease = matchDiseaseCase(objective);
  if (!disease) return [];
  const investigation = investigationFor(disease);
  const annotations: FoundryAnnotationDraft[] = [];

  for (const gene of investigation.causativeGenes) {
    if (!geneExistsInFoundryCatalogue(organismId, gene.symbol)) continue;
    annotations.push({
      symbol: gene.symbol,
      kind: 'loss-of-function-hypothesis',
      evidenceClassification: gene.relation === 'established-causation' ? 'established' : 'hypothetical',
      rationale: gene.note,
      functionalConsequences: `A hypothetical reduction in ${gene.symbol} function may be relevant to ${disease.name}, but this is not evidence that changing the gene eliminates disease.`,
      uncertainties: 'Normal gene function, pleiotropy and pathway interactions remain incompletely modelled.',
      note: annotationNote([
        gene.note,
        `Hypothetical loss-of-function investigation of ${gene.symbol} for ${disease.name}.`,
        'This annotation does not claim disease elimination or clinical efficacy.',
      ]),
    });
  }

  for (const gene of investigation.susceptibilityGenes) {
    if (!geneExistsInFoundryCatalogue(organismId, gene.symbol)) continue;
    if (annotations.some((item) => item.symbol.toUpperCase() === gene.symbol.toUpperCase())) continue;
    annotations.push({
      symbol: gene.symbol,
      kind: 'regulatory-uncertainty',
      evidenceClassification: gene.relation === 'statistical-association' ? 'emerging' : 'hypothetical',
      rationale: gene.note,
      functionalConsequences: `${gene.symbol} is recorded as a susceptibility or association candidate for ${disease.name}, not as a proven cause.`,
      uncertainties: 'Association is not causation. Environmental and polygenic effects are unresolved.',
      note: annotationNote([
        gene.note,
        `${gene.symbol} is treated as a regulatory-uncertainty investigation, not a causal knockout.`,
      ]),
    });
  }

  return annotations;
}

function sanitizeAnnotations(
  annotations: FoundryAnnotationDraft[],
  organismId: string,
): { kept: FoundryAnnotationDraft[]; rejected: string[] } {
  const kept: FoundryAnnotationDraft[] = [];
  const rejected: string[] = [];
  for (const annotation of annotations) {
    if (!geneExistsInFoundryCatalogue(organismId, annotation.symbol)) {
      rejected.push(`${annotation.symbol} is not in the ${organismId} seed catalogue.`);
      continue;
    }
    if (!isSupportedAnnotationKind(annotation.kind)) {
      rejected.push(`${annotation.symbol} used unsupported annotation type ${annotation.kind}.`);
      continue;
    }
    kept.push(annotation);
  }
  return { kept, rejected };
}

export function enrichCopilotStudy(study: CopilotStudyDesign, objective: string): CopilotStudyDesign {
  const disease = matchDiseaseCase(`${objective} ${study.researchTitle} ${study.researchQuestion}`);
  const genomeObjective = Boolean(disease)
    || study.simulationPlan.engine === 'genome-foundry'
    || study.simulationPlan.engine === 'combined'
    || /genome|gene|disease|meniere|cystic|inherit/i.test(objective);

  const resolvedVirtual = resolveVirtualLabOrganismId(study.simulationPlan.organismId);
  const resolvedFoundry =
    resolveFoundryOrganismId(study.simulationPlan.foundry?.organismId)
    ?? resolveFoundryOrganismId(study.simulationPlan.organismId)
    ?? (genomeObjective ? HUMAN_FOUNDRY_ORGANISM_ID : null);

  const organismId = resolvedFoundry ?? HUMAN_FOUNDRY_ORGANISM_ID;
  const existing = sanitizeAnnotations(study.simulationPlan.foundry?.annotations ?? [], organismId);
  const generated = existing.kept.length ? existing.kept : catalogueAnnotationsForDisease(objective, organismId);
  const investigation = disease ? investigationFor(disease) : null;
  const reasons: string[] = [...existing.rejected];

  if (disease && !generated.length) {
    reasons.push(
      investigation?.unresolvedNotes[0]
        ?? `No catalogue gene record supports a hypothetical annotation for ${disease.name}.`,
    );
  }
  if (genomeObjective && !disease && !generated.length) {
    reasons.push('No matching disease or seed-catalogue gene record was available for a Genome Foundry annotation.');
  }

  let engine = study.simulationPlan.engine;
  if (genomeObjective && generated.length && (engine === 'unsupported' || !engine)) {
    engine = 'genome-foundry';
  }
  if (genomeObjective && !generated.length) {
    engine = 'unsupported';
  }

  const foundry = genomeObjective || study.simulationPlan.foundry
    ? {
        organismId,
        diseaseCaseId: disease?.id ?? study.simulationPlan.foundry?.diseaseCaseId ?? null,
        annotations: generated,
      }
    : study.simulationPlan.foundry;

  return {
    ...study,
    limitationsAndUncertainty: [
      ...study.limitationsAndUncertainty,
      ...reasons,
      'Reference genomes remain immutable. Genome Foundry outputs are qualitative hypothetical assessments.',
    ].filter((item, index, all) => all.indexOf(item) === index),
    simulationPlan: {
      ...study.simulationPlan,
      engine,
      organismId: resolvedVirtual,
      foundry,
      unsupportedParameters: [
        ...study.simulationPlan.unsupportedParameters,
        ...(!generated.length && genomeObjective ? ['Genome Foundry annotation'] : []),
      ].filter((item, index, all) => all.indexOf(item) === index),
      notes: [
        study.simulationPlan.notes,
        disease ? `Matched disease catalogue entry: ${disease.name} (${disease.id}).` : '',
        resolvedFoundry ? `Genome Foundry organism: ${resolvedFoundry}.` : '',
      ].filter(Boolean).join(' '),
    },
  };
}

export function revalidateFoundryPlan(study: CopilotStudyDesign): CopilotStudyDesign {
  return enrichCopilotStudy(study, `${study.researchTitle} ${study.researchQuestion}`);
}

export { FOUNDRY_ANNOTATION_KINDS };
