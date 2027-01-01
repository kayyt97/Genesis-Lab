import type { MechanismRecord } from '../types';

export const MECHANISMS: MechanismRecord[] = [
  {
    id: 'mech-tyr-melanin',
    name: 'Tyrosinase-dependent melanin synthesis',
    summary:
      'Tyrosinase catalyses early steps of melanin synthesis. Documented loss-of-function alleles reduce melanin and can produce oculocutaneous albinism in several vertebrates, including mouse and zebrafish.',
    geneSymbols: ['tyr', 'Tyr', 'TYR'],
    goTerms: ['GO:0006582', 'GO:0042438'],
    proteinNotes: 'Tyrosinase is a copper-dependent oxidase. UniProt classifies reviewed vertebrate tyrosinases as melanin-biosynthetic enzymes.',
    regulatoryNotes: 'TYR expression is downstream of melanocyte differentiation programmes, including MITF-family transcription factors.',
    interactionNotes: 'Melanin synthesis also depends on melanosomal transporters and enzymes such as OCA2, TYRP1 and DCT.',
    developmentalNotes: 'Pigment outcome depends on whether pigment cells are specified, migrate and differentiate, not only on TYR catalytic activity.',
    conservationNotes: 'Tyrosinase genes are widely conserved among vertebrates; sequence similarity does not by itself establish identical regulation or organism-level phenotype.',
    references: [
      { label: 'Oetting WS, King RA. Molecular basis of albinism. Hum Mutat. 1999.', url: 'https://pubmed.ncbi.nlm.nih.gov/10094567/', pmid: '10094567' },
      { label: 'Beermann F et al. Rescue of the albino phenotype by a functional tyrosinase gene in mice. EMBO J. 1990.', url: 'https://pubmed.ncbi.nlm.nih.gov/2118105/', pmid: '2118105' },
      { label: 'GO:0006582 melanin metabolic process', url: 'https://www.ebi.ac.uk/QuickGO/term/GO:0006582' },
    ],
    evidenceStrength: 'documented-experimental',
  },
  {
    id: 'mech-mitf-pigment-cell',
    name: 'MITF-family control of pigment-cell fate',
    summary:
      'MITF-family transcription factors regulate melanocyte and melanophore development. Zebrafish nacre mutants disrupt mitfa and lack neural-crest-derived melanophores.',
    geneSymbols: ['mitf', 'Mitf', 'MITF', 'mitfa', 'mitfb'],
    goTerms: ['GO:0030318', 'GO:0048066'],
    proteinNotes: 'MIT proteins are basic helix-loop-helix transcription factors.',
    regulatoryNotes: 'MITF sits in a regulatory network with KIT signalling and melanogenic enzyme genes.',
    interactionNotes: 'Duplicate mitf genes in zebrafish have complementary expression, so one paralogue is not a complete substitute for the mammalian MITF locus.',
    developmentalNotes: 'Pigment-cell fate is a developmental process. Changing a transcription-factor hypothesis does not specify adult pattern.',
    conservationNotes: 'MITF orthology is well documented among vertebrates, with lineage-specific duplication in teleosts.',
    references: [
      { label: 'Lister JA et al. nacre encodes a zebrafish microphthalmia-related protein. Development. 1999.', url: 'https://pubmed.ncbi.nlm.nih.gov/10433906/', pmid: '10433906' },
      { label: 'Lister JA et al. Duplicate mitf genes in zebrafish. Dev Biol. 2001.', url: 'https://pubmed.ncbi.nlm.nih.gov/11543618/', pmid: '11543618' },
      { label: 'Mouse microphthalmia locus analysis. Genetics. 2000.', url: 'https://pubmed.ncbi.nlm.nih.gov/10790403/', pmid: '10790403' },
    ],
    evidenceStrength: 'documented-experimental',
  },
  {
    id: 'mech-slc24a5',
    name: 'SLC24A5 and melanosome cation exchange',
    summary:
      'SLC24A5 affects pigmentation in zebrafish golden mutants and contributes to human pigment variation. The gene encodes a putative cation exchanger active in melanosomes.',
    geneSymbols: ['slc24a5', 'Slc24a5', 'SLC24A5'],
    goTerms: ['GO:0043473'],
    proteinNotes: 'SLC24A5 is a potassium-dependent sodium/calcium exchanger family protein.',
    regulatoryNotes: 'The documented phenotype is reduced melanin; it is not a general lightening switch for every pigment cell type or integument.',
    interactionNotes: 'Acts in the context of melanosome biology together with other transporters such as OCA2.',
    developmentalNotes: 'Pigment dilution is distinct from loss of pigment cells.',
    conservationNotes: 'Comparative evidence links zebrafish and human pigmentation; conservation in other library species should be checked from gene records rather than assumed.',
    references: [
      { label: 'Lamason RL et al. SLC24A5 affects pigmentation in zebrafish and humans. Science. 2005.', url: 'https://pubmed.ncbi.nlm.nih.gov/16357253/', pmid: '16357253' },
    ],
    evidenceStrength: 'documented-experimental',
  },
  {
    id: 'mech-oca2',
    name: 'OCA2 melanosomal transmembrane protein',
    summary:
      'OCA2 is associated with oculocutaneous albinism type 2 and melanosome function. Documented alleles reduce pigmentation in humans and model organisms.',
    geneSymbols: ['oca2', 'Oca2', 'OCA2'],
    goTerms: ['GO:0043473'],
    proteinNotes: 'OCA2 is a melanosomal transmembrane protein involved in melanosome biology.',
    regulatoryNotes: 'OCA2 is one component of melanin production; phenotype depends on residual activity and interacting loci.',
    interactionNotes: 'Interacts functionally with other pigmentation genes; a single OCA2 annotation is not a complete pigment model.',
    developmentalNotes: 'Requires differentiated pigment cells.',
    conservationNotes: 'OCA2 orthologues are annotated in the NCBI records retrieved for the library organisms.',
    references: [
      { label: 'Oetting WS, King RA. Molecular basis of albinism. Hum Mutat. 1999.', url: 'https://pubmed.ncbi.nlm.nih.gov/10094567/', pmid: '10094567' },
    ],
    evidenceStrength: 'documented-experimental',
  },
  {
    id: 'mech-mc1r',
    name: 'MC1R and eumelanin–phaeomelanin balance',
    summary:
      'MC1R encodes the melanocortin 1 receptor. Documented variants are associated with red hair and fair skin in humans and with coat-colour variation in other mammals. Teleost and amphibian pigment systems are not identical to mammalian hair colour.',
    geneSymbols: ['mc1r', 'Mc1r', 'MC1R'],
    goTerms: ['GO:0043473'],
    proteinNotes: 'MC1R is a G-protein-coupled melanocortin receptor.',
    regulatoryNotes: 'Receptor signalling influences pigment type; it does not paint a pattern by itself.',
    interactionNotes: 'Agouti signalling and melanocyte state modify MC1R pathway output in mammals.',
    developmentalNotes: 'Hair-cycle and feather pigmentation use MC1R in a tissue-specific context.',
    conservationNotes: 'MC1R is widely present, but mapping mammalian hair-colour associations onto scales, feathers or amphibian skin is not justified without species-specific evidence.',
    references: [
      { label: 'Valverde P et al. MC1R variants associated with red hair and fair skin. Nat Genet. 1995.', url: 'https://pubmed.ncbi.nlm.nih.gov/7581459/', pmid: '7581459' },
    ],
    evidenceStrength: 'documented-experimental',
  },
  {
    id: 'mech-kit-pattern',
    name: 'KIT signalling and pigment-cell migration or survival',
    summary:
      'KIT/c-Kit is required for melanocyte development in mice. Zebrafish kita mutants have stripe defects, showing that KIT-family signalling contributes to pigment pattern as well as cell survival.',
    geneSymbols: ['kit', 'Kit', 'KIT', 'kita'],
    goTerms: ['GO:0030318'],
    proteinNotes: 'KIT is a receptor tyrosine kinase.',
    regulatoryNotes: 'KIT acts during pigment-cell migration and survival, so adult pattern depends on developmental timing.',
    interactionNotes: 'KIT signalling intersects MITF-dependent melanocyte programmes.',
    developmentalNotes: 'Pattern defects after KIT disruption are developmental outcomes, not simple colour substitutions.',
    conservationNotes: 'Teleost kita is a co-orthologue context; mouse Kit and zebrafish kita should not be treated as functionally identical without evidence.',
    references: [
      { label: 'Geissler EN et al. W locus of the mouse encodes c-kit. Cell. 1988.', url: 'https://pubmed.ncbi.nlm.nih.gov/2458842/', pmid: '2458842' },
      { label: 'Parichy DM. Zebrafish pigment pattern formation. Annu Rev Genet. 2019.', url: 'https://pubmed.ncbi.nlm.nih.gov/31509458/', pmid: '31509458' },
    ],
    evidenceStrength: 'documented-experimental',
  },
  {
    id: 'mech-pax6-eye',
    name: 'PAX6 in eye development',
    summary:
      'PAX6 is a conserved transcription factor required for eye development. Mouse Small eye mutations established PAX6 as a central ocular developmental gene. Eye appearance traits such as iris colour are not equivalent to PAX6 dosage.',
    geneSymbols: ['pax6', 'Pax6', 'PAX6', 'pax6a'],
    goTerms: ['GO:0001654'],
    proteinNotes: 'PAX6 is a paired-box transcription factor.',
    regulatoryNotes: 'PAX6 participates in a large ocular gene-regulatory network.',
    interactionNotes: 'Eye formation depends on multiple tissues and signalling centres.',
    developmentalNotes: 'Gross eye morphology is developmentally complex. Changing PAX6 is not a validated route to a desired iris colour or eye size.',
    conservationNotes: 'PAX6 is deeply conserved; zebrafish has pax6a and pax6b paralogues.',
    references: [
      { label: 'Hill RE et al. Mouse small eye results from mutations in a paired-like homeobox-containing gene. Nature. 1991.', url: 'https://pubmed.ncbi.nlm.nih.gov/1684639/', pmid: '1684639' },
    ],
    evidenceStrength: 'documented-experimental',
  },
  {
    id: 'mech-shh-tbx5-fgf8-appendage',
    name: 'Appendage patterning: SHH, TBX5 and FGF8',
    summary:
      'SHH mediates polarising activity in the limb bud, TBX5 is required for forelimb development, and FGF8 is a key apical-ectodermal-ridge signal. These genes participate in conserved appendage programmes, but fins, wings, frog limbs and mouse limbs are not interchangeable structures.',
    geneSymbols: ['shh', 'Shh', 'SHH', 'shha', 'tbx5', 'Tbx5', 'TBX5', 'tbx5a', 'fgf8', 'Fgf8', 'FGF8', 'fgf8a'],
    goTerms: ['GO:0035108'],
    proteinNotes: 'SHH is a secreted morphogen; TBX5 is a T-box transcription factor; FGF8 is a fibroblast growth factor.',
    regulatoryNotes: 'Appendage outgrowth and axis specification are nested signalling systems.',
    interactionNotes: 'SHH, FGF and T-box factors interact with many additional genes; a three-gene sketch is incomplete.',
    developmentalNotes: 'Limb, wing and fin morphology is developmentally complex and constrained by lineage-specific anatomy.',
    conservationNotes: 'Deep homology of appendage patterning genes is established; anatomical homology of adult structures is more limited.',
    references: [
      { label: 'Riddle RD et al. Sonic hedgehog mediates the polarizing activity of the ZPA. Cell. 1993.', url: 'https://pubmed.ncbi.nlm.nih.gov/8269518/', pmid: '8269518' },
      { label: 'Basson CT et al. Mutations in human TBX5 cause Holt-Oram syndrome. Nat Genet. 1997.', url: 'https://pubmed.ncbi.nlm.nih.gov/8988165/', pmid: '8988165' },
    ],
    evidenceStrength: 'documented-experimental',
  },
];

export function getMechanism(id: string): MechanismRecord | undefined {
  return MECHANISMS.find((item) => item.id === id);
}
