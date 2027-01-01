import type { GeneFunctionAnnotation, GeneRecord, OrganismRecord } from '../types';
import { readCache, writeCache } from './cacheStore';
import { fetchJson } from './httpClient';

const NCBI = 'https://api.ncbi.nlm.nih.gov/datasets/v2';
const ENSEMBL = 'https://rest.ensembl.org';
const UNIPROT = 'https://rest.uniprot.org';
const QUICKGO = 'https://www.ebi.ac.uk/QuickGO/services';

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

interface NcbiGeneResponse {
  reports?: Array<{ gene?: NcbiGene } & NcbiGene>;
}

interface NcbiGene {
  gene_id?: string | number;
  symbol?: string;
  description?: string;
  type?: string;
  chromosomes?: string[];
  ensembl_gene_ids?: string[];
  swiss_prot_accessions?: string[];
  annotations?: Array<{
    assembly_accession?: string;
    assembly_name?: string;
    genomic_locations?: Array<{
      genomic_accession_version?: string;
      genomic_range?: { begin?: string; end?: string; orientation?: string };
    }>;
  }>;
}

interface AnnotationReportResponse {
  reports?: Array<{
    annotation?: {
      gene_id?: string;
      symbol?: string;
      name?: string;
      gene_type?: string;
      chromosomes?: string[];
      genomic_regions?: Array<{
        gene_range?: {
          accession_version?: string;
          range?: Array<{ begin?: string; end?: string; orientation?: string }>;
        };
      }>;
    };
  }>;
  next_page_token?: string;
  total_count?: number;
}

function compactNcbiGene(gene: NcbiGene, source: string): GeneRecord | null {
  if (!gene.gene_id || !gene.symbol) return null;
  const annotation = gene.annotations?.[0];
  const location = annotation?.genomic_locations?.[0];
  const range = location?.genomic_range;
  return {
    geneId: String(gene.gene_id),
    symbol: gene.symbol,
    description: gene.description,
    geneType: gene.type,
    chromosome: gene.chromosomes?.[0] ?? null,
    ensemblGeneIds: gene.ensembl_gene_ids ?? [],
    swissProtAccessions: gene.swiss_prot_accessions ?? [],
    assemblyAccession: annotation?.assembly_accession ?? annotation?.assembly_name ?? null,
    sequenceAccession: location?.genomic_accession_version ?? null,
    start: range?.begin ? Number(range.begin) : null,
    end: range?.end ? Number(range.end) : null,
    orientation: range?.orientation ?? null,
    source,
    retrievedOn: today(),
    liveLookup: true,
  };
}

export async function probeRemoteAvailability(): Promise<{
  ncbiAvailable: boolean;
  ensemblAvailable: boolean;
  uniprotAvailable: boolean;
  goAvailable: boolean;
}> {
  const checks = await Promise.allSettled([
    fetchJson(`${NCBI}/taxonomy/taxon/7955`, undefined, 0),
    fetchJson(`${ENSEMBL}/info/ping?content-type=application/json`, undefined, 0),
    fetchJson(`${UNIPROT}/uniprotkb/P11344.json`, undefined, 0),
    fetchJson(`${QUICKGO}/ontology/go/terms/GO:0006582`, undefined, 0),
  ]);
  return {
    ncbiAvailable: checks[0].status === 'fulfilled',
    ensemblAvailable: checks[1].status === 'fulfilled',
    uniprotAvailable: checks[2].status === 'fulfilled',
    goAvailable: checks[3].status === 'fulfilled',
  };
}

export async function lookupNcbiGene(taxonId: number, symbol: string): Promise<GeneRecord | null> {
  const cacheKey = `ncbi-gene:${taxonId}:${symbol.toLowerCase()}`;
  const cached = readCache<GeneRecord | null>(cacheKey);
  if (cached !== null) return cached;
  const data = await fetchJson<NcbiGeneResponse>(
    `${NCBI}/gene/symbol/${encodeURIComponent(symbol)}/taxon/${taxonId}`,
  );
  const reports = data.reports ?? [];
  const exact = reports.find((item) => {
    const gene = item.gene ?? item;
    return (gene.symbol ?? '').toLowerCase() === symbol.toLowerCase();
  });
  const report = exact ?? reports[0];
  const gene = report?.gene ?? report;
  const compact = gene ? compactNcbiGene(gene, 'NCBI Datasets Gene API (live)') : null;
  writeCache(cacheKey, compact);
  return compact;
}

export async function searchNcbiAnnotation(
  assemblyAccession: string,
  query: string,
  chromosome?: string,
): Promise<GeneRecord[]> {
  const cacheKey = `ncbi-annot:${assemblyAccession}:${chromosome ?? 'all'}:${query.toLowerCase()}`;
  const cached = readCache<GeneRecord[]>(cacheKey);
  if (cached) return cached;
  const params = new URLSearchParams({ page_size: '25' });
  if (query.trim()) params.set('search_text', query.trim());
  const data = await fetchJson<AnnotationReportResponse>(
    `${NCBI}/genome/accession/${encodeURIComponent(assemblyAccession)}/annotation_report?${params.toString()}`,
  );
  const genes: GeneRecord[] = [];
  for (const report of data.reports ?? []) {
    const annotation = report.annotation;
    if (!annotation?.gene_id || !annotation.symbol) continue;
    const chr = annotation.chromosomes?.[0] ?? null;
    if (chromosome && chr && chr !== chromosome) continue;
    const range = annotation.genomic_regions?.[0]?.gene_range?.range?.[0];
    genes.push({
      geneId: String(annotation.gene_id),
      symbol: annotation.symbol,
      description: annotation.name,
      geneType: annotation.gene_type,
      chromosome: chr,
      ensemblGeneIds: [],
      swissProtAccessions: [],
      assemblyAccession,
      sequenceAccession: annotation.genomic_regions?.[0]?.gene_range?.accession_version ?? null,
      start: range?.begin ? Number(range.begin) : null,
      end: range?.end ? Number(range.end) : null,
      orientation: range?.orientation ?? null,
      source: 'NCBI Datasets annotation report (live)',
      retrievedOn: today(),
      liveLookup: true,
    });
  }
  writeCache(cacheKey, genes);
  return genes;
}

export async function fetchChromosomeGeneWindow(
  organism: OrganismRecord,
  chromosome: string,
  windowStart: number,
  windowEnd: number,
): Promise<{ genes: GeneRecord[]; source: string; assemblyNote?: string }> {
  const cacheKey = `chr-genes:${organism.id}:${chromosome}:${windowStart}:${windowEnd}`;
  const cached = readCache<{ genes: GeneRecord[]; source: string; assemblyNote?: string }>(cacheKey);
  if (cached) return cached;

  if (organism.ensemblSpecies && organism.ensemblAssembly?.assemblyName) {
    try {
      const region = `${chromosome}:${Math.max(1, windowStart)}-${Math.max(windowStart + 1, windowEnd)}`;
      const rows = await fetchJson<Array<{
        id?: string;
        external_name?: string;
        description?: string;
        biotype?: string;
        seq_region_name?: string;
        start?: number;
        end?: number;
        strand?: number;
        assembly_name?: string;
      }>>(
        `${ENSEMBL}/overlap/region/${organism.ensemblSpecies}/${encodeURIComponent(region)}?feature=gene;content-type=application/json`,
      );
      const genes = rows
        .filter((row) => row.id && (row.external_name || row.id))
        .slice(0, 80)
        .map((row) => ({
          geneId: row.id as string,
          symbol: row.external_name ?? (row.id as string),
          description: row.description,
          geneType: row.biotype,
          chromosome: row.seq_region_name ?? chromosome,
          ensemblGeneIds: row.id ? [row.id] : [],
          swissProtAccessions: [],
          assemblyAccession: organism.ensemblAssembly?.assemblyAccession ?? null,
          sequenceAccession: null,
          start: row.start ?? null,
          end: row.end ?? null,
          orientation: row.strand === -1 ? 'minus' : 'plus',
          source: `Ensembl REST overlap (${organism.ensemblAssembly?.assemblyName})`,
          retrievedOn: today(),
          liveLookup: true,
        }));
      const payload = {
        genes,
        source: 'Ensembl',
        assemblyNote:
          organism.ensemblAssembly?.assemblyName !== organism.assembly.assemblyName
            ? `Ensembl coordinates are on ${organism.ensemblAssembly?.assemblyName}, which differs from NCBI reference ${organism.assembly.assemblyName}.`
            : undefined,
      };
      writeCache(cacheKey, payload);
      return payload;
    } catch {
      // Fall through to NCBI annotation search.
    }
  }

  const genes = await searchNcbiAnnotation(organism.assembly.accession, '', chromosome);
  const payload = {
    genes: genes.filter((gene) => !chromosome || gene.chromosome === chromosome),
    source: 'NCBI Datasets annotation report',
    assemblyNote:
      'NCBI annotation pages are not chromosome-filtered by the public endpoint; results were filtered locally after retrieval and may be incomplete until a gene search is used.',
  };
  writeCache(cacheKey, payload);
  return payload;
}

export async function fetchEnsemblOrthology(
  species: string,
  symbol: string,
  targetSpecies: string,
): Promise<{ type?: string; percId?: number; taxonomyLevel?: string; targetId?: string } | null> {
  const cacheKey = `ensembl-hom:${species}:${symbol}:${targetSpecies}`;
  const cached = readCache<{ type?: string; percId?: number; taxonomyLevel?: string; targetId?: string } | null>(cacheKey);
  if (cached !== null) return cached;
  try {
    const data = await fetchJson<{
      data?: Array<{
        homologies?: Array<{
          type?: string;
          taxonomy_level?: string;
          target?: { perc_id?: number; id?: string };
        }>;
      }>;
    }>(
      `${ENSEMBL}/homology/symbol/${species}/${encodeURIComponent(symbol)}?content-type=application/json;type=orthologues;target_species=${targetSpecies}`,
    );
    const homology = data.data?.[0]?.homologies?.[0];
    const result = homology
      ? {
          type: homology.type,
          percId: homology.target?.perc_id,
          taxonomyLevel: homology.taxonomy_level,
          targetId: homology.target?.id,
        }
      : null;
    writeCache(cacheKey, result);
    return result;
  } catch {
    writeCache(cacheKey, null, 1000 * 60 * 10);
    return null;
  }
}

export async function fetchProteinAndGo(taxonId: number, symbol: string): Promise<GeneFunctionAnnotation | null> {
  const cacheKey = `func:${taxonId}:${symbol.toLowerCase()}`;
  const cached = readCache<GeneFunctionAnnotation | null>(cacheKey);
  if (cached !== null) return cached;
  try {
    const query = `gene_exact:${symbol} AND organism_id:${taxonId}`;
    const search = await fetchJson<{
      results?: Array<{
        primaryAccession?: string;
        proteinDescription?: { recommendedName?: { fullName?: { value?: string } } };
        comments?: Array<{ commentType?: string; texts?: Array<{ value?: string }> }>;
        uniProtKBCrossReferences?: Array<{ database?: string; id?: string; properties?: Array<{ key?: string; value?: string }> }>;
      }>;
    }>(
      `${UNIPROT}/uniprotkb/search?query=${encodeURIComponent(query)}&fields=accession,protein_name,cc_function,go&format=json&size=1`,
    );
    const hit = search.results?.[0];
    if (!hit?.primaryAccession) {
      writeCache(cacheKey, null);
      return null;
    }
    const functionText = hit.comments?.find((comment) => comment.commentType === 'FUNCTION')?.texts?.[0]?.value;
    const goIds = (hit.uniProtKBCrossReferences ?? [])
      .filter((xref) => xref.database === 'GO' && xref.id)
      .map((xref) => xref.id as string)
      .slice(0, 8);
    const goTerms: { id: string; name: string }[] = [];
    if (goIds.length) {
      try {
        const go = await fetchJson<{ results?: Array<{ id?: string; name?: string }> }>(
          `${QUICKGO}/ontology/go/terms/${goIds.join(',')}`,
        );
        for (const term of go.results ?? []) {
          if (term.id && term.name) goTerms.push({ id: term.id, name: term.name });
        }
      } catch {
        for (const id of goIds) goTerms.push({ id, name: 'GO term name unavailable' });
      }
    }
    const annotation: GeneFunctionAnnotation = {
      symbol,
      uniprotAccession: hit.primaryAccession,
      proteinName: hit.proteinDescription?.recommendedName?.fullName?.value,
      functionText,
      goTerms,
      source: 'UniProtKB and QuickGO (live)',
      retrievedOn: today(),
    };
    writeCache(cacheKey, annotation);
    return annotation;
  } catch {
    return null;
  }
}
