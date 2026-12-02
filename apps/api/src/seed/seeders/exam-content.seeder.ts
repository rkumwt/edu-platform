import { type ExamFaq, type ExamPatternRow } from "@repo/types";
import { type Seeder } from "../seeder.js";

/**
 * Starter copy for the public exam pages. Runs once and only fills exams
 * that have no summary yet; after that admins edit it (Content → Exams).
 * The pattern rows are deliberately general: the page tells visitors to
 * check the official notification for exact numbers.
 */
const common: ExamPatternRow[] = [
  {
    label: "Question type",
    labelHi: "प्रश्न का प्रकार",
    value: "Objective, multiple choice",
    valueHi: "वस्तुनिष्ठ, बहुविकल्पीय",
  },
  {
    label: "Negative marking",
    labelHi: "नकारात्मक अंकन",
    value: "Yes, one-third of the marks for each wrong answer",
    valueHi: "हाँ, प्रत्येक गलत उत्तर पर एक-तिहाई अंक कटते हैं",
  },
  {
    label: "Medium",
    labelHi: "माध्यम",
    value: "Hindi and English",
    valueHi: "हिंदी और अंग्रेज़ी",
  },
];

const faqs = (exam: string, examHi: string, body: string, bodyHi: string): ExamFaq[] => [
  {
    q: `Who conducts the ${exam} exam?`,
    qHi: `${examHi} परीक्षा कौन आयोजित करता है?`,
    a: body,
    aHi: bodyHi,
  },
  {
    q: "Is there negative marking?",
    qHi: "क्या नकारात्मक अंकन है?",
    a: "Yes. Our mock tests use the same one-third deduction per wrong answer, so your practice score is realistic.",
    aHi: "हाँ। हमारे मॉक टेस्ट में भी हर गलत उत्तर पर एक-तिहाई अंक कटते हैं, ताकि आपका अभ्यास स्कोर वास्तविक रहे।",
  },
  {
    q: "Are the mock tests available in Hindi?",
    qHi: "क्या मॉक टेस्ट हिंदी में उपलब्ध हैं?",
    a: "Yes. Every question and explanation is available in Hindi and English; switch any time.",
    aHi: "हाँ। हर प्रश्न और व्याख्या हिंदी और अंग्रेज़ी दोनों में है; कभी भी भाषा बदलें।",
  },
  {
    q: "How is my rank calculated?",
    qHi: "मेरी रैंक कैसे तय होती है?",
    a: "Your first attempt at each test is ranked against every other student's first attempt, state-wide. Weekly, monthly and all-time leaderboards add up your percentage scores.",
    aHi: "हर टेस्ट का आपका पहला प्रयास राज्य भर के अन्य विद्यार्थियों के पहले प्रयास से तुलना करके रैंक होता है। साप्ताहिक, मासिक और सर्वकालिक लीडरबोर्ड आपके प्रतिशत स्कोर जोड़ते हैं।",
  },
  {
    q: "Can I start for free?",
    qHi: "क्या मैं मुफ़्त में शुरू कर सकता/सकती हूँ?",
    a: "Yes. Free mock tests and notes are open to everyone with a free account; a plan unlocks the full test series and premium notes.",
    aHi: "हाँ। मुफ़्त खाते से मुफ़्त मॉक टेस्ट और नोट्स उपलब्ध हैं; प्लान लेने पर पूरी टेस्ट सीरीज़ और प्रीमियम नोट्स खुल जाते हैं।",
  },
];

const CONTENT: Record<
  string,
  { summary: string; summaryHi: string; pattern: ExamPatternRow[]; faqs: ExamFaq[] }
> = {
  "rpsc-programmer": {
    summary:
      "Prepare for the Rajasthan Public Service Commission's Programmer recruitment with topic-wise notes, timed mock tests with negative marking and state-wide ranks.",
    summaryHi:
      "राजस्थान लोक सेवा आयोग की प्रोग्रामर भर्ती की तैयारी करें: विषयवार नोट्स, नकारात्मक अंकन वाले समयबद्ध मॉक टेस्ट और राज्य स्तरीय रैंक।",
    pattern: [
      {
        label: "Conducted by",
        labelHi: "आयोजक",
        value: "Rajasthan Public Service Commission (RPSC)",
        valueHi: "राजस्थान लोक सेवा आयोग (RPSC)",
      },
      ...common,
    ],
    faqs: faqs(
      "RPSC Programmer",
      "आरपीएससी प्रोग्रामर",
      "The Rajasthan Public Service Commission (RPSC), Ajmer.",
      "राजस्थान लोक सेवा आयोग (RPSC), अजमेर।",
    ),
  },
  "rpsc-acp": {
    summary:
      "Practise for the Assistant Computer Programmer exam with bilingual notes on programming, databases, networks and operating systems, plus full-length mock tests.",
    summaryHi:
      "सहायक कंप्यूटर प्रोग्रामर परीक्षा का अभ्यास करें: प्रोग्रामिंग, डेटाबेस, नेटवर्क और ऑपरेटिंग सिस्टम पर द्विभाषी नोट्स और पूर्ण मॉक टेस्ट।",
    pattern: [
      {
        label: "Conducted by",
        labelHi: "आयोजक",
        value: "Rajasthan Public Service Commission (RPSC)",
        valueHi: "राजस्थान लोक सेवा आयोग (RPSC)",
      },
      ...common,
    ],
    faqs: faqs(
      "Assistant Computer Programmer",
      "सहायक कंप्यूटर प्रोग्रामर",
      "The Rajasthan Public Service Commission (RPSC), Ajmer.",
      "राजस्थान लोक सेवा आयोग (RPSC), अजमेर।",
    ),
  },
  "doit-informatics-assistant": {
    summary:
      "Get ready for the Informatics Assistant recruitment for Rajasthan's Department of Information Technology & Communication (DoIT&C) with notes, practice tests and ranks.",
    summaryHi:
      "राजस्थान सूचना प्रौद्योगिकी एवं संचार विभाग (DoIT&C) की सूचना सहायक भर्ती की तैयारी: नोट्स, अभ्यास टेस्ट और रैंक।",
    pattern: [
      {
        label: "Department",
        labelHi: "विभाग",
        value: "Information Technology & Communication (DoIT&C), Rajasthan",
        valueHi: "सूचना प्रौद्योगिकी एवं संचार विभाग (DoIT&C), राजस्थान",
      },
      ...common,
    ],
    faqs: faqs(
      "Informatics Assistant",
      "सूचना सहायक",
      "Recruitment is conducted by the Rajasthan Staff Selection Board (RSMSSB) for DoIT&C. Always confirm in the latest official notification.",
      "भर्ती राजस्थान कर्मचारी चयन बोर्ड (RSMSSB) द्वारा DoIT&C के लिए आयोजित की जाती है। नवीनतम आधिकारिक अधिसूचना अवश्य देखें।",
    ),
  },
};

export const examContentSeeder: Seeder = {
  name: "exam-content",
  once: true,
  async run({ prisma, log }) {
    let n = 0;
    for (const [slug, c] of Object.entries(CONTENT)) {
      const r = await prisma.exam.updateMany({ where: { slug, summary: null }, data: c });
      n += r.count;
    }
    log(`exam page content added to ${n} exams`);
  },
};
