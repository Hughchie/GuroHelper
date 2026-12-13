import type { Quarter } from '../../types/models';

export interface MelcPresetItem {
  code: string;
  title: string;
  domain: string;
  weekLabel: string;
}

type SubjectKey =
  | 'english'
  | 'mathematics'
  | 'science'
  | 'filipino'
  | 'ap'
  | 'esp'
  | 'mapeh'
  | 'epp_tle';

type GradeBand = 'g1_3' | 'g4_6' | 'g7_10';

interface TemplateItem {
  codePrefix: string;
  codeSuffix: string;
  title: string;
  domain: string;
  weekLabel: string;
}

const QUARTER_ROMAN: Record<Quarter, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
};

function getGradeBand(gradeLevel: number): GradeBand {
  if (gradeLevel <= 3) return 'g1_3';
  if (gradeLevel <= 6) return 'g4_6';
  return 'g7_10';
}

function clampGrade(gradeLevel: number): number {
  if (!Number.isFinite(gradeLevel)) return 7;
  return Math.max(1, Math.min(12, Math.round(gradeLevel)));
}

export function normalizeSubjectKey(subject: string): SubjectKey | null {
  const s = subject.trim().toLowerCase();
  if (!s) return null;

  if (/\b(eng|english|reading|literacy|language|language arts)\b/.test(s)) return 'english';
  if (/\b(math|mathematics|algebra|geometry|calculus|statistics)\b/.test(s)) {
    return 'mathematics';
  }
  if (/\b(sci|science|biology|chemistry|physics|earth)\b/.test(s)) {
    return 'science';
  }
  if (/\b(fil|filipino|pagbasa|wika)\b/.test(s)) return 'filipino';
  if (
    /\b(ap|araling panlipunan|makabansa|social studies|kasaysayan|hekasi|sibika)\b/.test(s)
  ) {
    return 'ap';
  }
  if (
    /\b(esp|edukasyon sa pagpapakatao|values|gmrc|character)\b/.test(s)
  ) {
    return 'esp';
  }
  if (/\b(mapeh|music|arts|pe|physical education|health)\b/.test(s)) {
    return 'mapeh';
  }
  if (
    /\b(epp|tle|edukasyong pantahanan|technology and livelihood|ict|home economics|industrial arts|agriculture)\b/.test(
      s,
    )
  ) {
    return 'epp_tle';
  }

  return null;
}

const MELCS_BANK: Record<
  SubjectKey,
  Record<GradeBand, Record<number, TemplateItem[]>>
> = {
  english: {
    g1_3: {
      1: [
        {
          codePrefix: 'EN{g}PA',
          codeSuffix: 'a-1',
          title: 'Recognize rhyming words in nursery rhymes, poems, and songs heard',
          domain: 'Phonological Awareness',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}LC',
          codeSuffix: 'b-2',
          title: 'Note important details pertaining to character, setting, and events in stories listened to',
          domain: 'Listening Comprehension',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}G',
          codeSuffix: 'c-3',
          title: 'Recognize common and proper nouns in simple sentences',
          domain: 'Grammar',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}V',
          codeSuffix: 'd-4',
          title: 'Give the meaning of words used in stories presented through real objects and illustrations',
          domain: 'Vocabulary Development',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'EN{g}RC',
          codeSuffix: 'a-1',
          title: 'Identify the basic sequence of events and make relevant predictions about stories',
          domain: 'Reading Comprehension',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}G',
          codeSuffix: 'b-2',
          title: 'Use personal pronouns and polite expressions appropriately in oral and written responses',
          domain: 'Grammar',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}LC',
          codeSuffix: 'c-3',
          title: 'Retell and/or reenact events from a story read or listened to',
          domain: 'Listening Comprehension',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}WC',
          codeSuffix: 'd-4',
          title: 'Write simple sentences observing proper capitalization and punctuation',
          domain: 'Writing & Composition',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'EN{g}LC',
          codeSuffix: 'a-1',
          title: 'Identify cause-and-effect relationships in short texts and stories listened to',
          domain: 'Listening Comprehension',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}G',
          codeSuffix: 'b-2',
          title: 'Use common action words (verbs) in retelling and conversation',
          domain: 'Grammar',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}RC',
          codeSuffix: 'c-3',
          title: 'Distinguish between reality and fantasy in stories read',
          domain: 'Reading Comprehension',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}V',
          codeSuffix: 'd-4',
          title: 'Recognize synonyms and antonyms of common words in context',
          domain: 'Vocabulary Development',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'EN{g}RC',
          codeSuffix: 'a-1',
          title: 'Infer the character feelings, traits, and main idea in a short selection',
          domain: 'Reading Comprehension',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}G',
          codeSuffix: 'b-2',
          title: 'Use descriptive adjectives and prepositions correctly in simple sentences',
          domain: 'Grammar',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}PWR',
          codeSuffix: 'c-3',
          title: 'Read words, phrases, and short paragraphs with high-frequency and CVCe patterns',
          domain: 'Phonics & Word Recognition',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}WC',
          codeSuffix: 'd-4',
          title: 'Write a short 3–5 sentence paragraph about a familiar topic or personal experience',
          domain: 'Writing & Composition',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g4_6: {
      1: [
        {
          codePrefix: 'EN{g}RC',
          codeSuffix: 'a-1',
          title: 'Note significant details of various text types and identify the main idea and key details',
          domain: 'Reading Comprehension',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}V',
          codeSuffix: 'b-2',
          title: 'Infer the meaning of unfamiliar words using context clues, affixes, and roots',
          domain: 'Vocabulary Development',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}G',
          codeSuffix: 'c-3',
          title: 'Compose clear and coherent sentences using appropriate grammatical structures (tenses, modals, conjunctions)',
          domain: 'Grammar',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}WC',
          codeSuffix: 'd-4',
          title: 'Write a structured paragraph showing cause and effect or comparison and contrast',
          domain: 'Writing & Composition',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'EN{g}RC',
          codeSuffix: 'a-1',
          title: 'Distinguish various informational text types according to purpose and language features',
          domain: 'Reading Comprehension',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}VC',
          codeSuffix: 'b-2',
          title: 'Analyze visual and multimedia elements and how they contribute to the meaning of a text',
          domain: 'Viewing Comprehension',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}G',
          codeSuffix: 'c-3',
          title: 'Use degrees of adjectives and adverbs of frequency and manner accurately in sentences',
          domain: 'Grammar',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}WC',
          codeSuffix: 'd-4',
          title: 'Compose a short persuasive or editorial paragraph supported by factual details',
          domain: 'Writing & Composition',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'EN{g}RC',
          codeSuffix: 'a-1',
          title: 'Present a coherent, comprehensive report on differing viewpoints on an issue',
          domain: 'Reading Comprehension',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}LC',
          codeSuffix: 'b-2',
          title: 'Distinguish fact from opinion and detect propaganda devices in texts listened to or read',
          domain: 'Listening & Reading',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}G',
          codeSuffix: 'c-3',
          title: 'Use compound and complex sentences to show problem-solution and cause-effect relationships',
          domain: 'Grammar',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}OL',
          codeSuffix: 'd-4',
          title: 'Deliver a brief oral presentation using appropriate pace, pitch, and non-verbal cues',
          domain: 'Oral Language',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'EN{g}RC',
          codeSuffix: 'a-1',
          title: 'Evaluate narratives based on how the author developed story elements (setting, characters, plot, theme)',
          domain: 'Reading Comprehension',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}SS',
          codeSuffix: 'b-2',
          title: 'Gather relevant information from multiple print and digital sources using note-taking strategies',
          domain: 'Study Strategies',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}G',
          codeSuffix: 'c-3',
          title: 'Observe subject-verb agreement and correct punctuation in compound-complex sentences',
          domain: 'Grammar',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}WC',
          codeSuffix: 'd-4',
          title: 'Compose a multi-paragraph feature article or narrative essay following writing conventions',
          domain: 'Writing & Composition',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g7_10: {
      1: [
        {
          codePrefix: 'EN{g}V',
          codeSuffix: 'a-1',
          title: 'Supply other words or expressions that complete an analogy and determine word meanings from context',
          domain: 'Vocabulary Development',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}VC',
          codeSuffix: 'b-2',
          title: 'Identify the genre, purpose, intended audience, and features of various viewed and print texts',
          domain: 'Viewing Comprehension',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}G',
          codeSuffix: 'c-3',
          title: 'Use active and passive voice, direct and reported speech, and appropriate tenses meaningfully in context',
          domain: 'Grammar Awareness',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}RC',
          codeSuffix: 'd-4',
          title: 'Use appropriate reading styles (scanning, skimming, intensive reading) for one’s purpose',
          domain: 'Reading Comprehension',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'EN{g}LC',
          codeSuffix: 'a-1',
          title: 'Employ listening strategies based on purpose, familiarity with the topic, and levels of difficulty',
          domain: 'Listening Comprehension',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}SS',
          codeSuffix: 'b-2',
          title: 'Transcode information from linear to non-linear texts and vice versa (tables, graphs, charts)',
          domain: 'Study & Research',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}WC',
          codeSuffix: 'c-3',
          title: 'Formulate claims of fact, policy, and value and support arguments with credible evidence',
          domain: 'Writing & Composition',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}LT',
          codeSuffix: 'd-4',
          title: 'Discover literature as a tool to assert one’s unique identity and resolve conflicts in non-violent ways',
          domain: 'Literature',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'EN{g}RC',
          codeSuffix: 'a-1',
          title: 'Determine the relevance and truthfulness of ideas presented in the material viewed or read',
          domain: 'Reading & Critical Thinking',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}WC',
          codeSuffix: 'b-2',
          title: 'Compose an informative, persuasive, or argumentative essay using varied cohesive devices',
          domain: 'Writing & Composition',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}LC',
          codeSuffix: 'c-3',
          title: 'React to assertions made by the author in a text and distinguish biases from factual evidence',
          domain: 'Critical Listening & Reading',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}OL',
          codeSuffix: 'd-4',
          title: 'Deliver a prepared or impromptu speech employing effective verbal and non-verbal strategies',
          domain: 'Oral Communication',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'EN{g}WC',
          codeSuffix: 'a-1',
          title: 'Distinguish technical terms used in research and formulate a clear research question',
          domain: 'Research & Academic Writing',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'EN{g}RC',
          codeSuffix: 'b-2',
          title: 'Evaluate literature as an instrument to express and resolve conflicts within individuals, groups, and nature',
          domain: 'Literature',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'EN{g}G',
          codeSuffix: 'c-3',
          title: 'Observe the language of research, campaigns, and advocacies with proper citation conventions',
          domain: 'Academic Language',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'EN{g}WC',
          codeSuffix: 'd-4',
          title: 'Compose an academic review or brief research report synthesizing evidence from credible sources',
          domain: 'Writing & Composition',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
  },

  mathematics: {
    g1_3: {
      1: [
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'a-1',
          title: 'Visualize, represent, and count whole numbers up to place value targets using models and number lines',
          domain: 'Numbers & Number Sense',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'b-2',
          title: 'Give the place value and value of a digit in whole numbers and read/write numbers in symbols and words',
          domain: 'Numbers & Number Sense',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'c-3',
          title: 'Compare and order numbers using relation symbols (<, >, =) and round to the nearest ten or hundred',
          domain: 'Numbers & Number Sense',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'd-4',
          title: 'Add whole numbers with and without regrouping and solve routine word problems involving addition',
          domain: 'Operations',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'a-1',
          title: 'Subtract whole numbers with and without regrouping and check answers using addition',
          domain: 'Operations',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'b-2',
          title: 'Solve multi-step routine and non-routine problems involving addition and subtraction of whole numbers and money',
          domain: 'Problem Solving',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'c-3',
          title: 'Illustrate multiplication as repeated addition, arrays, and equal jumps on a number line',
          domain: 'Multiplication Concepts',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'd-4',
          title: 'Solve word problems involving multiplication of whole numbers including money',
          domain: 'Problem Solving',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'a-1',
          title: 'Illustrate division as equal sharing and repeated subtraction and relate it to multiplication',
          domain: 'Division Concepts',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'b-2',
          title: 'Visualize, represent, compare, and order unit and similar fractions using region and set models',
          domain: 'Fractions',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'M{g}GE',
          codeSuffix: 'c-3',
          title: 'Identify, name, and describe 2-dimensional and 3-dimensional shapes and lines of symmetry',
          domain: 'Geometry',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'M{g}AL',
          codeSuffix: 'd-4',
          title: 'Determine the missing term(s) in a given continuous or repeating pattern',
          domain: 'Patterns & Algebra',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'M{g}ME',
          codeSuffix: 'a-1',
          title: 'Tell and write time in minutes including a.m. and p.m. using analog and digital clocks and solve elapsed time problems',
          domain: 'Measurement',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'M{g}ME',
          codeSuffix: 'b-2',
          title: 'Measure and convert standard units of length, mass, and capacity and find area/perimeter of squares and rectangles',
          domain: 'Measurement',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'M{g}SP',
          codeSuffix: 'c-3',
          title: 'Collect, organize, and interpret data presented in pictographs and bar graphs',
          domain: 'Statistics & Probability',
          weekLabel: 'Weeks 6–7',
        },
        {
          codePrefix: 'M{g}SP',
          codeSuffix: 'd-4',
          title: 'Describe events in real-life situations as sure, likely, equally likely, unlikely, or impossible to happen',
          domain: 'Statistics & Probability',
          weekLabel: 'Week 8',
        },
      ],
    },
    g4_6: {
      1: [
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'a-1',
          title: 'Perform operations on whole numbers following the order of operations (MDAS / PMDAS / GMDAS)',
          domain: 'Numbers & Number Sense',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'b-2',
          title: 'Find common factors, GCF, common multiples, and LCM using prime factorization and continuous division',
          domain: 'Number Theory',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'c-3',
          title: 'Add, subtract, multiply, and divide simple fractions and mixed numbers accurately',
          domain: 'Fractions',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'd-4',
          title: 'Solve routine and non-routine problems involving operations on fractions and decimals',
          domain: 'Problem Solving',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'a-1',
          title: 'Express one value as a fraction of another given their ratio and define/illustrate proportion',
          domain: 'Ratio & Proportion',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'b-2',
          title: 'Find the percentage, rate, or base in a given problem including discount, commission, and simple interest',
          domain: 'Percent Applications',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'c-3',
          title: 'Describe exponents and perform operations on integers using chips, number line, and rules',
          domain: 'Integers & Exponents',
          weekLabel: 'Weeks 6–8',
        },
      ],
      3: [
        {
          codePrefix: 'M{g}GE',
          codeSuffix: 'a-1',
          title: 'Visualize and describe polygons, circles, and solid figures and differentiate plane from solid shapes',
          domain: 'Geometry',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'M{g}AL',
          codeSuffix: 'b-2',
          title: 'Formulate the rule in finding the nth term using different strategies and translate real-life verbal expressions into algebraic equations',
          domain: 'Patterns & Algebra',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'M{g}ME',
          codeSuffix: 'c-3',
          title: 'Calculate speed, distance, and time and find the area of composite figures and circumference of a circle',
          domain: 'Measurement',
          weekLabel: 'Weeks 6–8',
        },
      ],
      4: [
        {
          codePrefix: 'M{g}ME',
          codeSuffix: 'a-1',
          title: 'Find the surface area and volume of cubes, prisms, pyramids, cylinders, cones, and spheres',
          domain: 'Measurement',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'M{g}ME',
          codeSuffix: 'b-2',
          title: 'Read and interpret electric and water meter readings and solve related word problems',
          domain: 'Applied Measurement',
          weekLabel: 'Weeks 4–5',
        },
        {
          codePrefix: 'M{g}SP',
          codeSuffix: 'c-3',
          title: 'Construct and interpret data presented in line graphs and pie graphs',
          domain: 'Statistics & Probability',
          weekLabel: 'Weeks 6–7',
        },
        {
          codePrefix: 'M{g}SP',
          codeSuffix: 'd-4',
          title: 'Perform simple experiments, record outcomes, and make predictions based on experimental probability',
          domain: 'Probability',
          weekLabel: 'Week 8',
        },
      ],
    },
    g7_10: {
      1: [
        {
          codePrefix: 'M{g}NS',
          codeSuffix: 'a-1',
          title: 'Illustrate well-defined sets, subsets, universal sets, null set, and set operations using Venn diagrams',
          domain: 'Number Sense / Sets',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'M{g}AL',
          codeSuffix: 'b-2',
          title: 'Perform operations on polynomials, rational algebraic expressions, and special products/factoring',
          domain: 'Algebra',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'M{g}AL',
          codeSuffix: 'c-3',
          title: 'Solve linear or quadratic equations and inequalities in one variable and graph solutions',
          domain: 'Equations & Inequalities',
          weekLabel: 'Weeks 6–7',
        },
        {
          codePrefix: 'M{g}AL',
          codeSuffix: 'd-4',
          title: 'Model real-life situations using algebraic equations, sequences, or functions and solve related problems',
          domain: 'Problem Solving',
          weekLabel: 'Week 8',
        },
      ],
      2: [
        {
          codePrefix: 'M{g}ME',
          codeSuffix: 'a-1',
          title: 'Convert measurements within and across metric and English systems and solve measurement problems',
          domain: 'Measurement',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'M{g}AL',
          codeSuffix: 'b-2',
          title: 'Illustrate and graph linear functions, systems of linear equations, variations, or polynomial functions',
          domain: 'Functions & Relations',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'M{g}GE',
          codeSuffix: 'c-3',
          title: 'Derive inductively and prove properties of angles, parallel lines, triangles, or circles',
          domain: 'Geometry',
          weekLabel: 'Weeks 6–8',
        },
      ],
      3: [
        {
          codePrefix: 'M{g}GE',
          codeSuffix: 'a-1',
          title: 'Represent point, line, and plane using concrete and pictorial models and classify angles and polygons',
          domain: 'Geometry',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'M{g}GE',
          codeSuffix: 'b-2',
          title: 'Prove triangle congruence, triangle similarity, or theorems on parallelograms and circles',
          domain: 'Deductive Reasoning & Proofs',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'M{g}SP',
          codeSuffix: 'c-3',
          title: 'Illustrate permutations, combinations, and basic concepts of probability of compound events',
          domain: 'Combinatorics & Probability',
          weekLabel: 'Weeks 6–8',
        },
      ],
      4: [
        {
          codePrefix: 'M{g}SP',
          codeSuffix: 'a-1',
          title: 'Pose real-life problems that can be solved by Statistics, gather data, and organize frequency distributions',
          domain: 'Statistics',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'M{g}SP',
          codeSuffix: 'b-2',
          title: 'Calculate and interpret measures of central tendency, variability, and position (quartiles, deciles, percentiles)',
          domain: 'Data Analysis',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'M{g}GE',
          codeSuffix: 'c-3',
          title: 'Apply trigonometric ratios, Law of Sines, and Law of Cosines to solve right and oblique triangle problems',
          domain: 'Trigonometry & Geometry',
          weekLabel: 'Weeks 6–8',
        },
      ],
    },
  },

  science: {
    g1_3: {
      1: [
        {
          codePrefix: 'S{g}MT',
          codeSuffix: 'a-1',
          title: 'Classify objects and materials as solid, liquid, and gas based on observable characteristics',
          domain: 'Matter',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'S{g}MT',
          codeSuffix: 'b-2',
          title: 'Describe changes in materials based on the effect of temperature (solid to liquid, liquid to solid, liquid to gas)',
          domain: 'Matter & Phase Change',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'S{g}MT',
          codeSuffix: 'c-3',
          title: 'Practice proper handling and safe storage of common household materials',
          domain: 'Safety & Matter',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'S{g}LT',
          codeSuffix: 'a-1',
          title: 'Describe the parts and functions of the human sense organs and ways to care for them',
          domain: 'Living Things',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'S{g}LT',
          codeSuffix: 'b-2',
          title: 'Describe animals and plants in their immediate surroundings, their body parts, and basic needs',
          domain: 'Living Things & Environment',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'S{g}LT',
          codeSuffix: 'c-3',
          title: 'Identify observable characteristics passed on from parents to offspring and explain basic care for living things',
          domain: 'Heredity & Care',
          weekLabel: 'Weeks 6–8',
        },
      ],
      3: [
        {
          codePrefix: 'S{g}FE',
          codeSuffix: 'a-1',
          title: 'Describe the position of a person or an object in relation to a reference point',
          domain: 'Force & Motion',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'S{g}FE',
          codeSuffix: 'b-2',
          title: 'Describe the different ways objects move (push, pull, wind, water, magnet)',
          domain: 'Force & Motion',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'S{g}FE',
          codeSuffix: 'c-3',
          title: 'Describe the sources and uses of light, sound, heat, and electricity in daily life',
          domain: 'Energy',
          weekLabel: 'Weeks 6–8',
        },
      ],
      4: [
        {
          codePrefix: 'S{g}ES',
          codeSuffix: 'a-1',
          title: 'Relate the importance of surroundings (landforms and bodies of water) to people and other living things',
          domain: 'Earth & Space',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'S{g}ES',
          codeSuffix: 'b-2',
          title: 'Describe the changes in the weather over a period of time and enumerate safety measures for different weather conditions',
          domain: 'Weather & Safety',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'S{g}ES',
          codeSuffix: 'c-3',
          title: 'Describe the natural objects seen in the sky during daytime and nighttime and how they affect daily activities',
          domain: 'Sky & Astronomy',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g4_6: {
      1: [
        {
          codePrefix: 'S{g}MT',
          codeSuffix: 'a-1',
          title: 'Classify materials based on ability to absorb water, float or sink, and undergo decay, or distinguish mixtures',
          domain: 'Matter & Mixtures',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'S{g}MT',
          codeSuffix: 'b-2',
          title: 'Describe changes in solid, liquid, and gas materials when exposed to heat, cooling, or oxygen',
          domain: 'Physical & Chemical Change',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'S{g}MT',
          codeSuffix: 'c-3',
          title: 'Describe techniques in separating mixtures (decantation, evaporation, filtering, sieving, magnet) and their benefits',
          domain: 'Separating Mixtures',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'S{g}LT',
          codeSuffix: 'a-1',
          title: 'Explain how major organs and organ systems (musculoskeletal, digestive, respiratory, circulatory, nervous) work together',
          domain: 'Human Body Systems',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'S{g}LT',
          codeSuffix: 'b-2',
          title: 'Determine the distinguishing characteristics of vertebrates and invertebrates and spore-bearing/cone-bearing plants',
          domain: 'Biodiversity',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'S{g}LT',
          codeSuffix: 'c-3',
          title: 'Discuss interactions among living things and non-living things in estuaries, intertidal zones, and tropical rainforests',
          domain: 'Ecosystems',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'S{g}FE',
          codeSuffix: 'a-1',
          title: 'Infer how friction and gravity affect movements of different objects on various surfaces',
          domain: 'Force & Motion',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'S{g}FE',
          codeSuffix: 'b-2',
          title: 'Demonstrate how sound, heat, light, and electricity can be transformed and transferred',
          domain: 'Energy Transformation',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'S{g}FE',
          codeSuffix: 'c-3',
          title: 'Manipulate simple machines and explain their characteristics and uses in making work easier',
          domain: 'Simple Machines',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'S{g}ES',
          codeSuffix: 'a-1',
          title: 'Describe the changes on the Earth’s surface as a result of earthquakes, volcanic eruptions, and weathering/erosion',
          domain: 'Earth Processes',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'S{g}ES',
          codeSuffix: 'b-2',
          title: 'Enumerate precautionary measures before, during, and after earthquakes, volcanic eruptions, and typhoons',
          domain: 'Disaster Readiness',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'S{g}ES',
          codeSuffix: 'c-3',
          title: 'Demonstrate rotation and revolution of the Earth using a globe to explain day and night and the sequence of seasons',
          domain: 'Earth & Space',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g7_10: {
      1: [
        {
          codePrefix: 'S{g}MT',
          codeSuffix: 'a-1',
          title: 'Describe the components of a scientific investigation and formulate testable hypotheses',
          domain: 'Scientific Inquiry',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'S{g}MT',
          codeSuffix: 'b-2',
          title: 'Recognize elements, compounds, mixtures, atomic structure, and periodic trends or plate boundaries',
          domain: 'Matter / Earth Science',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'S{g}FE',
          codeSuffix: 'c-3',
          title: 'Investigate Newton’s Laws of Motion, work, power, and energy, or seismic wave propagation',
          domain: 'Force, Motion & Energy',
          weekLabel: 'Weeks 6–8',
        },
      ],
      2: [
        {
          codePrefix: 'S{g}LT',
          codeSuffix: 'a-1',
          title: 'Identify parts of the microscope and describe levels of biological organization from cells to biosphere',
          domain: 'Cell Biology & Organization',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'S{g}LT',
          codeSuffix: 'b-2',
          title: 'Explain cellular respiration, photosynthesis, mitosis/meiosis, or Mendelian patterns of inheritance',
          domain: 'Life Processes & Genetics',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'S{g}MT',
          codeSuffix: 'c-3',
          title: 'Explain chemical bonding, mole concept, or electromagnetic spectrum and light reflection/refraction',
          domain: 'Chemistry & Optics',
          weekLabel: 'Weeks 6–8',
        },
      ],
      3: [
        {
          codePrefix: 'S{g}FE',
          codeSuffix: 'a-1',
          title: 'Describe motion in terms of distance, displacement, speed, velocity, and acceleration using graphs',
          domain: 'Kinematics & Waves',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'S{g}LT',
          codeSuffix: 'b-2',
          title: 'Explain how the nervous, endocrine, and reproductive systems coordinate homeostasis and species continuity',
          domain: 'Organismal Biology',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'S{g}ES',
          codeSuffix: 'c-3',
          title: 'Explain factors affecting climate, volcanic activity, or biodiversity and ecosystem stability',
          domain: 'Earth & Ecology',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'S{g}ES',
          codeSuffix: 'a-1',
          title: 'Demonstrate how places on Earth may be located using a coordinate system and describe Philippines’ natural resources',
          domain: 'Earth & Space',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'S{g}FE',
          codeSuffix: 'b-2',
          title: 'Explain conservation of mechanical energy, heat engines, or gas laws using kinetic molecular theory',
          domain: 'Energy & Thermodynamics',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'S{g}MT',
          codeSuffix: 'c-3',
          title: 'Apply principles of chemical reactions and biomolecules to everyday life, nutrition, and environmental stewardship',
          domain: 'Applied Chemistry & Biology',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
  },

  filipino: {
    g1_3: {
      1: [
        {
          codePrefix: 'F{g}PN',
          codeSuffix: 'a-1',
          title: 'Nasasagot ang mga tanong tungkol sa napakinggang pabula, tugma, o kuwentong pambata',
          domain: 'Pakikinig',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'F{g}WG',
          codeSuffix: 'b-2',
          title: 'Nagagamit nang wasto ang pangngalan sa pagbibigay ng pangalan ng tao, lugar, hayop, at bagay',
          domain: 'Wika at Gramatika',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'F{g}PB',
          codeSuffix: 'c-3',
          title: 'Napagsusunod-sunod ang mga pangyayari sa kuwentong napakinggan o binasa sa tulong ng mga larawan',
          domain: 'Pag-unawa sa Binasa',
          weekLabel: 'Weeks 5–6',
        },
      ],
      2: [
        {
          codePrefix: 'F{g}WG',
          codeSuffix: 'a-1',
          title: 'Nagagamit ang mga panghalip panao at pamatlig sa payak na pakikipag-usap',
          domain: 'Wika at Gramatika',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'F{g}PB',
          codeSuffix: 'b-2',
          title: 'Natutukoy ang tauhan, tagpuan, at mahahalagang detalye sa tekstong binasa',
          domain: 'Pag-unawa sa Binasa',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'F{g}PU',
          codeSuffix: 'c-3',
          title: 'Nakasusulat ng payak na pangungusap na may wastong baybay, bantas, at malaking titik',
          domain: 'Pagsulat',
          weekLabel: 'Weeks 6–8',
        },
      ],
      3: [
        {
          codePrefix: 'F{g}WG',
          codeSuffix: 'a-1',
          title: 'Nagagamit ang mga pandiwa at pang-uri sa paglalarawan ng tao, hayop, bagay, at lugar',
          domain: 'Wika at Gramatika',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'F{g}PT',
          codeSuffix: 'b-2',
          title: 'Naibibigay ang kasingkahulugan at kasalungat ng mga salita sa pamamagitan ng pahiwatig',
          domain: 'Paglinang ng Talasalitaan',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'F{g}PB',
          codeSuffix: 'c-3',
          title: 'Naibibigay ang paksa o pangunahing diwa ng napakinggan o binasang teksto',
          domain: 'Pag-unawa sa Binasa',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'F{g}PB',
          codeSuffix: 'a-1',
          title: 'Nasusuri ang sanhi at bunga ng mga pangyayari sa kuwentong binasa',
          domain: 'Pag-unawa sa Binasa',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'F{g}WG',
          codeSuffix: 'b-2',
          title: 'Nagagamit ang mga pang-ugnay at pang-abay sa pagbuo ng makabuluhang pangungusap',
          domain: 'Wika at Gramatika',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'F{g}PU',
          codeSuffix: 'c-3',
          title: 'Nakasusulat ng maikling talata o liham pangkaibigan na may wastong kayarian',
          domain: 'Pagsulat',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g4_6: {
      1: [
        {
          codePrefix: 'F{g}PN',
          codeSuffix: 'a-1',
          title: 'Nasasagot ang mga tanong sa napakinggan/nabasang pabula, kuwento, tekstong pang-impormasyon, at usapan',
          domain: 'Pakikinig at Pagbasa',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'F{g}WG',
          codeSuffix: 'b-2',
          title: 'Nagagamit nang wasto ang mga pangngalan at panghalip sa pakikipag-usap sa iba’t ibang sitwasyon',
          domain: 'Wika at Gramatika',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'F{g}PT',
          codeSuffix: 'c-3',
          title: 'Nabibigyang-kahulugan ang matatalinghagang salita at sawikain batay sa konteksto',
          domain: 'Talasalitaan',
          weekLabel: 'Weeks 6–8',
        },
      ],
      2: [
        {
          codePrefix: 'F{g}PB',
          codeSuffix: 'a-1',
          title: 'Naibibigay ang paksa at pangunahing kaisipan ng binasang tekstong pang-impormasyon',
          domain: 'Pag-unawa sa Binasa',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'F{g}WG',
          codeSuffix: 'b-2',
          title: 'Nagagamit ang aspekto at pokus ng pandiwa at kayarian ng pang-uri sa paglalahad',
          domain: 'Wika at Gramatika',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'F{g}PU',
          codeSuffix: 'c-3',
          title: 'Nakasusulat ng talatang nagsasalaysay o naglalarawan ng sariling karanasan',
          domain: 'Pagsulat',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'F{g}PB',
          codeSuffix: 'a-1',
          title: 'Napag-iiba ang katotohanan sa opinyon at nasusuri ang argumento sa tekstong binasa',
          domain: 'Mapanuring Pagbasa',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'F{g}WG',
          codeSuffix: 'b-2',
          title: 'Nagagamit nang wasto ang pang-angkop, pangatnig, at pang-abay sa pagbuo ng talata',
          domain: 'Wika at Gramatika',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'F{g}PU',
          codeSuffix: 'c-3',
          title: 'Nakasusulat ng liham pangangalakal o ulat balita na sumusunod sa wastong pormat',
          domain: 'Pagsulat',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'F{g}EP',
          codeSuffix: 'a-1',
          title: 'Nakapipili ng angkop na sanggunian (diksyunaryo, atlas, ensayklopidya) sa pagkalap ng impormasyon',
          domain: 'Estratehiya sa Pag-aaral',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'F{g}WG',
          codeSuffix: 'b-2',
          title: 'Nakabubuo ng iba’t ibang uri ng pangungusap (payak, tambalan, hugnayan) ayon sa kayarian at gamit',
          domain: 'Wika at Gramatika',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'F{g}PU',
          codeSuffix: 'c-3',
          title: 'Nakasusulat ng iskrip para sa teleradyo, editoryal, o sanaysay na may malinaw na paninindigan',
          domain: 'Pagsulat at Paglikha',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g7_10: {
      1: [
        {
          codePrefix: 'F{g}PN',
          codeSuffix: 'a-1',
          title: 'Nahihinuha ang kaugalian at kalagayang panlipunan ng lugar na pinagmulan ng kuwentong-bayan o akda',
          domain: 'Panitikan at Pakikinig',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'F{g}PB',
          codeSuffix: 'b-2',
          title: 'Nasusuri ang mga elemento, kaisipan, at simbolismo sa binasang pabula, epiko, o maikling kuwento',
          domain: 'Pag-unawa sa Binasa',
          weekLabel: 'Weeks 3–5',
        },
        {
          codePrefix: 'F{g}WG',
          codeSuffix: 'c-3',
          title: 'Nagagamit nang wasto ang mga pahayag na nagbibigay ng patunay, sanhi at bunga, at pang-ugnay',
          domain: 'Wika at Gramatika',
          weekLabel: 'Weeks 6–8',
        },
      ],
      2: [
        {
          codePrefix: 'F{g}PB',
          codeSuffix: 'a-1',
          title: 'Naipaliliwanag ang kaisipan, layunin, at damdaming nakapaloob sa tula, dula, o sanaysay',
          domain: 'Panitikan',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'F{g}PT',
          codeSuffix: 'b-2',
          title: 'Nabibigyang-kahulugan ang mga salitang may malalim na kahulugan, tayutay, at idyoma sa teksto',
          domain: 'Talasalitaan',
          weekLabel: 'Weeks 4–5',
        },
        {
          codePrefix: 'F{g}PU',
          codeSuffix: 'c-3',
          title: 'Nakasusulat ng editoryal, posisyong papel, o suring-basa gamit ang wastong retorika at gramatika',
          domain: 'Pagsulat',
          weekLabel: 'Weeks 6–8',
        },
      ],
      3: [
        {
          codePrefix: 'F{g}PD',
          codeSuffix: 'a-1',
          title: 'Nasusuri ang mga elemento at mensahe ng napanood na dokumentaryo, balita, o programang pantelebisyon',
          domain: 'Panonood at Media',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'F{g}WG',
          codeSuffix: 'b-2',
          title: 'Nagagamit ang angkop na mga salita sa pag-uulat, panghihikayat, at paglalahad ng opinyon',
          domain: 'Wika at Gramatika',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'F{g}PB',
          codeSuffix: 'c-3',
          title: 'Naihahambing ang mga katangian ng akdang pampanitikan mula sa iba’t ibang rehiyon o bansa',
          domain: 'Mapanuring Pagbasa',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'F{g}PB',
          codeSuffix: 'a-1',
          title: 'Natutukoy ang kaligirang pangkasaysayan at pangunahing tema ng klasikong akdang Pilipino (Ibong Adarna / Florante at Laura / Noli / El Fili)',
          domain: 'Klasikong Panitikan',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'F{g}PT',
          codeSuffix: 'b-2',
          title: 'Nasusuri ang mga simbolismo, pahiwatig, at motibo ng mga tauhan sa mahahalagang kabanata',
          domain: 'Pagsusuring Pampanitikan',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'F{g}PU',
          codeSuffix: 'c-3',
          title: 'Nakasusulat ng malikhaing paglalapat o repleksyong papel na nag-uugnay ng akda sa kasalukuyang lipunan',
          domain: 'Pagsulat at Pagganap',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
  },

  ap: {
    g1_3: {
      1: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Nasasabi ang batayang impormasyon tungkol sa sarili, pamilya, o kinabibilangang komunidad',
          domain: 'Pagkakakilanlan at Komunidad',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Nailalarawan ang pisikal na kapaligiran, mga anyong lupa at tubig, at mahahalagang lugar sa paligid',
          domain: 'Heograpiya at Kapaligiran',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Naipaliliwanag ang kahalagahan ng pakikipagtulungan at paggalang sa mga kasapi ng komunidad',
          domain: 'Sibika at Kultura',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Nailalarawan ang pagbabago at pagpapatuloy sa pamilya, paaralan, o komunidad sa paglipas ng panahon',
          domain: 'Kasaysayan at Pagbabago',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Natutukoy ang mga simbolo, tradisyon, at pagdiriwang na nagpapakilala sa sariling kultura',
          domain: 'Kultura at Tradisyon',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Naipakikita ang wastong pangangalaga at pagpapanatili ng kalinisan sa likas na yaman ng komunidad',
          domain: 'Kapaligiran',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Natutukoy ang mga tungkulin at serbisyong ginagampanan ng mga pinuno at institusyon sa komunidad',
          domain: 'Pamamahala at Serbisyo',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Naiuugnay ang mga likas na yaman sa pangunahing hanapbuhay at kabuhayan ng mga mamamayan',
          domain: 'Kabuhayan',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Naipamamalas ang pagpapahalaga sa kasaysayan at bayaning lokal ng sariling lugar o lalawigan',
          domain: 'Kasaysayan',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Natatalakay ang mga karapatan at pananagutan ng bawat kasapi ng tahanan, paaralan, at komunidad',
          domain: 'Karapatan at Tungkulin',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Naipaliliwanag ang kahalagahan ng pag-iimpok, wastong paggamit ng pinagkukunang-yaman, at pagtangkilik sa sariling produkto',
          domain: 'Ekonomiks at Kabuhayan',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Nakikilahok sa mga gawaing nagtataguyod ng kaayusan, kaligtasan, at pagkakaisa sa komunidad',
          domain: 'Aktibong Pagkamamamayan',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g4_6: {
      1: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Natutukoy ang kinalalagyan ng Pilipinas sa mundo gamit ang mapa, globo, at mga batayang direksiyon',
          domain: 'Heograpiya ng Pilipinas',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Nasusuri ang mga salik sa pagbuo ng sinaunang kabihasnang Pilipino at pamumuhay bago dumating ang mga dayuhan',
          domain: 'Sinaunang Kasaysayan',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Napahahalagahan ang mga kontribusyon ng kultura, paniniwala, at sistemang panlipunan ng mga unang Pilipino',
          domain: 'Kultura at Lipunan',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Nasusuri ang mga dahilan, pamamaraan, at epekto ng kolonyalismong Espanyol sa pamumuhay ng mga Pilipino',
          domain: 'Panahon ng Kolonyalismo',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Naipaliliwanag ang ugnayan ng kapaligiran, likas na yaman, at pangunahing industriya sa bansa',
          domain: 'Heograpiya at Ekonomiya',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Nabibigyang-halaga ang mga hakbang ng mga Pilipino sa pagtatanggol ng kalayaan at kultura',
          domain: 'Nasyonalismo',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Natatalakay ang balangkas, sangay, at tungkulin ng pambansa at lokal na pamahalaan ng Pilipinas',
          domain: 'Pamamahala',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Nasusuri ang mga hamon at tugon ng mga Pilipino sa pagkamit ng ganap na kalayaan at soberanya',
          domain: 'Kasaysayan at Kalayaan',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Naipaliliwanag ang mga programang pangkaunlaran at pagtugon sa mga hamong panlipunan ng bansa',
          domain: 'Lipunan at Pag-unlad',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Nasusuri ang mga karapatan at tungkulin ng mamamayang Pilipino ayon sa Saligang Batas',
          domain: 'Pagkamamamayan',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Natatalakay ang mga kontemporaryong isyung panlipunan, pangkabuhayan, at pangkalikasan sa bansa',
          domain: 'Kontemporaryong Isyu',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Nakapagmumungkahi ng mga konkretong hakbang ng aktibong pakikilahok para sa kaunlaran ng bansa',
          domain: 'Sibika at Pakikilahok',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g7_10: {
      1: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Nasusuri ang katangiang pisikal, heograpiya, at likas na yaman ng rehiyon o daigdig at epekto nito sa pamumuhay',
          domain: 'Heograpiya at Kapaligiran',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Natataya ang konsepto ng kakapusan, pangangailangan, at kagustuhan sa konteksto ng pang-araw-araw na pagpapasya',
          domain: 'Ekonomiks / Batayang Konsepto',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Nasusuri ang kahalagahan ng kahandaan, disiplina, at kooperasyon sa pagharap sa mga hamong pangkapaligiran',
          domain: 'Kontemporaryong Isyu',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Nasusuri ang pag-usbong at ambag ng mga sinaunang kabihasnan sa Asya at daigdig',
          domain: 'Sinaunang Kabihasnan',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Nailalapat ang konsepto ng demand, suplay, at ekwilibriyo sa pamilihan sa pagsusuri ng presyo',
          domain: 'Maykroekonomiks',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Nasusuri ang mga dahilan at epekto ng globalisasyon at migrasyon sa lipunan at paggawa',
          domain: 'Globalisasyon at Paggawa',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Nasusuri ang mga dahilan, kaganapan, at epekto ng kolonyalismo, imperyalismo, at nasyonalismo',
          domain: 'Kasaysayan at Nasyonalismo',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Naipaliliwanag ang papel ng pambansang kita, implasyon, patakarang piskal, at patakarang pananalapi',
          domain: 'Makroekonomiks',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Nasusuri ang mga isyung may kaugnayan sa kasarian, pagkakapantay-pantay, at karapatang pantao',
          domain: 'Karapatan at Lipunan',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'a-1',
          title: 'Natataya ang bahaging ginagampanan ng sektor ng agrikultura, industriya, at paglilingkod sa pambansang kaunlaran',
          domain: 'Sektor ng Ekonomiya',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'b-2',
          title: 'Nasusuri ang mga ideolohiya, digmaang pandaigdig, at mga samahang pandaigdig sa pagpapanatili ng kapayapaan',
          domain: 'Kasaysayang Pandaigdig',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'AP{g}',
          codeSuffix: 'c-3',
          title: 'Naipaliliwanag ang kahalagahan ng aktibong pagkamamamayan sa pagsusulong ng mabuting pamamahala at kaunlaran',
          domain: 'Pagkamamamayan',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
  },

  esp: {
    g1_3: {
      1: [
        {
          codePrefix: 'EsP{g}PKP',
          codeSuffix: 'a-1',
          title: 'Nakikilala ang sariling kakayahan, hilig, at kahinaan at naipakikita ang tiwala sa sarili',
          domain: 'Pananagutang Pansarili',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}PKP',
          codeSuffix: 'b-2',
          title: 'Naisasagawa ang mga wastong gawi sa pangangalaga ng sariling kalusugan at kaligtasan',
          domain: 'Pangangalaga sa Sarili',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}PKP',
          codeSuffix: 'c-3',
          title: 'Naipakikita ang pagiging masunurin at pagtupad sa mga alituntunin ng tahanan at paaralan',
          domain: 'Disiplina at Pamilya',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'EsP{g}P',
          codeSuffix: 'a-1',
          title: 'Naipakikita ang pagmamahal, paggalang, at pagiging magalang sa mga magulang, guro, at nakatatanda',
          domain: 'Pakikipagkapwa',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}P',
          codeSuffix: 'b-2',
          title: 'Nakapagpapakita ng pagmamalasakit sa kapwa lalo na sa mga nangangailangan at may kapansanan',
          domain: 'Pagmamalasakit',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}P',
          codeSuffix: 'c-3',
          title: 'Nagsasabi ng totoo sa magulang, guro, at kapwa sa lahat ng pagkakataon',
          domain: 'Katapatan',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'EsP{g}PPP',
          codeSuffix: 'a-1',
          title: 'Naipakikita ang mga kaugaliang Pilipino tulad ng pagmamano, pagsagot ng po at opo, at pagtanggap sa bisita',
          domain: 'Pagmamahal sa Bansa',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}PPP',
          codeSuffix: 'b-2',
          title: 'Nakikiisa sa pagpapanatili ng kalinisan at kaayusan sa tahanan, paaralan, at pamayanan',
          domain: 'Kalinisan at Kaayusan',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}PPP',
          codeSuffix: 'c-3',
          title: 'Sumusunod sa mga batas trapiko at panuntunan para sa kaligtasan ng lahat',
          domain: 'Disiplinang Pansibiko',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'EsP{g}PD',
          codeSuffix: 'a-1',
          title: 'Naipakikita ang pasasalamat sa mga biyayang natatanggap sa araw-araw',
          domain: 'Pananalig at Pag-asa',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}PD',
          codeSuffix: 'b-2',
          title: 'Naigagalang ang paniniwala at paraan ng pagdarasal ng iba',
          domain: 'Paggalang sa Pananampalataya',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}PD',
          codeSuffix: 'c-3',
          title: 'Naipakikita ang pag-asa at positibong pananaw sa mga gawain sa paaralan',
          domain: 'Pagpapaunlad ng Pagkatao',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g4_6: {
      1: [
        {
          codePrefix: 'EsP{g}PKP',
          codeSuffix: 'a-1',
          title: 'Nakapagsusuri ng katotohanan bago gumawa ng anumang hakbangin o pagpapasya',
          domain: 'Mapanuring Pag-iisip',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}PKP',
          codeSuffix: 'b-2',
          title: 'Naipakikita ang katatagan ng loob, pagkamahinahon, at pagkabukas-isipan sa pagtanggap ng puna',
          domain: 'Katatagan ng Loob',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}PKP',
          codeSuffix: 'c-3',
          title: 'Naipakikita ang katapatan sa paggawa ng mga proyektong pampaaralan at paggalang sa pag-aari ng iba',
          domain: 'Katapatan',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'EsP{g}P',
          codeSuffix: 'a-1',
          title: 'Nakapagpapakita ng paggalang sa karapatan, ideya, at kultura ng kapwa',
          domain: 'Pakikipagkapwa',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}P',
          codeSuffix: 'b-2',
          title: 'Naipakikita ang pagdamay, pagtulong sa biktima ng sakuna, at pagtupad sa pangako o pinagkasunduan',
          domain: 'Pagmamalasakit at Pananagutan',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}P',
          codeSuffix: 'c-3',
          title: 'Nakapagpapamalas ng pagiging patas at pag-iwas sa pang-aapi o diskriminasyon',
          domain: 'Katarungan',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'EsP{g}PPP',
          codeSuffix: 'a-1',
          title: 'Napahahalagahan ang kulturang Pilipino at nakikiisa sa pagpapanatili ng kapayapaan at kalinisan',
          domain: 'Pagmamahal sa Bansa',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}PPP',
          codeSuffix: 'b-2',
          title: 'Naipakikita ang pagiging malikhain at may pagkukusa sa paggawa ng mga kapaki-pakinabang na gawain',
          domain: 'Kasipagan at Pagkukusa',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}PPP',
          codeSuffix: 'c-3',
          title: 'Naisasabuhay ang pangangalaga sa kalikasan at pag-iwas sa maling pagtatapon ng basura',
          domain: 'Pangangalaga sa Kalikasan',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'EsP{g}PD',
          codeSuffix: 'a-1',
          title: 'Napatutunayan na ang ispiritwalidad at pagpapaunlad ng pagkatao ay nagbubunga ng kabutihan sa kapwa',
          domain: 'Ispiritwalidad',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}PD',
          codeSuffix: 'b-2',
          title: 'Naipakikita ang paggalang sa buhay at sa lahat ng nilikha sa pamamagitan ng mabuting pagkilos',
          domain: 'Pagpapahalaga sa Buhay',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}PD',
          codeSuffix: 'c-3',
          title: 'Nakapagpapakita ng pag-asa at pasasalamat bilang gabay sa pagtupad ng mga pangarap',
          domain: 'Pag-asa at Pasasalamat',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g7_10: {
      1: [
        {
          codePrefix: 'EsP{g}PS',
          codeSuffix: 'a-1.1',
          title: 'Natutukoy ang mga pagbabago sa sarili, talento, hilig, at papel ng pamilya at lipunan sa kabataan',
          domain: 'Pagkilala sa Sarili',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}PS',
          codeSuffix: 'b-2.1',
          title: 'Napatutunayan na ang pagpapaunlad ng talento, isip, at kilos-loob ay nakatutulong sa pagtupad ng tungkulin',
          domain: 'Isip at Kilos-Loob',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}PS',
          codeSuffix: 'c-3.1',
          title: 'Nakabubuo ng konkretong plano para sa mapanagutang pagpapasya at pagpapaunlad ng sarili',
          domain: 'Pananagutang Pansarili',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'EsP{g}PT',
          codeSuffix: 'a-1.1',
          title: 'Nasusuri ang kahalagahan ng kalayaan, konsensya, at likas na batas moral sa tamang pagpapasya',
          domain: 'Konsensya at Kalayaan',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}PT',
          codeSuffix: 'b-2.1',
          title: 'Naipaliliwanag ang kahalagahan ng paggalang sa dignidad ng tao at maayos na pakikipagkapwa',
          domain: 'Dignidad at Pakikipagkapwa',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}PT',
          codeSuffix: 'c-3.1',
          title: 'Naisasagawa ang mga hakbang na nagpapakita ng pagmamalasakit at paglilingkod sa kapwa at pamilya',
          domain: 'Paglilingkod sa Kapwa',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'EsP{g}PB',
          codeSuffix: 'a-1.1',
          title: 'Nasusuri ang ugnayan ng pagpapahalaga, birtud, katapatan, at paggalang sa awtoridad sa araw-araw na buhay',
          domain: 'Mga Birtud at Pagpapahalaga',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}PB',
          codeSuffix: 'b-2.1',
          title: 'Naipamamalas ang kasipagan, pagpupunyagi, pagtitipid, at wastong pamamahala ng oras sa paggawa',
          domain: 'Kagalingan sa Paggawa',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}PB',
          codeSuffix: 'c-3.1',
          title: 'Nakapagpapakita ng pagmamahal sa bayan at pangangalaga sa kalikasan bilang mapanagutang mamamayan',
          domain: 'Pagmamahal sa Bayan',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'EsP{g}PK',
          codeSuffix: 'a-1.1',
          title: 'Naipaliliwanag ang kahalagahan ng mabuting pagpapasya sa pagpili ng track/kurso at personal na misyon sa buhay',
          domain: 'Personal na Misyon at Karera',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EsP{g}PK',
          codeSuffix: 'b-2.1',
          title: 'Nasusuri ang mga moral na isyu tulad ng katotohanan, integridad, at responsableng paggamit ng media',
          domain: 'Moral na Paninindigan',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EsP{g}PK',
          codeSuffix: 'c-3.1',
          title: 'Nakabubuo ng Personal Mission Statement na nakabatay sa katotohanan, dignidad, at kabutihang panlahat',
          domain: 'Pagsasabuhay',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
  },

  mapeh: {
    g1_3: {
      1: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Identify steady beat and simple rhythmic patterns through clapping, chanting, and body percussion',
          domain: 'Music (Rhythm)',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Identify lines, shapes, colors, and textures in drawings of people, plants, and everyday objects',
          domain: 'Arts (Elements of Art)',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Demonstrate body shapes, balance, and basic locomotor movements safely in space',
          domain: 'Physical Education (Body Awareness)',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Distinguish healthful from less healthful foods and practice proper handwashing and hygiene',
          domain: 'Health (Nutrition & Hygiene)',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Identify high and low pitches and sing simple melodies in tune',
          domain: 'Music (Melody)',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Create artworks showing warm and cool colors and natural textures using painting or collage',
          domain: 'Arts (Painting & Color)',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Perform non-locomotor and manipulative skills with coordination and good posture',
          domain: 'Physical Education (Movement)',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Demonstrate ways to prevent common childhood illnesses and care for the sense organs',
          domain: 'Health (Disease Prevention)',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Distinguish loud and soft dynamics and fast and slow tempo in songs',
          domain: 'Music (Dynamics & Tempo)',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Produce simple prints and patterns using found natural objects or stencils',
          domain: 'Arts (Printmaking)',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Participate in simple Philippine traditional games and rhythmic routines showing teamwork',
          domain: 'Physical Education (Games & Dance)',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Identify wise consumer practices and characteristics of a clean, safe home and school',
          domain: 'Health (Consumer & Safety)',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Perform simple songs demonstrating appropriate dynamics, tempo, and musical expression',
          domain: 'Music (Texture & Performance)',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Create a 3D craft or paper sculpture using recycled materials safely',
          domain: 'Arts (3D Crafts)',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Execute simple movement sequences with partners and groups while observing safety rules',
          domain: 'Physical Education (Rhythms)',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Practice basic home, road, and disaster safety rules and identify trusted people to ask for help',
          domain: 'Health (Injury Prevention)',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g4_6: {
      1: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Identify notes and rests and perform rhythmic patterns in 2/4, 3/4, and 4/4 time signatures',
          domain: 'Music (Rhythm & Notation)',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Appreciate cultural motifs and design logos, posters, or ethnic patterns using lines and colors',
          domain: 'Arts (Cultural & Digital Art)',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Assess regular physical activity participation based on the Philippine Physical Activity Pyramid and play target games',
          domain: 'Physical Education (Fitness & Games)',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Explain food safety, personal hygiene, and prevention of common nutritional or health issues',
          domain: 'Health (Personal & Nutrition)',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Read and sing simple melodic patterns in major and minor scales using sol-fa syllables',
          domain: 'Music (Melody)',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Paint landscapes or cultural landmarks demonstrating foreground, middle ground, and background',
          domain: 'Arts (Painting)',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Execute skills involved in invasion games (agawan base, patintero) while observing fair play',
          domain: 'Physical Education (Invasion Games)',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Describe puberty changes or environmental sanitation practices for a healthy school and community',
          domain: 'Health (Growth & Community)',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Classify Philippine and orchestral instruments by timbre and perform musical forms (AB, ABA)',
          domain: 'Music (Form & Timbre)',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Apply printmaking or photography/layout principles to convey a social or cultural message',
          domain: 'Arts (Printmaking & Design)',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Execute basic steps of Philippine folk dances with grace, rhythm, and coordination',
          domain: 'Physical Education (Folk Dance)',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Explain proper use of medicines, prevention of substance misuse, and environmental health hazards',
          domain: 'Health (Substance & Environment)',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Perform vocal or instrumental pieces observing tempo, dynamics, and harmonic texture',
          domain: 'Music (Texture & Harmony)',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Construct 3D crafts (papier-mâché, mobile, or product package) applying elements and principles of art',
          domain: 'Arts (Sculpture & Crafts)',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Demonstrate physical fitness components and first-aid/safety awareness during group activities',
          domain: 'Physical Education (Active Living)',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Demonstrate basic first aid for common injuries and evaluate reliable health information',
          domain: 'Health (First Aid & Consumer)',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g7_10: {
      1: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Analyze musical elements of Philippine regional, Southeast Asian, or 20th-century music',
          domain: 'Music',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Analyze elements and principles of art in Philippine, Asian, or Western classical artworks',
          domain: 'Arts',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Undertake physical fitness assessments and design a personal fitness or active recreation plan',
          domain: 'Physical Education',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Explain dimensions of holistic health, community health issues, or consumer health rights',
          domain: 'Health',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Perform folk songs or instrumental ensembles reflecting cultural identity and style',
          domain: 'Music',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Create an artwork inspired by regional crafts, East Asian painting, or technology-based art',
          domain: 'Arts',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Execute skills and rules in dual/team sports (badminton, basketball, volleyball) with sportsmanship',
          domain: 'Physical Education',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Analyze nutrition needs of adolescents, family health, or national health laws and policies',
          domain: 'Health',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Improvise simple rhythmic or melodic accompaniments for selected cultural or contemporary pieces',
          domain: 'Music',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Evaluate mood, idea, and technique in Romantic, South/West Asian, or Filipino media-based arts',
          domain: 'Arts',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Perform folk, social, or street/hip-hop dance routines safely while tracking heart rate',
          domain: 'Physical Education',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Discuss stress management, prevention of communicable diseases, or global health initiatives',
          domain: 'Health',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'MU{g}',
          codeSuffix: 'a-1',
          title: 'Music: Describe theatrical forms (komedya, sarswela, opera, musical play) and stage a short musical excerpt',
          domain: 'Music',
          weekLabel: 'Weeks 1–2',
        },
        {
          codePrefix: 'A{g}',
          codeSuffix: 'a-1',
          title: 'Arts: Design costumes, props, or multimedia elements for a Philippine festival or theatrical presentation',
          domain: 'Arts',
          weekLabel: 'Weeks 3–4',
        },
        {
          codePrefix: 'PE{g}',
          codeSuffix: 'a-1',
          title: 'PE: Participate in festival dance, active recreation, or cheer dance routines promoting lifelong fitness',
          domain: 'Physical Education',
          weekLabel: 'Weeks 5–6',
        },
        {
          codePrefix: 'H{g}',
          codeSuffix: 'a-1',
          title: 'Health: Explain prevention of non-communicable diseases, intentional injuries, or plan a health career pathway',
          domain: 'Health',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
  },

  epp_tle: {
    g1_3: {
      1: [
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'a-1',
          title: 'Identify personal belongings and practice organizing study materials and simple home tasks',
          domain: 'Life Skills',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'b-2',
          title: 'Recognize basic parts of a computer or digital device and practice safe screen habits',
          domain: 'Digital Literacy',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'c-3',
          title: 'Demonstrate care for potted plants and practice neatness in classroom surroundings',
          domain: 'Gardening & Care',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'a-1',
          title: 'Prepare simple no-cook nutritious snacks safely with proper handwashing and clean utensils',
          domain: 'Home Economics',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'b-2',
          title: 'Practice basic folding, sorting, and care of personal clothes and school uniforms',
          domain: 'Home Management',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'c-3',
          title: 'Create simple useful crafts from recyclable paper, cardboard, or plastic bottles',
          domain: 'Industrial Crafts',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'a-1',
          title: 'Identify needs vs. wants and practice saving small amounts from daily allowance',
          domain: 'Entrepreneurship Basics',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'b-2',
          title: 'Use basic drawing or word-typing tools safely under teacher supervision',
          domain: 'ICT Basics',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'c-3',
          title: 'Demonstrate proper watering and care of ornamental or vegetable seedlings',
          domain: 'Agriculture',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'a-1',
          title: 'Measure lengths accurately with a ruler or tape measure when creating simple paper or craft projects',
          domain: 'Measurement & Crafts',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'b-2',
          title: 'Practice safety rules when using scissors, glue, and basic classroom tools',
          domain: 'Workshop Safety',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EPP{g}',
          codeSuffix: 'c-3',
          title: 'Present a simple handmade project and explain how it helps at home or school',
          domain: 'Project Presentation',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g4_6: {
      1: [
        {
          codePrefix: 'EPP{g}IE',
          codeSuffix: 'a-1',
          title: 'Naipaliliwanag ang mga katangian ng matagumpay na entrepreneur at mga produktong mabibili sa komunidad',
          domain: 'Entrepreneurship & ICT',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EPP{g}IE',
          codeSuffix: 'b-2',
          title: 'Nagagamit ang word processor, spreadsheet, at presentation tools sa paggawa ng simpleng dokumento at talaan',
          domain: 'ICT Productivity',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EPP{g}IE',
          codeSuffix: 'c-3',
          title: 'Naisasabuhay ang ligtas at responsableng paggamit ng internet, email, at digital files',
          domain: 'Digital Citizenship',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'EPP{g}AG',
          codeSuffix: 'a-1',
          title: 'Natatalakay ang kahalagahan ng pagtatanim ng halamang gulay, ornamental, o punongkahoy',
          domain: 'Agriculture',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EPP{g}AG',
          codeSuffix: 'b-2',
          title: 'Naisasagawa ang wastong paghahanda ng taniman, pagpupunla, pagdidilig, at paggawa ng organikong pataba',
          domain: 'Plant Propagation & Care',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EPP{g}AG',
          codeSuffix: 'c-3',
          title: 'Naisasagawa ang masistemang pangangalaga ng alagang hayop o isda at pagtatala ng kita',
          domain: 'Animal Raising & Marketing',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'EPP{g}HE',
          codeSuffix: 'a-1',
          title: 'Naisasagawa ang maayos na pangangalaga ng sarili, paglilinis ng tahanan, at paglalaba o pamamalantsa',
          domain: 'Home Economics',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EPP{g}HE',
          codeSuffix: 'b-2',
          title: 'Nakapaghahanda ng masustansya, ligtas, at abot-kayang pagkain para sa pamilya',
          domain: 'Food Preparation',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EPP{g}HE',
          codeSuffix: 'c-3',
          title: 'Nakabubuo ng kapaki-pakinabang na proyekto sa pananahi o food preservation na may wastong pagtataya ng gastos',
          domain: 'Sewing & Preservation',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'EPP{g}IA',
          codeSuffix: 'a-1',
          title: 'Natutukoy ang mga pangunahing kasangkapan at materyales sa gawaing kahoy, metal, kawayan, at elektrisidad',
          domain: 'Industrial Arts',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'EPP{g}IA',
          codeSuffix: 'b-2',
          title: 'Naisasagawa ang pagguhit ng disenyo (basic sketching/orthographic) at pagsunod sa mga panuntunang pangkaligtasan',
          domain: 'Technical Drawing & Safety',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'EPP{g}IA',
          codeSuffix: 'c-3',
          title: 'Nakabubuo ng proyektong yari sa kahoy, kawayan, o simpleng electrical gadget at natataya ang kalidad nito',
          domain: 'Project Fabrication',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
    g7_10: {
      1: [
        {
          codePrefix: 'TLE{g}ICT',
          codeSuffix: 'a-1',
          title: 'Identify tools, equipment, and OHS safety procedures in ICT, Home Economics, Agri-Fishery, or Industrial Arts',
          domain: 'Tools & OHS Safety',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'TLE{g}ICT',
          codeSuffix: 'b-2',
          title: 'Perform accurate mensuration, calculation, and technical interpretation of plans/specifications',
          domain: 'Mensuration & Calculation',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'TLE{g}ENT',
          codeSuffix: 'c-3',
          title: 'Develop a personal entrepreneurial competency profile and identify market opportunities in the community',
          domain: 'Entrepreneurship (PECs)',
          weekLabel: 'Weeks 7–8',
        },
      ],
      2: [
        {
          codePrefix: 'TLE{g}HE',
          codeSuffix: 'a-1',
          title: 'Select, prepare, and sanitize kitchen, dressmaking, or workshop tools according to standard operating procedures',
          domain: 'Preparation & Sanitation',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'TLE{g}HE',
          codeSuffix: 'b-2',
          title: 'Execute core production procedures (cookery/baking, garment construction, or digital document design)',
          domain: 'Core Production Skills',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'TLE{g}HE',
          codeSuffix: 'c-3',
          title: 'Evaluate finished products against quality rubrics and compute unit cost and selling price',
          domain: 'Quality Control & Costing',
          weekLabel: 'Weeks 7–8',
        },
      ],
      3: [
        {
          codePrefix: 'TLE{g}IA',
          codeSuffix: 'a-1',
          title: 'Interpret technical drawings, wiring diagrams, or layout plans accurately using standard symbols',
          domain: 'Technical Plans & Layouts',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'TLE{g}IA',
          codeSuffix: 'b-2',
          title: 'Perform preventive maintenance, troubleshooting, and safe storage of tools and equipment',
          domain: 'Maintenance & Care',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'TLE{g}IA',
          codeSuffix: 'c-3',
          title: 'Observe workplace 5S, waste segregation, and environmental sustainability practices',
          domain: 'Workplace 5S & Sustainability',
          weekLabel: 'Weeks 7–8',
        },
      ],
      4: [
        {
          codePrefix: 'TLE{g}AG',
          codeSuffix: 'a-1',
          title: 'Apply proper packaging, labeling, and food/product safety standards to marketable outputs',
          domain: 'Packaging & Presentation',
          weekLabel: 'Weeks 1–3',
        },
        {
          codePrefix: 'TLE{g}ENT',
          codeSuffix: 'b-2',
          title: 'Prepare a simple business/project plan covering costing, target market, and promotional strategy',
          domain: 'Business Planning',
          weekLabel: 'Weeks 4–6',
        },
        {
          codePrefix: 'TLE{g}ENT',
          codeSuffix: 'c-3',
          title: 'Present and defend a culminating TLE product or service portfolio demonstrating employability skills',
          domain: 'Culminating Portfolio',
          weekLabel: 'Weeks 7–8',
        },
      ],
    },
  },
};

function buildGenericStarterMelcs(
  grade: number,
  subject: string,
  quarter: Quarter,
): MelcPresetItem[] {
  const cleanSubject = subject.trim() || 'Subject';
  const prefixRaw = cleanSubject
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4);
  const prefix = prefixRaw || 'MELC';

  return [
    {
      code: `${prefix}${grade}-Q${quarter}-01`,
      title: `Explain foundational concepts and key vocabulary for ${cleanSubject} Quarter ${quarter}`,
      domain: 'Core Concepts',
      weekLabel: 'Weeks 1–2',
    },
    {
      code: `${prefix}${grade}-Q${quarter}-02`,
      title: `Demonstrate guided skills and problem-solving procedures in ${cleanSubject}`,
      domain: 'Guided Practice',
      weekLabel: 'Weeks 3–4',
    },
    {
      code: `${prefix}${grade}-Q${quarter}-03`,
      title: `Analyze real-world examples and apply ${cleanSubject} principles accurately`,
      domain: 'Application & Analysis',
      weekLabel: 'Weeks 5–6',
    },
    {
      code: `${prefix}${grade}-Q${quarter}-04`,
      title: `Produce a culminating Quarter ${quarter} performance output demonstrating mastery of ${cleanSubject} competencies`,
      domain: 'Performance Task',
      weekLabel: 'Weeks 7–8',
    },
  ];
}

/**
 * Returns 3–4 offline DepEd-aligned starter MELCs for the given grade level,
 * subject, and quarter, with grade- and quarter-adapted codes.
 * Falls back to a structured generic starter set for custom subjects.
 */
export function getStarterMelcsForClass(
  gradeLevel: number,
  subject: string,
  quarter: Quarter,
): MelcPresetItem[] {
  const grade = clampGrade(gradeLevel);
  const subjectKey = normalizeSubjectKey(subject);
  if (!subjectKey) {
    return buildGenericStarterMelcs(grade, subject, quarter);
  }

  const band = getGradeBand(grade);
  const roman = QUARTER_ROMAN[quarter];
  const templates = MELCS_BANK[subjectKey][band][quarter];

  return templates.map((item) => ({
    code: `${item.codePrefix.replace('{g}', String(grade))}-${roman}${item.codeSuffix}`,
    title: item.title,
    domain: item.domain,
    weekLabel: item.weekLabel,
  }));
}

/**
 * Parses bulk-pasted MELCs text into structured competency items.
 *
 * Supported line formats:
 * 1. Pipe-delimited: `CODE | Description | Week | Domain` (2 to 4 columns)
 * 2. Tab-separated: `CODE\tDescription\tWeek\tDomain` (2 to 4 columns)
 * 3. Dash-separated: `CODE - Description` (where CODE is a compact token without spaces)
 * 4. Plain 1-per-line descriptions (auto-generates codes like `MELC-Q1-01`)
 */
export function parseBulkMelcsText(
  rawText: string,
  quarter: Quarter,
): MelcPresetItem[] {
  const lines = rawText.split(/\r?\n/);
  const results: MelcPresetItem[] = [];
  let autoCounter = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // 1. Pipe-delimited: CODE | Description | Week | Domain
    if (line.includes('|')) {
      const parts = line.split('|').map((part) => part.trim());
      const first = parts[0] ?? '';
      const second = parts[1] ?? '';
      const third = parts[2] ?? '';
      const fourth = parts[3] ?? '';

      if (second) {
        const code =
          first ||
          `MELC-Q${quarter}-${String(++autoCounter).padStart(2, '0')}`;
        results.push({
          code,
          title: second,
          weekLabel: third,
          domain: fourth,
        });
        continue;
      }
      if (first) {
        results.push({
          code: `MELC-Q${quarter}-${String(++autoCounter).padStart(2, '0')}`,
          title: first,
          weekLabel: '',
          domain: '',
        });
        continue;
      }
      continue;
    }

    // 2. Tab-separated: CODE \t Description \t Week \t Domain
    if (line.includes('\t')) {
      const parts = line.split('\t').map((part) => part.trim());
      const first = parts[0] ?? '';
      const second = parts[1] ?? '';
      const third = parts[2] ?? '';
      const fourth = parts[3] ?? '';

      if (second) {
        const code =
          first ||
          `MELC-Q${quarter}-${String(++autoCounter).padStart(2, '0')}`;
        results.push({
          code,
          title: second,
          weekLabel: third,
          domain: fourth,
        });
        continue;
      }
      if (first) {
        results.push({
          code: `MELC-Q${quarter}-${String(++autoCounter).padStart(2, '0')}`,
          title: first,
          weekLabel: '',
          domain: '',
        });
        continue;
      }
      continue;
    }

    // 3. Dash-separated: CODE - Description (or en-dash / em-dash)
    const dashMatch = line.match(/^([A-Za-z0-9][A-Za-z0-9_./-]{1,28})\s+[-–—]\s+(.+)$/);
    if (dashMatch) {
      const code = dashMatch[1].trim();
      const title = dashMatch[2].trim();
      if (title) {
        results.push({
          code,
          title,
          weekLabel: '',
          domain: '',
        });
        continue;
      }
    }

    // 4. Plain 1-per-line description (strip optional leading bullet/list marker)
    const cleanedTitle = line
      .replace(/^[-*•]\s+/, '')
      .replace(/^\d+[.)]\s+/, '')
      .trim();

    if (!cleanedTitle) continue;

    autoCounter += 1;
    results.push({
      code: `MELC-Q${quarter}-${String(autoCounter).padStart(2, '0')}`,
      title: cleanedTitle,
      weekLabel: '',
      domain: '',
    });
  }

  return results;
}
