import type { DiseaseClass, PlausibilityCategory, SourceReference } from '../types';
import clinGenSnapshot from './clinGenSnapshot.json';
import clinvarSnapshot from './clinvarSnapshot.json';

export interface DiseaseCaseStudy {
  id: string;
  name: string;
  aliases: string[];
  diseaseClass: DiseaseClass;
  geneSymbols: string[];
  geneIds: string[];
  chromosomes: string[];
  inheritance: string;
  mechanism: string;
  pathway: string;
  organs: string[];
  proteinContrast: { normal: string; disrupted: string };
  evidenceCategory: PlausibilityCategory;
  evidenceNote: string;
  limitations: string[];
  researchQuestions: string[];
  references: SourceReference[];
}

export interface ClinGenGeneSnapshot {
  symbol: string;
  hgncId: string;
  name: string;
  location: string;
  grch38: string;
  hasValidity: boolean;
  hasDosage: boolean;
  hasActionability: boolean;
  hasVariant: boolean;
  url: string;
}

export interface ClinVarSnapshotRecord {
  uid: string;
  accession: string;
  title: string;
  geneSymbols: string[];
  classification: string;
  reviewStatus: string;
  lastEvaluated: string;
  traits: string[];
  url: string;
}

export const CLINICAL_DISCLAIMER =
  'Educational computational genetics only. This workstation does not diagnose disease, recommend treatment, or provide gene-editing instructions.';

export const DISEASE_CLASS_LABELS: Record<DiseaseClass, string> = {
  'single-gene': 'Single-gene disorder',
  monogenic: 'Monogenic disorder',
  polygenic: 'Polygenic condition',
  multifactorial: 'Multifactorial condition',
  epigenetic: 'Epigenetic disorder',
  chromosomal: 'Chromosomal abnormality',
  imprinting: 'Imprinting or epigenetic disorder',
  acquired: 'Acquired condition',
  unresolved: 'Currently unresolved origin',
};

export const HUMAN_DISEASE_CASES: DiseaseCaseStudy[] = [
  {
    id: 'case-cf',
    name: 'Cystic fibrosis',
    aliases: ['CF', 'mucoviscidosis'],
    diseaseClass: 'single-gene',
    geneSymbols: ['CFTR'],
    geneIds: ['1080'],
    chromosomes: ['7'],
    inheritance: 'Autosomal recessive. Disease usually requires biallelic CFTR disruption; carrier status is not the same as clinical cystic fibrosis.',
    mechanism:
      'CFTR encodes a chloride and bicarbonate channel. Documented pathogenic variation, including the common Phe508del allele, can reduce channel function and alter epithelial salt and water transport.',
    pathway: 'Epithelial ion transport and mucus hydration in airway, pancreatic and other CFTR-expressing epithelia.',
    organs: ['Lung and airway epithelium', 'Pancreas', 'Intestine', 'Sweat gland'],
    proteinContrast: {
      normal: 'CFTR functions as an epithelial anion channel supporting hydration of epithelial surfaces.',
      disrupted: 'Reduced or absent CFTR channel function is associated with thickened secretions and progressive organ involvement. Severity varies with allele combination and other factors.',
    },
    evidenceCategory: 'supported-by-existing-evidence',
    evidenceNote: 'Gene identity, chromosome location and disease association are established. Individual variant classification must be read from ClinVar or an equivalent curated source, not inferred from the gene name alone.',
    limitations: [
      'Allelic heterogeneity is large; one CFTR variant does not describe every genotype.',
      'Modifier genes and environment influence clinical course.',
      'A hypothetical restoration annotation is not evidence that protein function has been restored in a person.',
    ],
    researchQuestions: [
      'Which CFTR alleles are present, and what ClinVar review status supports each classification?',
      'Which epithelial tissues are relevant to the selected research question?',
    ],
    references: [
      { label: 'Riordan JR et al. Identification of the cystic fibrosis gene. Science. 1989.', url: 'https://pubmed.ncbi.nlm.nih.gov/2475911/', pmid: '2475911' },
      { label: 'NCBI Gene CFTR', url: 'https://www.ncbi.nlm.nih.gov/gene/1080' },
      { label: 'ClinVar CFTR', url: 'https://www.ncbi.nlm.nih.gov/clinvar/?term=CFTR%5Bgene%5D' },
      { label: 'ClinGen CFTR', url: 'https://search.clinicalgenome.org/kb/genes/HGNC:1884' },
    ],
  },
  {
    id: 'case-scd',
    name: 'Sickle cell disease',
    aliases: ['sickle cell anaemia', 'sickle cell anemia', 'HbS'],
    diseaseClass: 'single-gene',
    geneSymbols: ['HBB'],
    geneIds: ['3043'],
    chromosomes: ['11'],
    inheritance: 'Autosomal recessive haemoglobinopathy. Heterozygous sickle trait is biologically distinct from sickle cell disease.',
    mechanism:
      'HBB encodes beta-globin. The sickle mutation changes a surface residue of haemoglobin, promoting polymerisation of deoxygenated HbS and red-cell deformation. Numbering is reported as Glu6Val or Glu7Val depending on whether the initiator methionine is counted.',
    pathway: 'Haemoglobin oxygen transport and red-cell rheology; downstream effects can include vaso-occlusion and haemolysis.',
    organs: ['Blood and bone marrow', 'Spleen', 'Vasculature', 'Multiple organs affected by vaso-occlusion'],
    proteinContrast: {
      normal: 'Adult haemoglobin A contains two alpha and two beta chains and remains soluble when deoxygenated under physiological conditions.',
      disrupted: 'HbS can polymerise when deoxygenated, distorting erythrocytes. Clinical severity is variable and not determined by the HBB locus alone.',
    },
    evidenceCategory: 'supported-by-existing-evidence',
    evidenceNote: 'The molecular basis of sickle haemoglobin is established. Other HBB variants cause different haemoglobinopathies and must not be treated as equivalent.',
    limitations: [
      'Foetal haemoglobin, co-inherited thalassaemia alleles and environment modify phenotype.',
      'A ClinVar search for HBB returns many variants that are not the sickle allele.',
    ],
    researchQuestions: [
      'Is the queried variant the sickle allele or another HBB change?',
      'Which co-inherited globin genotypes are relevant to the research question?',
    ],
    references: [
      { label: 'Pauling L et al. Sickle cell anemia as a molecular disease. Science. 1949. Discussed in later reviews.', url: 'https://pubmed.ncbi.nlm.nih.gov/15166132/', pmid: '15166132' },
      { label: 'NCBI Gene HBB', url: 'https://www.ncbi.nlm.nih.gov/gene/3043' },
      { label: 'ClinVar HBB', url: 'https://www.ncbi.nlm.nih.gov/clinvar/?term=HBB%5Bgene%5D' },
    ],
  },
  {
    id: 'case-pku',
    name: 'Phenylketonuria',
    aliases: ['PKU', 'phenylalanine hydroxylase deficiency'],
    diseaseClass: 'single-gene',
    geneSymbols: ['PAH'],
    geneIds: ['5053'],
    chromosomes: ['12'],
    inheritance: 'Autosomal recessive disorder of phenylalanine metabolism.',
    mechanism:
      'PAH encodes phenylalanine hydroxylase, which converts phenylalanine to tyrosine using tetrahydrobiopterin. Pathogenic PAH variation can reduce enzyme activity and elevate phenylalanine.',
    pathway: 'Hepatic phenylalanine hydroxylation and amino-acid metabolism.',
    organs: ['Liver', 'Central nervous system, secondarily affected by disordered phenylalanine metabolism'],
    proteinContrast: {
      normal: 'Phenylalanine hydroxylase supports conversion of phenylalanine to tyrosine.',
      disrupted: 'Reduced PAH activity can cause phenylalanine accumulation. Biochemical severity depends on residual enzyme activity and cofactor availability.',
    },
    evidenceCategory: 'supported-by-existing-evidence',
    evidenceNote: 'PAH-phenylketonuria association is established. Some hyperphenylalaninaemia is caused by cofactor disorders rather than PAH itself.',
    limitations: [
      'PAH genotype-phenotype correlation is incomplete.',
      'Tetrahydrobiopterin pathway genes are outside this initial case and can produce overlapping metabolic findings.',
    ],
    researchQuestions: [
      'Is the research question limited to PAH, or does it include cofactor metabolism?',
      'What residual-activity evidence exists for the queried allele?',
    ],
    references: [
      { label: 'Molecular correlations in phenylketonuria. Pediatr Res. 1999.', url: 'https://pubmed.ncbi.nlm.nih.gov/10541324/', pmid: '10541324' },
      { label: 'NCBI Gene PAH', url: 'https://www.ncbi.nlm.nih.gov/gene/5053' },
      { label: 'ClinVar PAH', url: 'https://www.ncbi.nlm.nih.gov/clinvar/?term=PAH%5Bgene%5D' },
    ],
  },
  {
    id: 'case-hd',
    name: "Huntington's disease",
    aliases: ['Huntington disease', 'HD'],
    diseaseClass: 'single-gene',
    geneSymbols: ['HTT'],
    geneIds: ['3064'],
    chromosomes: ['4'],
    inheritance: 'Autosomal dominant. A CAG repeat expansion in HTT is the established molecular cause.',
    mechanism:
      'HTT encodes huntingtin. Expanded CAG repeats in exon 1 produce a polyglutamine tract. Repeat length is associated with penetrance and age of onset, but onset is not predicted here as a clinical forecast.',
    pathway: 'Neuronal proteostasis and corticostriatal circuitry; the normal functions of huntingtin remain incompletely resolved.',
    organs: ['Brain, particularly striatum and cortex'],
    proteinContrast: {
      normal: 'Huntingtin is a large protein with multiple interaction partners and roles in neuronal function.',
      disrupted: 'Expanded polyglutamine huntingtin is associated with a toxic gain-of-function contribution. Loss of normal huntingtin function may also contribute; the relative weights remain research questions.',
    },
    evidenceCategory: 'supported-by-existing-evidence',
    evidenceNote: 'The HTT repeat expansion association is established. NCBI symbol search for HTT can also return SLC6A4 because HTT is a historical synonym of that gene; this workstation resolves HTT to Gene ID 3064.',
    limitations: [
      'Repeat-length categories used in clinical genetics are not applied here as diagnostic calls.',
      'A frameshift or benign ClinVar record in HTT is not equivalent to a pathogenic repeat expansion.',
    ],
    researchQuestions: [
      'Does the queried variant represent a CAG expansion or a different HTT change?',
      'Which downstream neuronal pathways are relevant to the stated research objective?',
    ],
    references: [
      { label: 'Snell RG et al. Relationship between trinucleotide repeat expansion and phenotypic variation in Huntington disease. 1993.', url: 'https://pubmed.ncbi.nlm.nih.gov/8268907/', pmid: '8268907' },
      { label: 'NCBI Gene HTT', url: 'https://www.ncbi.nlm.nih.gov/gene/3064' },
      { label: 'ClinVar HTT', url: 'https://www.ncbi.nlm.nih.gov/clinvar/?term=HTT%5Bgene%5D' },
    ],
  },
  {
    id: 'case-dmd',
    name: 'Duchenne muscular dystrophy',
    aliases: ['DMD', 'Duchenne'],
    diseaseClass: 'single-gene',
    geneSymbols: ['DMD'],
    geneIds: ['1756'],
    chromosomes: ['X'],
    inheritance: 'X-linked. Pathogenic DMD variants commonly cause Duchenne muscular dystrophy in males; heterozygous females can be asymptomatic or affected.',
    mechanism:
      'DMD encodes dystrophin, which links the cytoskeleton to the extracellular matrix in muscle. Out-of-frame disruptions are classically associated with Duchenne muscular dystrophy, whereas some in-frame deletions are associated with the milder Becker phenotype. That reading-frame rule has exceptions.',
    pathway: 'Dystrophin-associated glycoprotein complex and muscle membrane stability.',
    organs: ['Skeletal muscle', 'Heart', 'Respiratory muscle in later disease'],
    proteinContrast: {
      normal: 'Dystrophin stabilises the muscle fibre membrane during contraction.',
      disrupted: 'Severe dystrophin deficiency is associated with progressive muscle degeneration. Residual dystrophin and modifier factors affect phenotype.',
    },
    evidenceCategory: 'supported-by-existing-evidence',
    evidenceNote: 'DMD gene-disease association is established. Not every DMD variant is pathogenic; ClinVar classification and review status must be inspected.',
    limitations: [
      'The reading-frame rule is a documented tendency, not a complete clinical classifier.',
      'Cardiac involvement and female manifestations vary.',
    ],
    researchQuestions: [
      'Is the queried change a deletion, nonsense, splice or other class of DMD variant?',
      'Which muscle tissues are in scope for the research question?',
    ],
    references: [
      { label: 'Koenig M et al. Complete cloning of the Duchenne muscular dystrophy cDNA. Cell. 1987.', url: 'https://pubmed.ncbi.nlm.nih.gov/3607877/', pmid: '3607877' },
      { label: 'Monaco AP et al. Duchenne versus Becker reading-frame correlation. Am J Hum Genet. 1989.', url: 'https://pubmed.ncbi.nlm.nih.gov/2491009/', pmid: '2491009' },
      { label: 'NCBI Gene DMD', url: 'https://www.ncbi.nlm.nih.gov/gene/1756' },
    ],
  },
  {
    id: 'case-cancer-susceptibility',
    name: 'Hereditary cancer susceptibility',
    aliases: ['hereditary breast and ovarian cancer', 'Lynch syndrome', 'cancer predisposition'],
    diseaseClass: 'single-gene',
    geneSymbols: ['BRCA1', 'BRCA2', 'MLH1'],
    geneIds: ['672', '675', '4292'],
    chromosomes: ['17', '13', '3'],
    inheritance:
      'High-penetrance susceptibility is often autosomal dominant with incomplete penetrance. Most cancers are not explained by a single inherited gene; this case distinguishes Mendelian susceptibility from polygenic risk.',
    mechanism:
      'BRCA1 and BRCA2 participate in DNA repair, including homologous recombination. MLH1 participates in DNA mismatch repair and is one Lynch-syndrome gene. Pathogenic germline variants can increase cancer risk; they do not mean that cancer is present.',
    pathway: 'DNA damage response, homologous recombination and mismatch repair.',
    organs: ['Tissues at increased risk depend on the gene and syndrome', 'Breast and ovary for BRCA1/BRCA2', 'Colon and other Lynch-associated tissues for mismatch-repair genes'],
    proteinContrast: {
      normal: 'DNA repair proteins help maintain genome integrity after damage or replication errors.',
      disrupted: 'Loss of a high-penetrance repair gene can increase lifetime cancer susceptibility. Risk is probabilistic and incomplete, not a prediction that disease will occur.',
    },
    evidenceCategory: 'supported-by-existing-evidence',
    evidenceNote: 'BRCA1, BRCA2 and MLH1 are established susceptibility genes. Polygenic cancer risk is a separate evidence class and is not reduced to these three genes.',
    limitations: [
      'Penetrance is incomplete and age-dependent.',
      'Variants of uncertain significance are not treated as pathogenic.',
      'This workstation does not estimate personal cancer risk.',
    ],
    researchQuestions: [
      'Is the question about a high-penetrance gene or about polygenic risk?',
      'What is the ClinVar classification and review status of the queried variant?',
    ],
    references: [
      { label: 'Wooster R et al. Identification of the breast cancer susceptibility gene BRCA2. Nature. 1995.', url: 'https://pubmed.ncbi.nlm.nih.gov/8524414/', pmid: '8524414' },
      { label: 'NCBI Gene BRCA1', url: 'https://www.ncbi.nlm.nih.gov/gene/672' },
      { label: 'NCBI Gene BRCA2', url: 'https://www.ncbi.nlm.nih.gov/gene/675' },
      { label: 'NCBI Gene MLH1', url: 'https://www.ncbi.nlm.nih.gov/gene/4292' },
    ],
  },
  {
    id: 'case-rss',
    name: 'Russell-Silver syndrome',
    aliases: ['Silver-Russell syndrome', 'RSS', 'SRS'],
    diseaseClass: 'imprinting',
    geneSymbols: ['H19', 'IGF2', 'CDKN1C', 'KCNQ1OT1', 'MEST', 'GRB10'],
    geneIds: ['283120', '3481', '1028', '10984', '4232', '2887'],
    chromosomes: ['11', '7'],
    inheritance:
      'Usually not a simple Mendelian single-gene disorder. Common mechanisms include loss of methylation at 11p15 imprinting centre 1 and maternal uniparental disomy of chromosome 7. Sequence variants are less often the primary finding.',
    mechanism:
      'Russell-Silver syndrome is an imprinting and growth disorder. On chromosome 11p15, paternal IGF2 expression and maternal H19/CDKN1C regulation are relevant. Hypomethylation of the H19/IGF2 imprinting centre can reduce IGF2 expression. Maternal uniparental disomy 7 can alter imprinted genes on chromosome 7, including MEST. These mechanisms are epigenetic and genomic, not a single coding-sequence change.',
    pathway: 'Genomic imprinting, IGF2 growth signalling and chromosome 7 imprinted gene dosage.',
    organs: ['Prenatal and postnatal growth', 'Craniofacial development', 'Body asymmetry in some individuals'],
    proteinContrast: {
      normal: 'Parent-of-origin expression at 11p15 and chromosome 7 contributes to growth regulation.',
      disrupted: 'Loss of normal imprinting can alter growth-related gene dosage. The same clinical label can arise from different molecular mechanisms.',
    },
    evidenceCategory: 'supported-by-existing-evidence',
    evidenceNote: 'Imprinting mechanisms in Russell-Silver syndrome are documented, but molecular cause is not identified in every affected person. Absence of a coding variant is not evidence against the diagnosis in a clinical setting; this workstation does not diagnose.',
    limitations: [
      'Clinical heterogeneity is substantial.',
      'Methylation, uniparental disomy and copy-number changes are different mechanisms.',
      'A hypothetical epigenetic annotation does not model methylation state from sequence.',
    ],
    researchQuestions: [
      'Is the research question about 11p15 methylation, chromosome 7 uniparental disomy, or another mechanism?',
      'Which imprinted genes are in scope, and what evidence supports their parent-of-origin regulation?',
    ],
    references: [
      { label: 'Eggermann T. Genetic and epigenetic findings in Silver-Russell syndrome. Pediatr Endocrinol Rev. 2010.', url: 'https://pubmed.ncbi.nlm.nih.gov/21150838/', pmid: '21150838' },
      { label: '11p15 ICR1 loss of methylation in Russell-Silver syndrome. J Clin Endocrinol Metab. 2007.', url: 'https://pubmed.ncbi.nlm.nih.gov/17504900/', pmid: '17504900' },
      { label: 'NCBI Gene H19', url: 'https://www.ncbi.nlm.nih.gov/gene/283120' },
      { label: 'NCBI Gene IGF2', url: 'https://www.ncbi.nlm.nih.gov/gene/3481' },
    ],
  },
  {
    id: 'case-polygenic-context',
    name: 'Polygenic disease context',
    aliases: ['polygenic risk', 'multifactorial disease'],
    diseaseClass: 'polygenic',
    geneSymbols: [],
    geneIds: [],
    chromosomes: [],
    inheritance: 'Many common disorders reflect many loci of small effect together with environment. They are not interchangeable with the single-gene cases above.',
    mechanism:
      'This library entry exists so that a polygenic condition is not forced into a single-gene template. No gene list is asserted as sufficient to explain a common complex disease.',
    pathway: 'Not reduced to one pathway in this educational library.',
    organs: ['Depends on the condition under study'],
    proteinContrast: {
      normal: 'No single protein is treated as the cause of a polygenic condition.',
      disrupted: 'A hypothetical change in one gene is not evidence that a polygenic condition has been altered.',
    },
    evidenceCategory: 'insufficient-evidence',
    evidenceNote: 'The library does not currently contain a calibrated polygenic model. The correct result is insufficient evidence rather than a fabricated gene list.',
    limitations: [
      'No polygenic score is calculated.',
      'Environmental contributions are not modelled.',
    ],
    researchQuestions: [
      'Which condition is under study, and is a single-gene model appropriate?',
    ],
    references: [
      { label: 'NCBI Gene', url: 'https://www.ncbi.nlm.nih.gov/gene/' },
    ],
  },
  {
    id: 'case-chromosomal-context',
    name: 'Chromosomal abnormality context',
    aliases: ['aneuploidy', 'copy number', 'chromosomal disorder'],
    diseaseClass: 'chromosomal',
    geneSymbols: [],
    geneIds: [],
    chromosomes: ['13', '18', '21', 'X'],
    inheritance: 'Chromosomal disorders involve gain, loss or rearrangement of chromosome material rather than a single nucleotide change.',
    mechanism:
      'Examples include whole-chromosome aneuploidy and clinically relevant copy-number variants. A gene-level annotation cannot represent a chromosomal dosage change.',
    pathway: 'Dosage-sensitive developmental pathways depend on the chromosome region involved.',
    organs: ['Developmental effects depend on the chromosomal change'],
    proteinContrast: {
      normal: 'Typical chromosome dosage supports ordinary gene dosage across many loci.',
      disrupted: 'Altered chromosome dosage can change the copy number of many genes at once. Single-gene restoration hypotheses do not model that situation.',
    },
    evidenceCategory: 'supported-by-existing-evidence',
    evidenceNote: 'The existence of chromosomal disorders is established. This initial library does not catalogue every syndrome.',
    limitations: [
      'No karyotype or microarray result is interpreted here.',
      'Breakpoint coordinates are not inferred.',
    ],
    researchQuestions: [
      'Is the research question about a chromosome-scale change rather than a single gene?',
    ],
    references: [
      { label: 'NCBI Genome Data Viewer GRCh38', url: 'https://www.ncbi.nlm.nih.gov/genome/gdv/browser/genome/?id=GCF_000001405.40' },
    ],
  },
];

export const CLINGEN_SNAPSHOT = clinGenSnapshot as {
  retrievedOn: string;
  source: string;
  genes: ClinGenGeneSnapshot[];
};

export const CLINVAR_SNAPSHOT = clinvarSnapshot as {
  retrievedOn: string;
  source: string;
  records: ClinVarSnapshotRecord[];
};

export function getDiseaseCase(id: string): DiseaseCaseStudy | undefined {
  return HUMAN_DISEASE_CASES.find((item) => item.id === id);
}

export function getClinGenGene(symbol: string): ClinGenGeneSnapshot | undefined {
  return CLINGEN_SNAPSHOT.genes.find((gene) => gene.symbol.toLowerCase() === symbol.toLowerCase());
}
