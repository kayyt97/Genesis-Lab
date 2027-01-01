import { getTrait } from '../data/traits';
import type {
  AnalysisBundle,
  ComparativeFinding,
  OrganismRecord,
  PlausibilityAssessment,
  PlausibilityCategory,
  SelectedTrait,
} from '../types';

const CONFLICT_PAIRS: Array<[string, string, string]> = [
  ['trait-reduced-melanin', 'trait-increased-melanin', 'Reduced and increased melanin cannot both be maximised as a single consistent pigment state.'],
  ['trait-horizontal-stripes', 'trait-uniform', 'Horizontal stripes and a uniform unpatterned appearance are conflicting pattern requests.'],
  ['trait-feathers', 'trait-fur', 'Feathers and fur are different integument programmes.'],
  ['trait-feathers', 'trait-mucosal-skin', 'Feathers and amphibian mucosal skin are different integument programmes.'],
  ['trait-fur', 'trait-scales', 'Fur and scales are different integument programmes.'],
  ['trait-paired-fins', 'trait-tetrapod-limbs', 'Paired fins and tetrapod limbs are alternative adult appendage architectures.'],
  ['trait-dark-eye', 'trait-red-eye', 'Dark ocular pigment and red/pink eye appearance from pigment loss are conflicting requests.'],
  ['trait-elongated-body', 'trait-compact-body', 'Elongated and compact body proportions cannot both be the primary body plan.'],
];

function categoryRank(category: PlausibilityCategory): number {
  switch (category) {
    case 'conflicting-evidence':
      return 5;
    case 'insufficient-evidence':
      return 4;
    case 'highly-speculative':
      return 3;
    case 'plausible-but-unvalidated':
      return 2;
    default:
      return 1;
  }
}

function worst(categories: PlausibilityCategory[]): PlausibilityCategory {
  return categories.reduce((current, next) => (categoryRank(next) > categoryRank(current) ? next : current), 'supported-by-existing-evidence');
}

export function assessPlausibility(options: {
  base: OrganismRecord;
  comparison: OrganismRecord | null;
  traits: SelectedTrait[];
  findings: ComparativeFinding[];
}): PlausibilityAssessment[] {
  const selectedIds = new Set(options.traits.map((trait) => trait.traitId));
  return options.traits.map((selected) => {
    const trait = getTrait(selected.traitId);
    if (!trait) {
      return {
        traitId: selected.traitId,
        traitLabel: selected.traitId,
        category: 'insufficient-evidence',
        evidenceStrength: 'The selected identifier is not in the trait catalogue.',
        functionalSimilarities: [],
        potentialConflicts: [],
        developmentalDependencies: [],
        polygenicComplexity: 'Unknown',
        unknownInteractions: ['Trait definition missing'],
        phenotypicUncertainty: 'No assessment is possible.',
        theoreticalFeasibility: 'Insufficient evidence',
        rationale: ['Unknown trait identifier.'],
      };
    }

    const related = options.findings.filter((finding) => finding.traitId === trait.id);
    const conflicts = CONFLICT_PAIRS.filter(([a, b]) => selectedIds.has(a) && selectedIds.has(b) && (trait.id === a || trait.id === b)).map((pair) => pair[2]);
    const native = trait.nativeOrganismIds.includes(options.base.id);
    const comparisonHas = options.comparison ? trait.nativeOrganismIds.includes(options.comparison.id) : false;
    const categories: PlausibilityCategory[] = related.map((finding) => finding.category);

    if (conflicts.length) categories.push('conflicting-evidence');
    if (!native && trait.complexity === 'developmentally-complex') categories.push('highly-speculative');
    if (!native && !trait.mechanismIds.length) categories.push('insufficient-evidence');
    if (!native && comparisonHas && trait.mechanismIds.length) categories.push('plausible-but-unvalidated');
    if (!native && !comparisonHas && trait.mechanismIds.length) categories.push('highly-speculative');
    if (native) categories.push('supported-by-existing-evidence');

    const category = worst(categories.length ? categories : ['insufficient-evidence']);
    const genes = related.flatMap((finding) => finding.orthology).filter((item) => item.baseGene);

    return {
      traitId: trait.id,
      traitLabel: trait.label,
      category,
      evidenceStrength: native
        ? `Documented as a species-level characteristic of ${options.base.scientificName}.`
        : comparisonHas
          ? `Documented in the comparison organism ${options.comparison?.scientificName}, not established as transferable to ${options.base.scientificName}.`
          : 'No species-level observation in this library places the trait on the base organism.',
      functionalSimilarities: genes.map((item) => item.interpretation),
      potentialConflicts: [...conflicts, ...trait.constraints.filter((item) => item.toLowerCase().includes('not'))],
      developmentalDependencies: trait.constraints,
      polygenicComplexity: trait.complexity,
      unknownInteractions: [
        'Epistasis, regulatory context and tissue-specific expression are not fully modelled.',
        'Environmental modulation is recorded qualitatively only.',
      ],
      phenotypicUncertainty: `Visual expression ${selected.expression.toFixed(2)} changes the speculative preview only. It is not a predicted phenotypic probability.`,
      theoreticalFeasibility:
        category === 'supported-by-existing-evidence'
          ? 'The trait is already observed in the base organism. That does not authorise a modification experiment.'
          : 'Theoretical feasibility remains unvalidated. No numerical compatibility score is reported.',
      rationale: [
        `Complexity class: ${trait.complexity}.`,
        native ? 'Base organism already exhibits this characteristic.' : 'Base organism is not listed as natively showing this characteristic.',
        related.length ? `${related.length} comparative finding(s) were attached.` : 'No comparative finding was attached.',
        'Qualitative categories are used because calibrated probabilities are not available.',
      ],
    };
  });
}

export function buildLimitations(base: OrganismRecord, comparison: OrganismRecord | null): string[] {
  const items = [
    'The reference genome remains unchanged. Hypothetical modifications are simulation annotations only.',
    'Visual previews are speculative illustrations, not DNA-derived phenotype predictions.',
    'Absence of a retrieved gene record is treated as missing data, not as biological absence.',
    `NCBI snapshot retrieval date for bundled records: ${base.retrievedOn}. Assembly: ${base.assembly.assemblyName} (${base.assembly.accession}).`,
  ];
  if (base.ensemblAssembly?.assemblyName && base.ensemblAssembly.assemblyName !== base.assembly.assemblyName) {
    items.push(`Ensembl assembly ${base.ensemblAssembly.assemblyName} differs from the NCBI reference and is labelled separately.`);
  }
  if (!base.ensemblSpecies) {
    items.push('Ensembl REST did not provide a species key for this organism at snapshot time; orthology lookups that require Ensembl may be unavailable.');
  }
  if (comparison) {
    items.push(`Comparison organism ${comparison.scientificName} is used for evidence lookup only. Trait transfer is not assumed.`);
  }
  return items;
}

export function finaliseAnalysis(bundle: Omit<AnalysisBundle, 'limitations'> & { limitations?: string[] }, base: OrganismRecord, comparison: OrganismRecord | null): AnalysisBundle {
  return {
    ...bundle,
    limitations: bundle.limitations ?? buildLimitations(base, comparison),
  };
}
