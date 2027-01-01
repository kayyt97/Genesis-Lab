import { organismIndex } from '../catalogue/index';
import { getCatalogueCase, investigationFor, listCatalogueCases } from '../genomeFoundry/data/diseaseCatalogue';
import { findSeedGene, getReferenceOrganism, listReferenceOrganisms } from '../genomeFoundry/data/library';
import type { HypotheticalChangeKind } from '../genomeFoundry/types';
import type { DiseaseCaseStudy } from '../genomeFoundry/data/humanDiseases';

export const HUMAN_FOUNDRY_ORGANISM_ID = 'GF-HSAP';

export const FOUNDRY_ANNOTATION_KINDS: HypotheticalChangeKind[] = [
  'expression-increase-hypothesis',
  'expression-decrease-hypothesis',
  'loss-of-function-hypothesis',
  'regulatory-uncertainty',
  'restoration-of-function-hypothesis',
  'epigenetic-mechanism-hypothesis',
  'downstream-effect-hypothesis',
];

export const FOUNDRY_ANNOTATION_LABELS: Record<HypotheticalChangeKind, string> = {
  'expression-increase-hypothesis': 'Expression increase hypothesis',
  'expression-decrease-hypothesis': 'Expression decrease hypothesis',
  'loss-of-function-hypothesis': 'Loss of function hypothesis',
  'regulatory-uncertainty': 'Regulatory uncertainty',
  'restoration-of-function-hypothesis': 'Restoration of normal function',
  'epigenetic-mechanism-hypothesis': 'Epigenetic mechanism hypothesis',
  'downstream-effect-hypothesis': 'Downstream effect hypothesis',
};

export function foldCatalogueText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function resolveFoundryOrganismId(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const raw = value.trim();
  if (getReferenceOrganism(raw)) return raw;
  const folded = foldCatalogueText(raw);
  const match = listReferenceOrganisms().find((organism) => {
    const names = [organism.id, organism.commonName, organism.scientificName].map(foldCatalogueText);
    return names.includes(folded);
  });
  return match?.id ?? null;
}

export function resolveVirtualLabOrganismId(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const raw = value.trim();
  if (organismIndex.getById(raw)) return raw;
  const folded = foldCatalogueText(raw);
  const match = organismIndex.getAll().find((entry) => {
    const names = [entry.id, entry.name, entry.scientificName ?? '', ...(entry.aliases ?? [])].map(foldCatalogueText);
    return names.includes(folded);
  });
  return match?.id ?? null;
}

export function matchDiseaseCase(objective: string): DiseaseCaseStudy | null {
  const foldedObjective = foldCatalogueText(objective);
  if (!foldedObjective) return null;
  if (foldedObjective.includes('meniere')) {
    return listCatalogueCases().find((study) => study.id === 'case-meniere') ?? null;
  }
  const cases = listCatalogueCases();
  const scored = cases
    .map((study) => {
      const names = [study.name, ...study.aliases, study.id].map(foldCatalogueText).filter(Boolean);
      const hit = names.find((name) => foldedObjective.includes(name) || name.includes(foldedObjective));
      return hit ? { study, length: hit.length } : null;
    })
    .filter((item): item is { study: DiseaseCaseStudy; length: number } => Boolean(item))
    .sort((a, b) => b.length - a.length);
  return scored[0]?.study ?? null;
}

export function listFoundryGeneSymbols(organismId: string): string[] {
  return getReferenceOrganism(organismId)?.seedGenes.map((gene) => gene.symbol) ?? [];
}

export function searchFoundryGenes(organismId: string, query: string): string[] {
  const symbols = listFoundryGeneSymbols(organismId);
  const folded = foldCatalogueText(query);
  if (!folded) return symbols;
  return symbols.filter((symbol) => foldCatalogueText(symbol).includes(folded));
}

export function isSupportedAnnotationKind(kind: string): kind is HypotheticalChangeKind {
  return FOUNDRY_ANNOTATION_KINDS.includes(kind as HypotheticalChangeKind);
}

export function geneExistsInFoundryCatalogue(organismId: string, symbol: string): boolean {
  const organism = getReferenceOrganism(organismId);
  if (!organism) return false;
  return organism.seedGenes.some((gene) => gene.symbol.toLowerCase() === symbol.trim().toLowerCase());
}

export function buildCatalogueContext(objective: string) {
  const disease = matchDiseaseCase(objective);
  const investigation = disease ? investigationFor(disease) : null;
  const human = getReferenceOrganism(HUMAN_FOUNDRY_ORGANISM_ID);
  const relevantSymbols = [
    ...(disease?.geneSymbols ?? []),
    ...(investigation?.causativeGenes.map((item) => item.symbol) ?? []),
    ...(investigation?.susceptibilityGenes.map((item) => item.symbol) ?? []),
  ];
  const genes = (human?.seedGenes ?? [])
    .filter((gene) => relevantSymbols.some((symbol) => symbol.toUpperCase() === gene.symbol.toUpperCase())
      || foldCatalogueText(objective).includes(foldCatalogueText(gene.symbol)))
    .map((gene) => ({
      symbol: gene.symbol,
      geneId: gene.geneId,
      chromosome: gene.chromosome ?? null,
      description: gene.description ?? null,
    }));

  return {
    referenceGenomes: listReferenceOrganisms().map((organism) => ({
      id: organism.id,
      commonName: organism.commonName,
      scientificName: organism.scientificName,
    })),
    virtualLabOrganismsNote: 'Virtual Lab identifiers use the ORG- prefix and are distinct from Genome Foundry GF- identifiers.',
    relevantGenes: genes,
    matchedDisease: disease
      ? {
          id: disease.id,
          name: disease.name,
          aliases: disease.aliases,
          diseaseClass: disease.diseaseClass,
          geneSymbols: disease.geneSymbols,
          evidenceCategory: disease.evidenceCategory,
          investigation: investigation
            ? {
                causativeGenes: investigation.causativeGenes,
                susceptibilityGenes: investigation.susceptibilityGenes,
                unresolvedNotes: investigation.unresolvedNotes,
              }
            : null,
        }
      : null,
    supportedAnnotationTypes: FOUNDRY_ANNOTATION_KINDS,
    capabilities: {
      virtualLab: 'Numerical educational culture simulations using ORG- catalogue identifiers.',
      genomeFoundry: 'Qualitative hypothetical annotations on immutable reference genomes using GF- identifiers.',
      limitations: [
        'Genome Foundry seed catalogues contain selected reference genes, not every human gene.',
        'A disease without a catalogue gene cannot be made executable by inventing a causal association.',
        'Reference genomes are never rewritten.',
      ],
    },
  };
}

export { getCatalogueCase, findSeedGene, getReferenceOrganism };
