import {
  CLINICAL_DISCLAIMER,
  CLINVAR_SNAPSHOT,
  getClinGenGene,
  type ClinVarSnapshotRecord,
  type DiseaseCaseStudy,
} from '../data/humanDiseases';
import { listCatalogueCases } from '../data/diseaseCatalogue';
import type { DataMode, DiseaseSearchField, GeneRecord, OrganismRecord, PlausibilityCategory } from '../types';
import { readCache, writeCache } from './cacheStore';
import { fetchJson } from './httpClient';
import { resolveGene } from './libraryService';

export interface DiseaseSearchHit {
  caseStudy: DiseaseCaseStudy | null;
  genes: GeneRecord[];
  clinGen: ReturnType<typeof getClinGenGene>[];
  clinVar: ClinVarSnapshotRecord[];
  evidenceCategory: PlausibilityCategory;
  notes: string[];
}

function matchesCase(study: DiseaseCaseStudy, field: DiseaseSearchField, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (field === 'condition') {
    return study.name.toLowerCase().includes(q) || study.aliases.some((alias) => alias.toLowerCase().includes(q));
  }
  if (field === 'gene') return study.geneSymbols.some((symbol) => symbol.toLowerCase().includes(q));
  if (field === 'chromosome') return study.chromosomes.some((chr) => chr.toLowerCase() === q.replace(/^chr/, ''));
  if (field === 'gene-id') return study.geneIds.includes(query.trim());
  if (field === 'variant') {
    return study.geneSymbols.some((symbol) => q.includes(symbol.toLowerCase())) || study.name.toLowerCase().includes(q) || study.aliases.some((alias) => q.includes(alias.toLowerCase()));
  }
  return false;
}

function snapshotClinVar(query: string): ClinVarSnapshotRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return CLINVAR_SNAPSHOT.records;
  return CLINVAR_SNAPSHOT.records.filter((record) =>
    [record.title, record.accession, record.classification, ...record.geneSymbols, ...record.traits].join(' ').toLowerCase().includes(q),
  );
}

async function searchClinVarLive(query: string): Promise<ClinVarSnapshotRecord[]> {
  const cacheKey = `clinvar:${query.toLowerCase()}`;
  const cached = readCache<ClinVarSnapshotRecord[]>(cacheKey);
  if (cached) return cached;
  const search = await fetchJson<{ esearchresult?: { idlist?: string[] } }>(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=clinvar&retmode=json&retmax=8&term=${encodeURIComponent(query)}`,
  );
  const ids = search.esearchresult?.idlist ?? [];
  if (!ids.length) {
    writeCache(cacheKey, []);
    return [];
  }
  const summary = await fetchJson<{ result?: Record<string, {
    accession?: string;
    title?: string;
    genes?: Array<{ symbol?: string }>;
    germline_classification?: {
      description?: string;
      review_status?: string;
      last_evaluated?: string;
      trait_set?: Array<{ trait_name?: string }>;
    };
  }> }>(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=clinvar&retmode=json&id=${ids.join(',')}`);
  const records: ClinVarSnapshotRecord[] = [];
  for (const id of ids) {
    const rec = summary.result?.[id];
    if (!rec?.title) continue;
    const germline = rec.germline_classification;
    records.push({
      uid: id,
      accession: rec.accession ?? id,
      title: rec.title,
      geneSymbols: [...new Set((rec.genes ?? []).map((gene) => gene.symbol).filter((symbol): symbol is string => Boolean(symbol)))],
      classification: germline?.description ?? 'Classification not reported',
      reviewStatus: germline?.review_status ?? 'Review status not reported',
      lastEvaluated: germline?.last_evaluated ?? 'not reported',
      traits: (germline?.trait_set ?? []).map((trait) => trait.trait_name).filter((name): name is string => Boolean(name)),
      url: `https://www.ncbi.nlm.nih.gov/clinvar/variation/${id}/`,
    });
  }
  writeCache(cacheKey, records);
  return records;
}

async function fetchClinGenLive(symbol: string) {
  const cacheKey = `clingen:${symbol.toLowerCase()}`;
  const cached = readCache<ReturnType<typeof getClinGenGene> | null>(cacheKey);
  if (cached !== null) return cached;
  try {
    const data = await fetchJson<{ rows?: Array<{
      symbol?: string;
      hgnc_id?: string;
      name?: string;
      location?: string;
      grch38?: string;
      has_validity?: boolean;
      has_dosage?: boolean;
      has_actionability?: boolean;
      has_variant?: boolean;
    }> }>(`https://search.clinicalgenome.org/api/genes?search=${encodeURIComponent(symbol)}`, undefined, 0);
    const row = (data.rows ?? []).find((item) => item.symbol?.toLowerCase() === symbol.toLowerCase());
    const mapped = row?.symbol && row.hgnc_id
      ? {
          symbol: row.symbol,
          hgncId: row.hgnc_id,
          name: row.name ?? row.symbol,
          location: row.location ?? 'not reported',
          grch38: row.grch38 ?? 'not reported',
          hasValidity: Boolean(row.has_validity),
          hasDosage: Boolean(row.has_dosage),
          hasActionability: Boolean(row.has_actionability),
          hasVariant: Boolean(row.has_variant),
          url: `https://search.clinicalgenome.org/kb/genes/${row.hgnc_id}`,
        }
      : null;
    writeCache(cacheKey, mapped);
    return mapped;
  } catch {
    return getClinGenGene(symbol) ?? null;
  }
}

export async function searchHumanDisease(options: {
  organism: OrganismRecord;
  field: DiseaseSearchField;
  query: string;
  dataMode: DataMode;
}): Promise<DiseaseSearchHit> {
  const query = options.query.trim();
  const cases = listCatalogueCases().filter((study) => matchesCase(study, options.field, query));
  const notes = [CLINICAL_DISCLAIMER];
  const genes: GeneRecord[] = [];
  const symbols = new Set<string>();

  if (options.field === 'gene' && query) symbols.add(query.toUpperCase());
  if (options.field === 'gene-id' && query) {
    const seed = options.organism.seedGenes.find((gene) => gene.geneId === query);
    if (seed) {
      genes.push(seed);
      symbols.add(seed.symbol);
    } else {
      notes.push(`No snapshot gene record was found for NCBI Gene ID ${query}. A missing snapshot record is not evidence that the gene does not exist.`);
    }
  }
  for (const study of cases) study.geneSymbols.forEach((symbol) => symbols.add(symbol));

  if (options.field === 'chromosome' && query) {
    for (const gene of options.organism.seedGenes.filter((item) => item.chromosome === query.replace(/^chr/i, ''))) {
      genes.push(gene);
    }
  }

  for (const symbol of symbols) {
    const gene = await resolveGene(options.organism, symbol);
    if (gene && !genes.some((item) => item.geneId === gene.geneId)) genes.push(gene);
    if (!gene) notes.push(`No gene record was retrieved for ${symbol}.`);
  }

  const clinGen = [];
  for (const symbol of symbols) {
    const live = options.dataMode === 'live' ? await fetchClinGenLive(symbol) : getClinGenGene(symbol);
    if (live) clinGen.push(live);
  }
  if (symbols.size && !clinGen.length) {
    notes.push('ClinGen gene curation was not retrieved. The absence of a ClinGen row is not interpreted as a validity conclusion.');
  }

  let clinVar: ClinVarSnapshotRecord[] = [];
  if (options.field === 'variant' && query) {
    if (options.dataMode === 'live') {
      try {
        clinVar = await searchClinVarLive(query);
        notes.push('ClinVar records are shown with the classification and review status returned by NCBI. Search ranking is not itself a pathogenicity call.');
      } catch {
        clinVar = snapshotClinVar(query);
        notes.push('Live ClinVar search failed. Only the labelled demonstration snapshot is shown.');
      }
    } else {
      clinVar = snapshotClinVar(query);
      notes.push('Demonstration mode shows only ClinVar records retrieved into the snapshot. Other variants are not invented.');
    }
    if (!clinVar.length) notes.push('No ClinVar record matched this query in the available source. The result is inconclusive.');
  } else if (query && options.field !== 'variant') {
    clinVar = snapshotClinVar(query);
  }

  if (query.toUpperCase() === 'HTT' || cases.some((study) => study.geneIds.includes('3064'))) {
    notes.push('HTT is also a historical synonym of SLC6A4. Human huntingtin is resolved as NCBI Gene ID 3064 on chromosome 4.');
  }

  const evidenceCategory: PlausibilityCategory = cases.length
    ? cases.every((study) => study.evidenceCategory === 'insufficient-evidence')
      ? 'insufficient-evidence'
      : 'supported-by-existing-evidence'
    : genes.length || clinVar.length
      ? 'plausible-but-unvalidated'
      : 'insufficient-evidence';

  if (!cases.length && !genes.length && !clinVar.length) {
    notes.push('No educational case, gene record or ClinVar snapshot matched this query.');
  }

  return {
    caseStudy: cases[0] ?? null,
    genes,
    clinGen,
    clinVar,
    evidenceCategory,
    notes,
  };
}

export function listDiseaseCases(): DiseaseCaseStudy[] {
  return listCatalogueCases();
}
