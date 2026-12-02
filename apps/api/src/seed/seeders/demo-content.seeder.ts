import { type OptionKey } from "@repo/types";
import { type Seeder } from "../seeder.js";

type Q = {
  topic: string;
  text: string;
  options: string[];
  correct: OptionKey;
  explanation: string;
  difficulty: "easy" | "medium" | "hard";
  language?: "en" | "hi";
};

const SYLLABUS = [
  {
    slug: "data-structures",
    name: "Data Structures",
    nameHi: "डेटा संरचना",
    topics: [
      ["stacks-queues", "Stacks & Queues", "स्टैक और क्यू"],
      ["trees", "Trees", "ट्री"],
    ],
  },
  {
    slug: "dbms",
    name: "Database Management",
    nameHi: "डेटाबेस प्रबंधन",
    topics: [
      ["sql", "SQL", "एसक्यूएल"],
      ["normalization", "Normalization", "नॉर्मलाइज़ेशन"],
    ],
  },
  {
    slug: "networks",
    name: "Computer Networks",
    nameHi: "कंप्यूटर नेटवर्क",
    topics: [["osi-tcpip", "OSI & TCP/IP", "ओएसआई और टीसीपी/आईपी"]],
  },
] as const;

/** Original practice questions written for this demo (not from any exam paper). */
const QUESTIONS: Q[] = [
  {
    topic: "stacks-queues",
    text: "Which data structure removes elements in the same order they were added?",
    options: ["Stack", "Queue", "Binary tree", "Heap"],
    correct: "B",
    explanation: "A queue is First-In-First-Out (FIFO).",
    difficulty: "easy",
  },
  {
    topic: "stacks-queues",
    text: "Evaluating a postfix expression is most naturally done with a:",
    options: ["Queue", "Stack", "Linked list only", "Hash table"],
    correct: "B",
    explanation: "Operands are pushed; an operator pops two operands and pushes the result.",
    difficulty: "easy",
  },
  {
    topic: "stacks-queues",
    text: "What is the worst-case time to push onto a stack backed by a dynamic array (amortised)?",
    options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
    correct: "A",
    explanation: "Occasional resizing is O(n) but amortised over n pushes it is O(1).",
    difficulty: "medium",
  },
  {
    topic: "trees",
    text: "The in-order traversal of a binary search tree visits keys in:",
    options: ["Random order", "Descending order", "Ascending order", "Level order"],
    correct: "C",
    explanation: "Left subtree, node, right subtree gives sorted (ascending) order in a BST.",
    difficulty: "easy",
  },
  {
    topic: "trees",
    text: "Maximum number of nodes in a binary tree of height h (root at height 0) is:",
    options: ["2^h", "2^(h+1) − 1", "2h + 1", "h^2"],
    correct: "B",
    explanation: "Levels 0..h hold 1 + 2 + … + 2^h = 2^(h+1) − 1 nodes.",
    difficulty: "medium",
  },
  {
    topic: "sql",
    text: "Which SQL clause filters groups after aggregation?",
    options: ["WHERE", "ORDER BY", "HAVING", "LIMIT"],
    correct: "C",
    explanation: "WHERE filters rows before grouping; HAVING filters groups after aggregation.",
    difficulty: "easy",
  },
  {
    topic: "sql",
    text: "Which join returns all rows from the left table even when there is no match on the right?",
    options: ["INNER JOIN", "LEFT OUTER JOIN", "CROSS JOIN", "SELF JOIN"],
    correct: "B",
    explanation: "A LEFT (OUTER) JOIN keeps unmatched left rows, filling right columns with NULL.",
    difficulty: "easy",
  },
  {
    topic: "normalization",
    text: "A relation is in 2NF if it is in 1NF and has no:",
    options: [
      "Transitive dependency",
      "Partial dependency on a candidate key",
      "Multivalued dependency",
      "Null values",
    ],
    correct: "B",
    explanation:
      "2NF removes partial dependencies of non-prime attributes on part of a composite key.",
    difficulty: "medium",
  },
  {
    topic: "normalization",
    text: "BCNF requires that for every non-trivial FD X → Y:",
    options: [
      "Y is a prime attribute",
      "X is a superkey",
      "X is a single attribute",
      "Y is atomic",
    ],
    correct: "B",
    explanation:
      "In BCNF the determinant of every non-trivial functional dependency is a superkey.",
    difficulty: "hard",
  },
  {
    topic: "osi-tcpip",
    text: "At which OSI layer do routers mainly operate?",
    options: ["Data link", "Network", "Transport", "Session"],
    correct: "B",
    explanation: "Routers forward packets using network-layer (IP) addresses.",
    difficulty: "easy",
  },
  {
    topic: "osi-tcpip",
    text: "Which protocol provides reliable, ordered delivery of a byte stream?",
    options: ["UDP", "IP", "TCP", "ICMP"],
    correct: "C",
    explanation: "TCP adds sequencing, acknowledgements and retransmission on top of IP.",
    difficulty: "easy",
  },
  {
    topic: "osi-tcpip",
    text: "स्विच मुख्य रूप से ओएसआई मॉडल की किस परत पर काम करता है?",
    options: ["भौतिक परत", "डेटा लिंक परत", "नेटवर्क परत", "अनुप्रयोग परत"],
    correct: "B",
    explanation: "स्विच MAC पते के आधार पर फ्रेम आगे भेजता है, जो डेटा लिंक परत का काम है।",
    difficulty: "easy",
    language: "hi",
  },
];

/**
 * Sample syllabus, questions, two tests (one free, one premium) and notes
 * for the RPSC Programmer exam, so the student and admin UIs have something
 * to show in development. Runs once; never in production.
 */
export const demoContentSeeder: Seeder = {
  name: "demo-content",
  once: true,
  async run({ prisma, log }) {
    if (process.env.NODE_ENV === "production") {
      log("skipped in production");
      return;
    }
    const exam = await prisma.exam.findUnique({ where: { slug: "rpsc-programmer" } });
    if (!exam) throw new Error("Run the exams seeder first");
    const live = { status: "published" as const, publishedAt: new Date() };

    const topics = new Map<string, { id: string; subjectId: string }>();
    for (const [i, s] of SYLLABUS.entries()) {
      const subject = await prisma.subject.upsert({
        where: { examId_slug: { examId: exam.id, slug: s.slug } },
        create: { examId: exam.id, slug: s.slug, name: s.name, nameHi: s.nameHi, sortOrder: i },
        update: {},
      });
      for (const [j, [slug, name, nameHi]] of s.topics.entries()) {
        const topic = await prisma.topic.upsert({
          where: { subjectId_slug: { subjectId: subject.id, slug } },
          create: { subjectId: subject.id, slug, name, nameHi, sortOrder: j },
          update: {},
        });
        topics.set(slug, { id: topic.id, subjectId: subject.id });
      }
    }

    const questionIds: string[] = [];
    for (const q of QUESTIONS) {
      const t = topics.get(q.topic)!;
      const created = await prisma.question.create({
        data: {
          examId: exam.id,
          subjectId: t.subjectId,
          topicId: t.id,
          language: q.language ?? "en",
          text: q.text,
          options: q.options.map((text, i) => ({ key: "ABCDE"[i], text })),
          correctOption: q.correct,
          explanation: q.explanation,
          difficulty: q.difficulty,
          source: "Demo",
          ...live,
        },
      });
      questionIds.push(created.id);
    }

    const free = await prisma.test.create({
      data: {
        examId: exam.id,
        title: "Free Mock Test 1",
        description: "8 questions · 10 minutes · −0.33 per wrong answer",
        durationMin: 10,
        marksPerQuestion: 1,
        negativeMarks: 0.33,
        isFree: true,
        ...live,
      },
    });
    await prisma.testQuestion.createMany({
      data: questionIds
        .slice(0, 8)
        .map((questionId, i) => ({ testId: free.id, questionId, position: i + 1 })),
    });
    const premium = await prisma.test.create({
      data: {
        examId: exam.id,
        title: "Premium Mock Test 1",
        description: "Full-length practice (premium)",
        durationMin: 15,
        marksPerQuestion: 2,
        negativeMarks: 0.66,
        isFree: false,
        ...live,
      },
    });
    await prisma.testQuestion.createMany({
      data: questionIds
        .slice(4)
        .map((questionId, i) => ({ testId: premium.id, questionId, position: i + 1 })),
    });

    const ds = topics.get("stacks-queues")!;
    await prisma.note.createMany({
      data: [
        {
          examId: exam.id,
          subjectId: ds.subjectId,
          topicId: ds.id,
          title: "Stacks and Queues — the essentials",
          language: "en",
          isFree: true,
          ...live,
          bodyHtml:
            '<h2>Stack (LIFO)</h2><p>Last-In-First-Out. Operations: <strong>push</strong>, <strong>pop</strong>, <strong>peek</strong> — all O(1).</p><ul><li>Function calls (call stack)</li><li>Undo in editors</li><li>Postfix evaluation</li></ul><h2>Queue (FIFO)</h2><p>First-In-First-Out. Operations: <strong>enqueue</strong>, <strong>dequeue</strong>.</p><pre><code class="language-c">front = (front + 1) % SIZE; // circular queue</code></pre>',
        },
        {
          examId: exam.id,
          subjectId: ds.subjectId,
          topicId: ds.id,
          title: "स्टैक और क्यू — मूल बातें",
          language: "hi",
          isFree: true,
          ...live,
          bodyHtml:
            "<h2>स्टैक (LIFO)</h2><p>जो तत्व सबसे बाद में जोड़ा जाता है, वह सबसे पहले निकलता है।</p><h2>क्यू (FIFO)</h2><p>जो तत्व सबसे पहले जोड़ा जाता है, वह सबसे पहले निकलता है।</p>",
        },
        {
          examId: exam.id,
          subjectId: topics.get("normalization")!.subjectId,
          topicId: topics.get("normalization")!.id,
          title: "Normal forms with worked examples",
          language: "en",
          isFree: false,
          ...live,
          bodyHtml:
            "<h2>1NF → BCNF</h2><p>Premium walkthrough of normal forms with decomposition examples.</p>",
        },
      ],
    });
    log(`${SYLLABUS.length} subjects, ${QUESTIONS.length} questions, 2 tests, 3 notes`);
  },
};
