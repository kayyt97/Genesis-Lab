import { getMechanism } from '../data/mechanisms';
import { getSpeciesObservation, sharedTaxonomicRanks } from '../data/speciesNotes';
import { getTrait } from '../data/traits';
import type {
  ComparativeFinding,
  DataMode,
  GeneRecord,
  OrganismRecord,
  OrthologyFinding,
  SelectedTrait,
  SourceReference,
} from '../types';
import { resolveGene } from './libraryService';
import { fetchEnsemblOrthology } from './remoteApis';

function uniqueRefs(refs: SourceReference[]): SourceReference[] {
  const seen = new Set<string>();
  return refs.filter((ref) => {
    const key = `${ref.label}|${ref.url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function orthologyForSymbol(
  symbol: string,
  base: OrganismRecord,
  comparison: OrganismRecord | null,
  live: boolean,
): Promise<OrthologyFinding> {
  const baseGene = await resolveGene(base, symbol);
  const comparisonGene = comparison ? await resolveGene(comparison, symbol) : null;
  let ensemblHomologyType: string | undefined;
  let percentIdentity: number | undefined;
  let taxonomyLevel: string | undefined;
  let source = 'NCBI gene-symbol records from the reference snapshot or live Gene lookup';

  if (
    live &&
    comparison &&
    base.ensemblSpecies &&
    comparison.ensemblSpecies &&
    baseGene
  ) {
    const homology = await fetchEnsemblOrthology(base.ensemblSpecies, baseGene.symbol, comparison.ensemblSpecies);
    if (homology) {
      ensemblHomologyType = homology.type;
      percentIdentity = homology.percId;
      taxonomyLevel = homology.taxonomyLevel;
      source = 'Ensembl REST homology plus NCBI gene records';
    }
  }

  let interpretation: string;
  if (!baseGene) {
    interpretation = `No gene record for ${symbol} was retrieved for ${base.scientificName}. Orthology cannot be asserted.`;
  } else if (!comparison) {
    interpretation = `${baseGene.symbol} is annotated in ${base.scientificName} (${baseGene.geneId}). No comparison organism was selected, so cross-species compatibility is not evaluated.`;
  } else if (!comparisonGene) {
    interpretation = `${baseGene.symbol} is annotated in ${base.scientificName}, but a corresponding record for ${symbol} was not retrieved for ${comparison.scientificName}. This is an incomplete comparison, not evidence of absence.`;
  } else if (ensemblHomologyType) {
    interpretation = `Ensembl reports ${ensemblHomologyType} between ${base.scientificName} ${baseGene.symbol} and ${comparison.scientificName} ${comparisonGene.symbol}. Percent identity, when present, measures sequence similarity only.`;
  } else {
    interpretation = `Both species have retrieved gene records (${baseGene.symbol} / ${comparisonGene.symbol}). A shared symbol or similar annotation is not proof of orthology or functional compatibility.`;
  }

  return {
    querySymbol: symbol,
    baseGene,
    comparisonGene,
    ensemblHomologyType,
    percentIdentity,
    taxonomyLevel,
    source,
    interpretation,
    sequenceSimilarityIsNotFunctionalCompatibility: true,
  };
}

export async function runComparativeAnalysis(options: {
  base: OrganismRecord;
  comparison: OrganismRecord | null;
  traits: SelectedTrait[];
  dataMode: DataMode;
}): Promise<{ findings: ComparativeFinding[]; references: SourceReference[]; limitations: string[] }> {
  const findings: ComparativeFinding[] = [];
  const references: SourceReference[] = [...options.base.references];
  const limitations = [
    'Comparative findings use retrieved gene records, curated literature associations and optional live orthology lookups.',
    'Sequence similarity is reported separately from functional compatibility and from any claim about organism viability.',
    'Genome Foundry does not produce gene-editing instructions, synthesis-ready sequences or wet-lab recommendations.',
  ];
  const live = options.dataMode === 'live';

  if (options.comparison) {
    references.push(...options.comparison.references);
    const shared = sharedTaxonomicRanks(options.base.classification, options.comparison.classification);
    findings.push({
      id: 'evo-ranks',
      traitId: 'evolutionary-context',
      title: 'Evolutionary relationship from NCBI classification',
      detail: shared.length
        ? `${options.base.scientificName} and ${options.comparison.scientificName} share ${shared.join('; ')}.`
        : 'Shared NCBI ranks could not be determined from the retrieved classification.',
      layer: 'established-genomic-information',
      category: shared.length ? 'supported-by-existing-evidence' : 'insufficient-evidence',
      references: [
        { label: `NCBI Taxonomy ${options.base.taxonId}`, url: `https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=${options.base.taxonId}` },
        { label: `NCBI Taxonomy ${options.comparison.taxonId}`, url: `https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=${options.comparison.taxonId}` },
      ],
      orthology: [],
    });
  }

  if (options.base.ensemblAssembly?.assemblyName && options.base.ensemblAssembly.assemblyName !== options.base.assembly.assemblyName) {
    findings.push({
      id: 'assembly-mismatch',
      traitId: 'assembly-context',
      title: 'NCBI and Ensembl assemblies differ',
      detail: `The NCBI reference assembly is ${options.base.assembly.assemblyName} (${options.base.assembly.accession}). Ensembl currently reports ${options.base.ensemblAssembly.assemblyName}. Coordinates and orthology from the two sources must not be mixed without noting the assembly difference.`,
      layer: 'established-genomic-information',
      category: 'supported-by-existing-evidence',
      references: options.base.references,
      orthology: [],
    });
  }

  for (const selected of options.traits) {
    const trait = getTrait(selected.traitId);
    if (!trait) continue;
    const native = trait.nativeOrganismIds.includes(options.base.id);
    const observation = getSpeciesObservation(options.base.id);
    if (native) {
      findings.push({
        id: `${trait.id}-native`,
        traitId: trait.id,
        title: `${trait.label} is documented in the base organism`,
        detail: `${trait.label} is recorded as a species-level characteristic of ${options.base.scientificName}. This is an organism observation, not a prediction that the trait can be moved into another species.`,
        layer: 'documented-biological-mechanism',
        category: 'supported-by-existing-evidence',
        references: observation?.references ?? options.base.references,
        orthology: [],
      });
    }

    if (!trait.mechanismIds.length) {
      findings.push({
        id: `${trait.id}-no-mech`,
        traitId: trait.id,
        title: `${trait.label}: no curated single-mechanism model`,
        detail: `This library does not contain a documented gene-level mechanism sufficient to explain ${trait.label} as a transferable unit. The result is inconclusive.`,
        layer: 'scientifically-informed-hypothesis',
        category: 'insufficient-evidence',
        references: observation?.references ?? [],
        orthology: [],
      });
      continue;
    }

    for (const mechanismId of trait.mechanismIds) {
      const mechanism = getMechanism(mechanismId);
      if (!mechanism) continue;
      references.push(...mechanism.references);
      const symbols = [...new Set(mechanism.geneSymbols.map((symbol) => symbol.toLowerCase()))];
      const orthology: OrthologyFinding[] = [];
      for (const symbol of symbols.slice(0, 4)) {
        orthology.push(await orthologyForSymbol(symbol, options.base, options.comparison, live));
      }
      const anyBase = orthology.some((item) => item.baseGene);
      const missingComparison = Boolean(options.comparison) && orthology.every((item) => !item.comparisonGene);
      findings.push({
        id: `${trait.id}-${mechanism.id}`,
        traitId: trait.id,
        title: mechanism.name,
        detail: [
          mechanism.summary,
          mechanism.conservationNotes,
          mechanism.developmentalNotes,
          `Selected visual expression ${selected.expression.toFixed(2)} is a display parameter, not a measured biological effect.`,
        ].join(' '),
        layer: 'documented-biological-mechanism',
        category: !anyBase
          ? 'insufficient-evidence'
          : missingComparison
            ? 'insufficient-evidence'
            : native
              ? 'supported-by-existing-evidence'
              : 'plausible-but-unvalidated',
        references: mechanism.references,
        orthology,
      });
    }
  }

  if (!options.traits.length) {
    findings.push({
      id: 'no-traits',
      traitId: 'none',
      title: 'No phenotype characteristics selected',
      detail: 'Select one or more characteristics to request comparative analysis. No trait inference is generated without a query.',
      layer: 'computational-modelling',
      category: 'insufficient-evidence',
      references: [],
      orthology: [],
    });
  }

  return { findings, references: uniqueRefs(references), limitations };
}

export function summariseGene(gene: GeneRecord | null | undefined): string {
  if (!gene) return 'No gene record retrieved';
  const loc = gene.chromosome ? `chr ${gene.chromosome}` : 'chromosome unplaced or unreported';
  const span = gene.start && gene.end ? `${gene.start}–${gene.end}` : 'coordinates not retrieved';
  return `${gene.symbol} (${gene.geneId}) · ${loc} · ${span} · ${gene.source}`;
}
