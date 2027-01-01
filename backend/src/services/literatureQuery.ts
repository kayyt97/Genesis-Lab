const STOP_WORDS = new Set([
  'A', 'AN', 'AND', 'ARE', 'AS', 'AT', 'BE', 'BY', 'FOR', 'FROM', 'HOW', 'IN', 'INTO',
  'IS', 'IT', 'OF', 'ON', 'OR', 'THE', 'TO', 'UNDER', 'USING', 'VERSUS', 'VS', 'WITH',
  'DNA', 'RNA', 'PCR', 'JSON', 'API', 'LAB', 'CELL', 'CELLS', 'GENE', 'GENES', 'STUDY',
]);

const DISEASE_TERMS = [
  'cystic fibrosis',
  'sickle cell',
  'huntington',
  'breast cancer',
  'lung cancer',
  'colorectal cancer',
  'asthma',
  'diabetes',
  'alzheimer',
  'parkinson',
  'leukaemia',
  'leukemia',
  'carcinoma',
  'melanoma',
  'tumour',
  'tumor',
  'cancer',
];

export type LiteratureQueryPlan = {
  original: string;
  genes: string[];
  diseases: string[];
  keywords: string[];
  searchTerms: string[];
};

export function extractLiteratureQuery(objective: string): LiteratureQueryPlan {
  const original = objective.trim();
  const lower = original.toLowerCase();
  const genes = [...original.matchAll(/\b[A-Z][A-Z0-9-]{1,9}\b/g)]
    .map((match) => match[0])
    .filter((token) => !STOP_WORDS.has(token) && !/^\d+$/.test(token));
  const diseases = DISEASE_TERMS.filter((term) => lower.includes(term));
  const keywords = original
    .split(/[^A-Za-z0-9-]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 4)
    .filter((token) => !STOP_WORDS.has(token.toUpperCase()))
    .slice(0, 8);

  const searchTerms = [...new Set([...genes, ...diseases, ...keywords])];
  return {
    original,
    genes: [...new Set(genes)],
    diseases,
    keywords,
    searchTerms: searchTerms.length ? searchTerms : [original],
  };
}

export function recordMatchesQuery(
  record: { title?: string; summary?: string; identifier?: string },
  plan: LiteratureQueryPlan,
): boolean {
  const haystack = `${record.title ?? ''} ${record.summary ?? ''} ${record.identifier ?? ''}`.toLowerCase();
  if (!plan.searchTerms.length) return true;
  return plan.searchTerms.some((term) => haystack.includes(term.toLowerCase()));
}
