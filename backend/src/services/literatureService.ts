import { extractLiteratureQuery, recordMatchesQuery, type LiteratureQueryPlan } from './literatureQuery.js';

export type EvidenceLabel =
  | 'established'
  | 'emerging'
  | 'conflicting'
  | 'hypothetical'
  | 'insufficient';

export type RetrievedEvidenceRecord = {
  source: string;
  title: string;
  identifier: string;
  url: string;
  summary: string;
  retrievedOn: string;
  evidenceLabel: EvidenceLabel;
  relation?: 'causal' | 'association' | 'reference' | 'unknown';
  verificationStatus?: 'retrieved-unverified' | 'verified-supporting' | 'unavailable';
};

export type FetchLike = typeof fetch;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function fetchJson<T>(fetchImpl: FetchLike, url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function addUnavailable(
  records: RetrievedEvidenceRecord[],
  source: string,
  url: string,
): void {
  records.push({
    source,
    title: `${source} lookup unavailable`,
    identifier: 'unavailable',
    url,
    summary: `${source} could not be reached. No record was invented.`,
    retrievedOn: today(),
    evidenceLabel: 'insufficient',
    relation: 'unknown',
    verificationStatus: 'unavailable',
  });
}

function pushRecord(records: RetrievedEvidenceRecord[], record: RetrievedEvidenceRecord, plan: LiteratureQueryPlan): void {
  if (record.identifier !== 'unavailable' && !recordMatchesQuery(record, plan)) return;
  records.push({
    ...record,
    verificationStatus: record.identifier === 'unavailable' ? 'unavailable' : 'retrieved-unverified',
  });
}

export async function retrieveScientificEvidence(
  query: string,
  fetchImpl: FetchLike = fetch,
): Promise<RetrievedEvidenceRecord[]> {
  const q = query.trim();
  if (!q) return [];
  const plan = extractLiteratureQuery(q);
  const search = plan.searchTerms.join(' ');
  const records: RetrievedEvidenceRecord[] = [];
  const retrievedOn = today();

  await Promise.all([
    (async () => {
      try {
        const pubmed = await fetchJson<{ esearchresult?: { idlist?: string[] } }>(
          fetchImpl,
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=4&term=${encodeURIComponent(search)}`,
        );
        const ids = pubmed.esearchresult?.idlist ?? [];
        if (!ids.length) return;
        const summary = await fetchJson<{
          result?: Record<string, { uid?: string; title?: string; source?: string; pubdate?: string; elocationid?: string }>;
        }>(
          fetchImpl,
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(',')}`,
        );
        for (const id of ids) {
          const item = summary.result?.[id];
          if (!item?.title) continue;
          pushRecord(records, {
            source: 'PubMed',
            title: item.title,
            identifier: id,
            url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
            summary: `${item.source ?? 'PubMed'} ${item.pubdate ?? ''} ${item.elocationid ?? ''}`.trim(),
            retrievedOn,
            evidenceLabel: 'emerging',
            relation: 'unknown',
          }, plan);
        }
      } catch {
        addUnavailable(records, 'PubMed', 'https://pubmed.ncbi.nlm.nih.gov/');
      }
    })(),
    (async () => {
      try {
        const europe = await fetchJson<{
          resultList?: { result?: Array<{ id?: string; title?: string; doi?: string; pmid?: string; journalTitle?: string; pubYear?: string }> };
        }>(
          fetchImpl,
          `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(search)}&format=json&pageSize=4`,
        );
        for (const item of europe.resultList?.result ?? []) {
          if (!item.title || !item.id) continue;
          pushRecord(records, {
            source: 'Europe PMC',
            title: item.title,
            identifier: item.pmid ?? item.doi ?? item.id,
            url: item.doi
              ? `https://doi.org/${item.doi}`
              : `https://europepmc.org/article/MED/${item.pmid ?? item.id}`,
            summary: `${item.journalTitle ?? 'Europe PMC'} ${item.pubYear ?? ''}`.trim(),
            retrievedOn,
            evidenceLabel: 'emerging',
            relation: 'unknown',
          }, plan);
        }
      } catch {
        addUnavailable(records, 'Europe PMC', 'https://europepmc.org/');
      }
    })(),
    (async () => {
      try {
        const symbols = plan.genes.length ? plan.genes.slice(0, 3) : [];
        for (const symbol of symbols) {
          const gene = await fetchJson<{
            reports?: Array<{ gene?: { gene_id?: string | number; symbol?: string; description?: string } }>;
          }>(
            fetchImpl,
            `https://api.ncbi.nlm.nih.gov/datasets/v2/gene/symbol/${encodeURIComponent(symbol)}/taxon/9606`,
          );
          for (const report of gene.reports ?? []) {
            const item = report.gene;
            if (!item?.gene_id || !item.symbol) continue;
            pushRecord(records, {
              source: 'NCBI Gene',
              title: `${item.symbol}: ${item.description ?? 'NCBI Gene record'}`,
              identifier: String(item.gene_id),
              url: `https://www.ncbi.nlm.nih.gov/gene/${item.gene_id}`,
              summary: item.description ?? 'NCBI Gene record retrieved.',
              retrievedOn,
              evidenceLabel: 'established',
              relation: 'reference',
            }, plan);
          }
        }
      } catch {
        addUnavailable(records, 'NCBI Gene', 'https://www.ncbi.nlm.nih.gov/gene/');
      }
    })(),
    (async () => {
      try {
        const clinvar = await fetchJson<{ esearchresult?: { idlist?: string[] } }>(
          fetchImpl,
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=clinvar&retmode=json&retmax=3&term=${encodeURIComponent(search)}`,
        );
        const ids = clinvar.esearchresult?.idlist ?? [];
        if (!ids.length) return;
        const summary = await fetchJson<{
          result?: Record<string, { uid?: string; title?: string; accession?: string; germline_classification?: { description?: string } }>;
        }>(
          fetchImpl,
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=clinvar&retmode=json&id=${ids.join(',')}`,
        );
        for (const id of ids) {
          const item = summary.result?.[id];
          if (!item?.title) continue;
          pushRecord(records, {
            source: 'ClinVar',
            title: item.title,
            identifier: item.accession ?? id,
            url: `https://www.ncbi.nlm.nih.gov/clinvar/variation/${id}/`,
            summary: item.germline_classification?.description
              ? `ClinVar classification: ${item.germline_classification.description}. Classification is not itself a clinical diagnosis.`
              : 'ClinVar record retrieved. Variant classifications require source review.',
            retrievedOn,
            evidenceLabel: 'emerging',
            relation: 'unknown',
          }, plan);
        }
      } catch {
        addUnavailable(records, 'ClinVar', 'https://www.ncbi.nlm.nih.gov/clinvar/');
      }
    })(),
    (async () => {
      try {
        const gwas = await fetchJson<{
          response?: { docs?: Array<{ mappedTrait?: string; shortForm?: string[]; associationCount?: number }> };
        }>(
          fetchImpl,
          `https://www.ebi.ac.uk/gwas/api/search?q=${encodeURIComponent(plan.diseases[0] ?? search)}`,
        );
        for (const doc of (gwas.response?.docs ?? []).filter((item) => item.mappedTrait).slice(0, 3)) {
          pushRecord(records, {
            source: 'GWAS Catalog',
            title: doc.mappedTrait ?? q,
            identifier: doc.shortForm?.[0] ?? doc.mappedTrait ?? q,
            url: `https://www.ebi.ac.uk/gwas/search?query=${encodeURIComponent(doc.mappedTrait ?? q)}`,
            summary: `Trait record with ${doc.associationCount ?? 'unreported'} associations. GWAS associations are statistical and are not treated as causal variants.`,
            retrievedOn,
            evidenceLabel: 'emerging',
            relation: 'association',
          }, plan);
        }
      } catch {
        addUnavailable(records, 'GWAS Catalog', 'https://www.ebi.ac.uk/gwas/');
      }
    })(),
    (async () => {
      try {
        const symbol = plan.genes[0];
        if (!symbol) return;
        const ensembl = await fetchJson<{ id?: string; display_name?: string; description?: string }>(
          fetchImpl,
          `https://rest.ensembl.org/lookup/symbol/homo_sapiens/${encodeURIComponent(symbol)}?content-type=application/json`,
        );
        if (!ensembl.id) return;
        pushRecord(records, {
          source: 'Ensembl',
          title: ensembl.display_name ?? symbol,
          identifier: ensembl.id,
          url: `https://www.ensembl.org/Homo_sapiens/Gene/Summary?g=${ensembl.id}`,
          summary: ensembl.description ?? 'Ensembl gene record retrieved.',
          retrievedOn,
          evidenceLabel: 'established',
          relation: 'reference',
        }, plan);
      } catch {
        addUnavailable(records, 'Ensembl', 'https://www.ensembl.org/');
      }
    })(),
    (async () => {
      try {
        const uniprot = await fetchJson<{
          results?: Array<{ primaryAccession?: string; uniProtkbId?: string; proteinDescription?: { recommendedName?: { fullName?: { value?: string } } } }>;
        }>(
          fetchImpl,
          `https://rest.uniprot.org/uniprotkb/search?query=${encodeURIComponent(plan.genes[0] ?? search)}&size=3&fields=accession,id,protein_name`,
        );
        for (const item of uniprot.results ?? []) {
          if (!item.primaryAccession) continue;
          pushRecord(records, {
            source: 'UniProt',
            title: item.proteinDescription?.recommendedName?.fullName?.value ?? item.uniProtkbId ?? item.primaryAccession,
            identifier: item.primaryAccession,
            url: `https://www.uniprot.org/uniprotkb/${item.primaryAccession}`,
            summary: 'UniProt protein record retrieved.',
            retrievedOn,
            evidenceLabel: 'established',
            relation: 'reference',
          }, plan);
        }
      } catch {
        addUnavailable(records, 'UniProt', 'https://www.uniprot.org/');
      }
    })(),
  ]);

  return records;
}

export function verifyCitedReferences(
  cited: Array<{ identifier?: string; url?: string; title?: string; source?: string }>,
  retrieved: RetrievedEvidenceRecord[],
): {
  verified: RetrievedEvidenceRecord[];
  rejected: Array<{ identifier?: string; title?: string; reason: string }>;
} {
  const index = new Map<string, RetrievedEvidenceRecord>();
  for (const record of retrieved) {
    index.set(record.identifier.toLowerCase(), record);
    index.set(record.url.toLowerCase(), record);
    index.set(record.title.toLowerCase(), record);
  }

  const verified: RetrievedEvidenceRecord[] = [];
  const rejected: Array<{ identifier?: string; title?: string; reason: string }> = [];

  for (const citation of cited) {
    const keys = [citation.identifier, citation.url, citation.title]
      .filter((value): value is string => Boolean(value))
      .map((value) => value.toLowerCase());
    const match = keys.map((key) => index.get(key)).find(Boolean);
    if (match && match.identifier !== 'unavailable') {
      if (!verified.some((item) => item.identifier === match.identifier && item.source === match.source)) {
        verified.push({ ...match, verificationStatus: 'verified-supporting' });
      }
    } else {
      rejected.push({
        identifier: citation.identifier,
        title: citation.title,
        reason: 'Citation was not found in retrieved source records and was not accepted.',
      });
    }
  }

  return { verified, rejected };
}
