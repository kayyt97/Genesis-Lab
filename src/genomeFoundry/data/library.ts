import snapshot from './ncbiReferenceSnapshot.json';
import type { GeneRecord, LibrarySnapshot, OrganismRecord } from '../types';

const raw = snapshot as unknown as LibrarySnapshot;

function dedupeGenes(genes: GeneRecord[]): GeneRecord[] {
  const seen = new Set<string>();
  const out: GeneRecord[] = [];
  for (const gene of genes) {
    if (seen.has(gene.geneId)) continue;
    seen.add(gene.geneId);
    out.push(gene);
  }
  return out;
}

export const REFERENCE_SNAPSHOT: LibrarySnapshot = {
  ...raw,
  organisms: raw.organisms.map((organism) => ({
    ...organism,
    seedGenes: dedupeGenes(organism.seedGenes),
  })),
};

export const SNAPSHOT_RETRIEVED_ON = REFERENCE_SNAPSHOT.retrievedOn;
export const SNAPSHOT_VERSION = REFERENCE_SNAPSHOT.datasetVersion;

export function listReferenceOrganisms(): OrganismRecord[] {
  return REFERENCE_SNAPSHOT.organisms;
}

export function getReferenceOrganism(id: string): OrganismRecord | undefined {
  return REFERENCE_SNAPSHOT.organisms.find((organism) => organism.id === id);
}

export function findSeedGene(organism: OrganismRecord, symbol: string): GeneRecord | undefined {
  const needle = symbol.toLowerCase();
  return organism.seedGenes.find((gene) => gene.symbol.toLowerCase() === needle)
    ?? organism.seedGenes.find((gene) => gene.symbol.toLowerCase().startsWith(needle));
}

export function searchOrganisms(query: string): OrganismRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return listReferenceOrganisms();
  return listReferenceOrganisms().filter((organism) => {
    const hay = [
      organism.commonName,
      organism.scientificName,
      organism.assembly.assemblyName,
      organism.assembly.accession,
      String(organism.taxonId),
      ...Object.values(organism.classification).map((rank) => rank.name),
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

/** Immutable clone of the reference assembly metadata. Callers must not mutate snapshot objects. */
export function freezeReferenceOrganism(organism: OrganismRecord): OrganismRecord {
  return structuredClone(organism);
}
