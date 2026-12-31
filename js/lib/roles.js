// The six kinds of job this site is sent to.
//
// Share a link that opens the page already marked up for one of them:
//   https://somanatz.github.io/?for=data-engineer
//
// To edit: `pitch` is the one-liner, `proof` is the evidence list, and each `href`
// points at the section that backs it up. In index.html, data-m="..." lists the role
// keys that a phrase should be underlined for.

export const ROLES = [
  {
    slug: 'data-analyst',
    key: 'analyst',
    name: 'Data analyst',
    phrase: 'a data analyst role',
    pitch: 'I clean the data first, then tell you what it says.',
    proof: [
      { text: 'StarAgile internship: business data in Python, R and SQL, reported in Tableau and Power BI.', href: '#staragile' },
      { text: 'AI Finance: five linked tables merged into 8,000 rows to predict overspending.', href: '#ai-finance' },
      { text: 'AI text detector: 487,235 texts split, modelled and scored, with the errors counted on both sides.', href: '#tin-detector' },
      { text: 'Certified Data Scientist (StarAgile) and Applied Data Science Lab (WorldQuant University).', href: '#credits' },
    ],
  },
  {
    slug: 'data-engineer',
    key: 'engineer',
    name: 'Data engineer',
    phrase: 'a data engineer role',
    pitch: 'I collect, join and clean data so the next step can trust it.',
    proof: [
      { text: 'SHL Recommender: 44 catalogue pages scraped into one clean table of 518 assessments.', href: '#shl' },
      { text: 'AI Finance: five sources joined, ratios engineered, and reports run as background jobs.', href: '#ai-finance' },
      { text: 'StarAgile: Apache Spark on large datasets, and SQL tuning that made processing 20% faster.', href: '#staragile' },
      { text: 'Article pipeline: fetch each URL, extract the text, score it, write the results to Excel.', href: '#more-work' },
    ],
  },
  {
    slug: 'ai-data-auditor',
    key: 'auditor',
    name: 'AI data auditor',
    phrase: 'an AI data auditor role',
    pitch: 'I read the guideline, then I read every row.',
    proof: [
      { text: 'Shift: recorded work judged against written criteria, at 95%+ accuracy.', href: '#shift' },
      { text: 'Eleven months of annotation and evaluation for five AI data companies.', href: '#annotation' },
      { text: 'AI Finance, looked at again: the training label turned out to be a rule the model could relearn. I say so on the page.', href: '#ai-finance' },
      { text: 'T-Machine: dataset cleaning, annotation checks and consistency reviews for computer vision.', href: '#t-machine' },
    ],
  },
  {
    slug: 'ai-developer',
    key: 'developer',
    name: 'AI developer',
    phrase: 'an AI developer role',
    pitch: 'I put language and vision models inside apps people can open.',
    proof: [
      { text: 'Quizify: Gemini writes the quiz, Django and Streamlit serve it.', href: '#quizify' },
      { text: 'SHL Recommender: sentence embeddings behind a FastAPI endpoint.', href: '#shl' },
      { text: 'FaceLock: face verification running as its own service behind a Django login.', href: '#facelock' },
      { text: 'StepWise: a school platform in Django and Next.js, with Gemini writing quizzes, summaries and report cards.', href: '#tin-stepwise' },
      { text: 'T-Machine: models for financial analytics, gaze tracking and chat assistants.', href: '#t-machine' },
    ],
  },
  {
    slug: 'ai-tester',
    key: 'tester',
    name: 'AI tester',
    phrase: 'an AI testing role',
    pitch: 'I look for where the model is wrong, and write it down so someone can fix it.',
    proof: [
      { text: 'Soul AI: model answers scored for accuracy, relevance, consistency and following instructions.', href: '#soul-ai' },
      { text: 'Shift: unclear cases and restricted content caught in high-volume queues.', href: '#shift' },
      { text: 'AI text detector: 95% accurate, and I report what the other 5% looks like.', href: '#tin-detector' },
      { text: 'Try it yourself: review a model\u2019s answer, then compare notes with mine.', href: '#review' },
    ],
  },
  {
    slug: 'cyber-security',
    key: 'security',
    name: 'Cyber security',
    phrase: 'a cyber security role',
    pitch: 'I\u2019m moving towards security. Here is what I already bring, and how I\u2019d close the gap.',
    proof: [
      { text: 'FaceLock: a login that checks a face or a password, limits failed tries, and opens only above a set match score.', href: '#facelock' },
      { text: 'Policy review: deciding case by case whether something breaks a rule, and recording why. Alert triage needs the same habit.', href: '#shift' },
      { text: 'Risk work: fraud detection and risk assessment models at T-Machine.', href: '#t-machine' },
      { text: 'Hardware and signals: a diploma, a degree and an internship in electronics and embedded systems.', href: '#takeoff' },
      { text: 'Fast learner: five companies\u2019 rulebooks in eleven months, then 95%+ accuracy in the next job.', href: '#annotation' },
    ],
    next: 'Next on my list: network traffic basics, log triage in a SIEM, and the OWASP Top 10 for LLM applications, where testing AI and security meet.',
  },
];

const normal = (s) => s.trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z-]/g, '');

export function roleFromSearch(search) {
  const wanted = normal(new URLSearchParams(search).get('for') ?? '');
  return ROLES.find((r) => r.slug === wanted) ?? null;
}

export function searchForRole(search, role) {
  const params = new URLSearchParams(search);
  params.delete('for');
  if (role) params.append('for', role.slug);
  const out = params.toString();
  return out && `?${out}`;
}
