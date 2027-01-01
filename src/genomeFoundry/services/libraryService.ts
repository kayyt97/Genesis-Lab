import { freezeReferenceOrganism, getReferenceOrganism, listReferenceOrganisms, searchOrganisms } from '../data/library';
import { getSpeciesObservation, sharedTaxonomicRanks } from '../data/speciesNotes';
import type { DataMode, GeneRecord, OrganismRecord, RemoteStatus } from '../types';
import { fetchChromosomeGeneWindow, lookupNcbiGene, probeRemoteAvailability, searchNcbiAnnotation } from './remoteApis';

let remoteStatus: RemoteStatus = {
  mode: 'demonstration',
  ncbiAvailable: false,
  ensemblAvailable: false,
  uniprotAvailable: false,
  goAvailable: false,
  message: 'Remote databases have not been checked yet. Demonstration snapshots are available.',
  lastCheckedAt: null,
};

export function getRemoteStatus(): RemoteStatus {
  return remoteStatus;
}

export async function refreshRemoteStatus(forceDemo = false): Promise<RemoteStatus> {
  if (forceDemo) {
    remoteStatus = {
      mode: 'demonstration',
      ncbiAvailable: false,
      ensemblAvailable: false,
      uniprotAvailable: false,
      goAvailable: false,
      message:
        'Demonstration mode is active. Displayed assembly, chromosome and seed-gene records come from the NCBI snapshot retrieved on 2027-01-01. Live lookups are paused.',
      lastCheckedAt: new Date().toISOString(),
    };
    return remoteStatus;
  }
  try {
    const probe = await probeRemoteAvailability();
    const any = probe.ncbiAvailable || probe.ensemblAvailable || probe.uniprotAvailable || probe.goAvailable;
    const mode: DataMode = probe.ncbiAvailable ? 'live' : any ? 'cached' : 'demonstration';
    remoteStatus = {
      mode,
      ...probe,
      message: probe.ncbiAvailable
        ? 'Live NCBI Datasets access is available. Chromosome maps use the cached NCBI snapshot; gene, orthology and protein lookups may use live public APIs with local caching.'
        : any
          ? 'NCBI Datasets is unavailable. Genome Foundry is using cached or demonstration records and any remaining public APIs that responded.'
          : 'Remote genomic databases are unavailable. Demonstration mode is using the NCBI snapshot retrieved on 2027-01-01. No records have been invented to fill gaps.',
      lastCheckedAt: new Date().toISOString(),
    };
  } catch {
    remoteStatus = {
      mode: 'demonstration',
      ncbiAvailable: false,
      ensemblAvailable: false,
      uniprotAvailable: false,
      goAvailable: false,
      message:
        'Remote genomic databases could not be reached. Demonstration mode is using the NCBI snapshot retrieved on 2027-01-01.',
      lastCheckedAt: new Date().toISOString(),
    };
  }
  return remoteStatus;
}

export function getLibraryOrganisms(query = ''): OrganismRecord[] {
  return searchOrganisms(query).map(freezeReferenceOrganism);
}

export function getLibraryOrganism(id: string): OrganismRecord | undefined {
  const organism = getReferenceOrganism(id);
  return organism ? freezeReferenceOrganism(organism) : undefined;
}

export function getOrganismDossier(id: string) {
  const organism = getLibraryOrganism(id);
  if (!organism) return null;
  return {
    organism,
    observation: getSpeciesObservation(id) ?? null,
    related: listReferenceOrganisms()
      .filter((other) => other.id !== id)
      .map((other) => ({
        id: other.id,
        scientificName: other.scientificName,
        sharedRanks: sharedTaxonomicRanks(organism.classification, other.classification),
      })),
  };
}

export async function resolveGene(organism: OrganismRecord, symbol: string): Promise<GeneRecord | null> {
  const seed = organism.seedGenes.find((gene) => gene.symbol.toLowerCase() === symbol.toLowerCase())
    ?? organism.seedGenes.find((gene) => gene.symbol.toLowerCase().startsWith(symbol.toLowerCase()));
  if (remoteStatus.mode === 'demonstration' || !remoteStatus.ncbiAvailable) {
    return seed ?? null;
  }
  try {
    const live = await lookupNcbiGene(organism.taxonId, symbol);
    return live ?? seed ?? null;
  } catch {
    return seed ?? null;
  }
}

export async function searchGenes(organism: OrganismRecord, query: string, chromosome?: string): Promise<GeneRecord[]> {
  const q = query.trim().toLowerCase();
  const local = organism.seedGenes.filter((gene) => {
    const matchesQuery = !q || gene.symbol.toLowerCase().includes(q) || (gene.description ?? '').toLowerCase().includes(q) || gene.geneId.includes(q);
    const matchesChr = !chromosome || gene.chromosome === chromosome;
    return matchesQuery && matchesChr;
  });
  if (!q || remoteStatus.mode === 'demonstration' || !remoteStatus.ncbiAvailable) return rankGeneSearch(local, q);
  try {
    const live = await searchNcbiAnnotation(organism.assembly.accession, query, chromosome);
    const merged = [...live];
    for (const gene of local) {
      if (!merged.some((item) => item.geneId === gene.geneId)) merged.push(gene);
    }
    return rankGeneSearch(merged, q);
  } catch {
    return rankGeneSearch(local, q);
  }
}

function rankGeneSearch(genes: GeneRecord[], query: string): GeneRecord[] {
  const q = query.trim().toLowerCase();
  return [...genes].sort((a, b) => {
    const score = (gene: GeneRecord) => {
      const symbol = gene.symbol.toLowerCase();
      if (symbol === q) return 0;
      if (symbol.startsWith(q)) return 1;
      if (symbol.includes(q)) return 2;
      return 3;
    };
    return score(a) - score(b) || a.symbol.localeCompare(b.symbol);
  });
}

export async function loadChromosomeGenes(organism: OrganismRecord, chromosome: string, start: number, end: number) {
  if (remoteStatus.mode === 'demonstration') {
    return {
      genes: organism.seedGenes.filter((gene) => gene.chromosome === chromosome),
      source: 'Demonstration snapshot seed genes',
      assemblyNote: 'Demonstration mode lists only snapshot seed genes for this chromosome, not the complete annotation.',
    };
  }
  try {
    return await fetchChromosomeGeneWindow(organism, chromosome, start, end);
  } catch {
    return {
      genes: organism.seedGenes.filter((gene) => gene.chromosome === chromosome),
      source: 'Snapshot fallback after live retrieval failure',
      assemblyNote: 'Live chromosome annotation could not be retrieved. Only snapshot seed genes are shown.',
    };
  }
}
