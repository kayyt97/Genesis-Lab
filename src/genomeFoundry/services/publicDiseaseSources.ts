import type { DataMode } from '../types';
import { readCache, writeCache } from './cacheStore';
import { fetchJson } from './httpClient';

export interface RetrievedSourceRecord {
  database: string;
  title: string;
  identifier: string;
  url: string;
  summary: string;
  retrievedOn: string;
  databaseVersion: string;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function cached<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const hit = readCache<T>(key);
  if (hit) return hit;
  const value = await loader();
  writeCache(key, value);
  return value;
}

export async function retrievePublicDiseaseEvidence(query: string, dataMode: DataMode): Promise<RetrievedSourceRecord[]> {
  const q = query.trim();
  if (!q) return [];
  const retrievedOn = today();
  const records: RetrievedSourceRecord[] = [];

  const add = (record: RetrievedSourceRecord) => records.push(record);

  try {
    const mondo = await cached(`mondo:${q.toLowerCase()}`, () =>
      fetchJson<{ response?: { docs?: Array<{ label?: string; obo_id?: string; description?: string[] }> } }>(
        `https://www.ebi.ac.uk/ols4/api/search?q=${encodeURIComponent(q)}&ontology=mondo&rows=3`,
        undefined,
        0,
      ),
    );
    for (const doc of mondo.response?.docs ?? []) {
      if (!doc.obo_id || !doc.label) continue;
      add({
        database: 'MONDO Disease Ontology',
        title: doc.label,
        identifier: doc.obo_id,
        url: `https://www.ebi.ac.uk/ols4/ontologies/mondo/classes/${encodeURIComponent(`http://purl.obolibrary.org/obo/${doc.obo_id.replace(':', '_')}`)}`,
        summary: doc.description?.[0] ?? 'Ontology label retrieved; no definition text was returned.',
        retrievedOn,
        databaseVersion: 'OLS4 live or cached response',
      });
    }
  } catch {
    add({
      database: 'MONDO Disease Ontology',
      title: 'MONDO lookup unavailable',
      identifier: 'unavailable',
      url: 'https://www.ebi.ac.uk/ols4/ontologies/mondo',
      summary: 'MONDO could not be reached. No ontology match was invented.',
      retrievedOn,
      databaseVersion: 'unavailable',
    });
  }

  try {
    const hpo = await cached(`hpo:${q.toLowerCase()}`, () =>
      fetchJson<{ terms?: Array<{ id?: string; name?: string; definition?: string }> }>(
        `https://ontology.jax.org/api/hp/search?q=${encodeURIComponent(q)}&limit=3`,
        undefined,
        0,
      ),
    );
    for (const term of hpo.terms ?? []) {
      if (!term.id || !term.name) continue;
      add({
        database: 'Human Phenotype Ontology',
        title: term.name,
        identifier: term.id,
        url: `https://hpo.jax.org/browse/term/${term.id}`,
        summary: term.definition ?? 'HPO term retrieved without a definition.',
        retrievedOn,
        databaseVersion: 'JAX HPO API',
      });
    }
  } catch {
    add({
      database: 'Human Phenotype Ontology',
      title: 'HPO lookup unavailable',
      identifier: 'unavailable',
      url: 'https://hpo.jax.org/',
      summary: 'HPO could not be reached. No phenotype term was invented.',
      retrievedOn,
      databaseVersion: 'unavailable',
    });
  }

  try {
    const gwas = await cached(`gwas:${q.toLowerCase()}`, () =>
      fetchJson<{ response?: { docs?: Array<{ mappedTrait?: string; shortForm?: string[]; associationCount?: number; termStudyCount?: number }> } }>(
        `https://www.ebi.ac.uk/gwas/api/search?q=${encodeURIComponent(q)}`,
        undefined,
        0,
      ),
    );
    for (const doc of (gwas.response?.docs ?? []).filter((item) => item.mappedTrait).slice(0, 3)) {
      add({
        database: 'GWAS Catalog',
        title: doc.mappedTrait ?? q,
        identifier: doc.shortForm?.[0] ?? doc.mappedTrait ?? q,
        url: `https://www.ebi.ac.uk/gwas/search?query=${encodeURIComponent(doc.mappedTrait ?? q)}`,
        summary: `Trait record with ${doc.termStudyCount ?? 'unreported'} studies and ${doc.associationCount ?? 'unreported'} associations. Associations are not interpreted as causation.`,
        retrievedOn,
        databaseVersion: 'GWAS Catalog search API',
      });
    }
  } catch {
    add({
      database: 'GWAS Catalog',
      title: 'GWAS lookup unavailable',
      identifier: 'unavailable',
      url: 'https://www.ebi.ac.uk/gwas/',
      summary: 'GWAS Catalog could not be reached. No association was invented.',
      retrievedOn,
      databaseVersion: 'unavailable',
    });
  }

  try {
    const reactome = await cached(`reactome:${q.toLowerCase()}`, () =>
      fetchJson<{ results?: Array<{ entries?: Array<{ stId?: string; name?: string; type?: string }> }> }>(
        `https://reactome.org/ContentService/search/query?query=${encodeURIComponent(q)}&species=Homo%20sapiens&cluster=true`,
        undefined,
        0,
      ),
    );
    const entries = reactome.results?.flatMap((item) => item.entries ?? []).slice(0, 3) ?? [];
    for (const entry of entries) {
      if (!entry.stId) continue;
      add({
        database: 'Reactome',
        title: (entry.name ?? entry.stId).replace(/<[^>]+>/g, ''),
        identifier: entry.stId,
        url: `https://reactome.org/content/detail/${entry.stId}`,
        summary: `${entry.type ?? 'Reactome entity'} retrieved for pathway inspection.`,
        retrievedOn,
        databaseVersion: 'Reactome Content Service',
      });
    }
  } catch {
    add({
      database: 'Reactome',
      title: 'Reactome lookup unavailable',
      identifier: 'unavailable',
      url: 'https://reactome.org/',
      summary: 'Reactome could not be reached. No pathway was invented.',
      retrievedOn,
      databaseVersion: 'unavailable',
    });
  }

  if (dataMode !== 'demonstration') {
    try {
      const pubmed = await cached(`pubmed:${q.toLowerCase()}`, () =>
        fetchJson<{ esearchresult?: { idlist?: string[]; count?: string } }>(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=3&term=${encodeURIComponent(q)}`,
          undefined,
          0,
        ),
      );
      for (const id of pubmed.esearchresult?.idlist ?? []) {
        add({
          database: 'PubMed',
          title: `PubMed record ${id}`,
          identifier: id,
          url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
          summary: 'Literature identifier retrieved by search. The abstract is not treated as a diagnostic conclusion.',
          retrievedOn,
          databaseVersion: 'NCBI E-utilities',
        });
      }
    } catch {
      add({
        database: 'PubMed',
        title: 'PubMed lookup unavailable',
        identifier: 'unavailable',
        url: 'https://pubmed.ncbi.nlm.nih.gov/',
        summary: 'PubMed could not be reached.',
        retrievedOn,
        databaseVersion: 'unavailable',
      });
    }
  }

  try {
    const orphanet = await cached(`orphanet:${q.toLowerCase()}`, () =>
      fetchJson<{ data?: { results?: { Date?: string; 'Preferred term'?: string; ORPHAcode?: number; 'Orphanet URL'?: string } } }>(
        `https://api.orphadata.com/rd-cross-referencing/orphacodes/names/${encodeURIComponent(q)}`,
        undefined,
        0,
      ),
    );
    const result = orphanet.data?.results;
    if (result?.ORPHAcode) {
      add({
        database: 'Orphanet',
        title: result['Preferred term'] ?? q,
        identifier: `ORPHA:${result.ORPHAcode}`,
        url: result['Orphanet URL'] ?? `https://www.orpha.net/en/disease/detail/${result.ORPHAcode}`,
        summary: 'Orphanet nomenclature match. Absence of a match is not evidence that a condition is absent from Orphanet.',
        retrievedOn,
        databaseVersion: result.Date ?? 'Orphadata',
      });
    }
  } catch {
    add({
      database: 'Orphanet',
      title: 'No Orphanet name match retrieved',
      identifier: 'unmatched-or-unavailable',
      url: 'https://www.orpha.net/',
      summary: 'Orphanet lookup did not return a preferred-term match for this query. No ORPHA code was invented.',
      retrievedOn,
      databaseVersion: 'unavailable-or-unmatched',
    });
  }

  return records;
}
