import { investigationFor } from '../data/diseaseCatalogue';
import type { DiseaseCaseStudy } from '../data/humanDiseases';
import type { EnvironmentalFactor, HypotheticalAnnotation, InterventionOutcomeCategory } from '../types';

export interface InterventionOutcome {
  category: InterventionOutcomeCategory;
  functionsPotentiallyAffected: string[];
  mechanismsAddressed: string[];
  mechanismsUnresolved: string[];
  possibleDisruption: string[];
  unknownInteractions: string[];
  compensatoryMechanisms: string[];
  supportingOrContradictingEvidence: string[];
  outstandingQuestions: string[];
}

export const DEFAULT_ENVIRONMENT: EnvironmentalFactor[] = [
  { id: 'env-temp', label: 'Temperature exposure', category: 'temperature', active: false },
  { id: 'env-allergen', label: 'Allergen exposure', category: 'allergen', active: false },
  { id: 'env-inflam', label: 'Inflammatory state', category: 'inflammation', active: false },
];

export function modelInterventionOutcome(
  study: DiseaseCaseStudy,
  annotations: HypotheticalAnnotation[],
  environment: EnvironmentalFactor[],
): InterventionOutcome {
  const investigation = investigationFor(study);
  const activeEnvironment = environment.filter((item) => item.active).map((item) => item.label);
  const targeted = annotations.map((item) => item.symbol);
  const causativeSymbols = investigation.causativeGenes.map((item) => item.symbol);
  const touchesCausative = targeted.some((symbol) => causativeSymbols.includes(symbol));
  const lossOfFunction = annotations.some((item) => item.kind === 'loss-of-function-hypothesis');

  let category: InterventionOutcomeCategory = 'unknown-outcome';
  if (!annotations.length && !activeEnvironment.length) category = 'insufficient-evidence';
  else if (lossOfFunction && study.geneSymbols.length) category = 'potentially-disruptive';
  else if (!investigation.causativeGenes.length) category = 'insufficient-evidence';
  else if (touchesCausative) category = 'theoretically-plausible-but-unvalidated';
  else if (annotations.length) category = 'unknown-outcome';

  return {
    category,
    functionsPotentiallyAffected: [
      study.proteinContrast.normal,
      ...annotations.map((item) => `${item.symbol}: hypothetical ${item.kind.replaceAll('-', ' ')}`),
    ],
    mechanismsAddressed: touchesCausative
      ? [`A hypothetical change targets ${targeted.filter((symbol) => causativeSymbols.includes(symbol)).join(', ')}, an established causative gene for this condition or its principal subtype.`]
      : ['No established causative mechanism is directly addressed by the current annotations.'],
    mechanismsUnresolved: [
      ...investigation.unresolvedNotes,
      ...investigation.susceptibilityGenes.map((item) => `${item.symbol} remains a ${item.relation.replaceAll('-', ' ')}, not a resolved cause.`),
      'Disease manifestations that depend on environment, immunity or development are not resolved by a gene annotation.',
    ],
    possibleDisruption: lossOfFunction
      ? ['Loss-of-function hypotheses can remove a normal physiological role. Deleting a disease-associated gene is not assumed to eliminate disease.']
      : ['Any change to a gene with a normal role may disrupt that role. This model does not quantify that risk.'],
    unknownInteractions: [
      'Gene-gene and gene-environment interactions are incompletely known.',
      ...activeEnvironment.map((label) => `${label} is recorded as an environmental variable, not as a genetic mutation.`),
    ],
    compensatoryMechanisms: ['Compensatory pathways are acknowledged as possible and are not modelled numerically.'],
    supportingOrContradictingEvidence: [
      study.evidenceNote,
      investigation.causativeGenes.length
        ? 'Established causation is limited to the genes marked as causative for this condition or subtype.'
        : 'No causative gene is established in this catalogue entry, so a gene-directed hypothesis remains unsupported.',
    ],
    outstandingQuestions: study.researchQuestions,
  };
}
