import type { ResearchArea } from '../types/copilot';

const RULES: Array<{ area: ResearchArea; terms: string[] }> = [
  { area: 'cancer-research', terms: ['cancer', 'tumour', 'tumor', 'oncolog', 'metast', 'hela', 'a549', 'carcinoma'] },
  { area: 'polygenic-multifactorial', terms: ['polygenic', 'multifactorial', 'gwas', 'complex trait'] },
  { area: 'inherited-condition', terms: ['inherit', 'mendel', 'autosomal', 'carrier', 'cystic fibrosis', 'sickle'] },
  { area: 'genotype-phenotype', terms: ['genotype', 'phenotype', 'penetrance'] },
  { area: 'gene-expression', terms: ['expression', 'transcription', 'regulat', 'promoter', 'epigen'] },
  { area: 'therapeutic-mechanism', terms: ['therap', 'inhibitor', 'drug', 'payload'] },
  { area: 'pathway-simulation', terms: ['pathway', 'signalling', 'signaling', 'cascade'] },
  { area: 'genome-disease', terms: ['gene', 'variant', 'mutation', 'susceptib', 'clinvar', 'disease'] },
  { area: 'virtual-lab', terms: ['ph', 'temperature', 'oxygen', 'culture', 'viability', 'incubat'] },
];

export function detectResearchArea(objective: string, pathname = ''): ResearchArea {
  const text = `${objective} ${pathname}`.toLowerCase();
  if (pathname.includes('genome')) {
    const genomeHit = RULES.find((rule) =>
      ['genome-disease', 'gene-expression', 'genotype-phenotype', 'inherited-condition', 'polygenic-multifactorial', 'therapeutic-mechanism', 'pathway-simulation'].includes(rule.area)
      && rule.terms.some((term) => text.includes(term)),
    );
    if (genomeHit) return genomeHit.area;
  }
  if (pathname.includes('virtual-lab') || pathname.includes('therapeutic')) {
    if (RULES[0].terms.some((term) => text.includes(term))) return 'cancer-research';
  }
  for (const rule of RULES) {
    if (rule.terms.some((term) => text.includes(term))) return rule.area;
  }
  return 'general';
}
