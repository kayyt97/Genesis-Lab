import type { SourceReference } from '../types';

export interface SpeciesObservation {
  organismId: string;
  characteristics: string[];
  evolutionaryNotes: string;
  references: SourceReference[];
}

/** Species-level natural history notes. These are organism observations, not genomic transfer predictions. */
export const SPECIES_OBSERVATIONS: SpeciesObservation[] = [
  {
    organismId: 'GF-XTROP',
    characteristics: [
      'Aquatic pipid frog with a flattened body and fully webbed hind feet.',
      'Adults retain a lateral-line system and use clawed toes on the hind limbs.',
      'Diploid laboratory model for amphibian development; distinct from allotetraploid Xenopus laevis.',
      'Dorsal pigmentation is typically olive to brown with mottling; ventral surfaces are paler.',
    ],
    evolutionaryNotes:
      'Xenopus tropicalis is an anuran amphibian (Pipidae). NCBI Taxonomy places it in Amphibia, Anura, Pipidae. It shares tetrapod ancestry with the other limbed vertebrates in this library and is more closely related to Ambystoma mexicanum than to zebrafish, chicken, anole or mouse.',
    references: [
      { label: 'NCBI Taxonomy: Xenopus tropicalis', url: 'https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=8364' },
      { label: 'Xenbase', url: 'https://www.xenbase.org/' },
    ],
  },
  {
    organismId: 'GF-AMEX',
    characteristics: [
      'Paedomorphic salamander that typically retains larval traits, including external gills, into adulthood.',
      'Capable of regenerating limbs, tail, spinal cord and other structures; regeneration is a multi-tissue developmental process.',
      'Usually dark with mottled pigmentation; laboratory strains include white, albino and GFP lines whose appearance is not the wild-type reference.',
      'Tetrapod with four limbs; aquatic throughout typical laboratory life history.',
    ],
    evolutionaryNotes:
      'Ambystoma mexicanum is a caudate amphibian (Ambystomatidae). NCBI Taxonomy places it in Amphibia, Caudata. It is a tetrapod, more closely related to Xenopus tropicalis than to amniotes, and only distantly related to zebrafish.',
    references: [
      { label: 'NCBI Taxonomy: Ambystoma mexicanum', url: 'https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=8296' },
      { label: 'NCBI genome UKY_AmexF1_1', url: 'https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_040938575.1/' },
    ],
  },
  {
    organismId: 'GF-DRE',
    characteristics: [
      'Small freshwater teleost with a streamlined body, paired fins and a caudal fin.',
      'Adult wild-type fish typically show horizontal blue-gold stripes produced by melanophores, xanthophores and iridophores.',
      'Pigment pattern is a classic developmental genetics system involving neural-crest-derived pigment cells.',
      'Has a sequenced reference genome and extensive phenotype annotation through ZFIN.',
    ],
    evolutionaryNotes:
      'Danio rerio is an actinopterygian fish (Danionidae). NCBI Taxonomy places it in Actinopteri, Cypriniformes. It is the only non-tetrapod in the initial library; fin-to-limb comparisons are evolutionary correspondences, not interchangeable anatomies.',
    references: [
      { label: 'NCBI Taxonomy: Danio rerio', url: 'https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=7955' },
      { label: 'ZFIN', url: 'https://zfin.org/' },
      { label: 'Parichy DM. Zebrafish pigment pattern formation. Annu Rev Genet. 2019.', url: 'https://pubmed.ncbi.nlm.nih.gov/31509458/', pmid: '31509458' },
    ],
  },
  {
    organismId: 'GF-GGAL',
    characteristics: [
      'Feathered avian with wings, a keratinous beak, scales on the legs and a toothless jaw.',
      'Plumage colour and pattern vary widely among breeds; the reference assembly is from a broiler maternal line.',
      'Embryonic development is a major vertebrate model; limb buds are historically important for patterning studies.',
      'Sex chromosomes in birds are ZW; males are typically ZZ and females ZW.',
    ],
    evolutionaryNotes:
      'Gallus gallus is an avian sauropsid (Phasianidae). NCBI Taxonomy places it in Aves, Galliformes. Feathers are an avian integumentary system and are not homologous to mammalian hair as a simple transferable covering.',
    references: [
      { label: 'NCBI Taxonomy: Gallus gallus', url: 'https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=9031' },
      { label: 'NCBI genome bGalGal1.mat.broiler.GRCg7b', url: 'https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_016699485.2/' },
    ],
  },
  {
    organismId: 'GF-ACAR',
    characteristics: [
      'Arboreal lizard with granular scales, a long tail, expanded adhesive toe pads and a dewlap used in display.',
      'Adult males are typically bright green and can change appearance with physiological state; colour is not a single static pigment.',
      'Diurnal visual predator; parietal eye is present as in many lizards.',
      'Current NCBI reference assembly rAnoCar3.1.pri reports assembled chromosome molecules 1–6, X and Y.',
    ],
    evolutionaryNotes:
      'Anolis carolinensis is a squamate (NCBI Taxonomy: Lepidosauria, Squamata, Anolidae). It is an amniote more closely related to birds than to mammals or amphibians. Dewlap and toepads are lineage-specific morphological traits with developmental and ecological context.',
    references: [
      { label: 'NCBI Taxonomy: Anolis carolinensis', url: 'https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=28377' },
      { label: 'NCBI genome rAnoCar3.1.pri', url: 'https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_035594765.1/' },
    ],
  },
  {
    organismId: 'GF-MMUS',
    characteristics: [
      'Small murid rodent with fur, a scaly tail, vibrissae and continuously growing incisors.',
      'Wild-type coat colour is typically agouti; laboratory strains include albino and other documented pigmentation mutants.',
      'Principal mammalian genetic model with extensive phenotype and orthology resources.',
      'Reference assembly GRCm39 is the current Genome Reference Consortium mouse assembly.',
    ],
    evolutionaryNotes:
      'Mus musculus is a mammal (Muridae). NCBI Taxonomy places it in Mammalia, Rodentia. Hair, mammary glands and other mammalian traits are developmental programmes, not single-gene coatings that can be assumed to transfer onto amphibians, fish, birds or reptiles.',
    references: [
      { label: 'NCBI Taxonomy: Mus musculus', url: 'https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=10090' },
      { label: 'MGI Mouse Genome Informatics', url: 'https://www.informatics.jax.org/' },
    ],
  },
  {
    organismId: 'GF-HSAP',
    characteristics: [
      'Human reference genome GRCh38.p14, RefSeq accession GCF_000001405.40.',
      'Nuclear chromosomes 1–22, X and Y, plus mitochondrial DNA, are represented as assembled molecules in the NCBI sequence report.',
      'Human disease genetics is available only as an educational research mode and is not a diagnostic service.',
    ],
    evolutionaryNotes:
      'Homo sapiens is a primate mammal. NCBI Taxonomy places humans in Mammalia, Primates, Hominidae. Comparative lookups against the other library species can report orthology, but human disease mechanisms are not assumed to transfer unchanged from model organisms.',
    references: [
      { label: 'NCBI Taxonomy: Homo sapiens', url: 'https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=9606' },
      { label: 'NCBI genome GRCh38.p14', url: 'https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000001405.40/' },
    ],
  },
];

export function getSpeciesObservation(organismId: string): SpeciesObservation | undefined {
  return SPECIES_OBSERVATIONS.find((item) => item.organismId === organismId);
}

export function sharedTaxonomicRanks(
  a: Record<string, { name: string }>,
  b: Record<string, { name: string }>,
): string[] {
  const order = ['domain', 'kingdom', 'phylum', 'class', 'order', 'family', 'genus'];
  return order.filter((rank) => a[rank]?.name && a[rank]?.name === b[rank]?.name).map((rank) => `${rank}: ${a[rank].name}`);
}
