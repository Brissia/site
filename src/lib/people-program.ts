/**
 * Reads the People page (src/content/people*.mdx) as a structured program, so the page can be
 * interactive while the text stays in the MDX file, written as plain Markdown.
 *
 * Expected shape of the body, in this order:
 *   ## Program title            then a **bold tagline** and the intro paragraph(s)
 *   ## What the program covers  then a paragraph and one ### per session, each with a list
 *   ## Who it is for            then a lead line ("This program is for you if:") and a list
 *   ## Frequently asked         then one ### per question, with its answer below
 *
 * If the body does not match, parseProgram returns null and the page falls back to plain MDX.
 */

export interface ProgramSession {
  /** "Sesión 1" / "Session 1" */
  label: string;
  /** "Propósito y autoconocimiento" */
  name: string;
  points: string[];
}

export interface Program {
  title: string;
  tagline: string;
  intro: string[];
  programTitle: string;
  programIntro: string;
  sessions: ProgramSession[];
  audienceTitle: string;
  audienceLead: string;
  audience: string[];
  faqTitle: string;
  faq: { question: string; answer: string[] }[];
}

const clean = (text: string) => text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*(.+?)\*/g, "$1").trim();

function split(body: string, level: "##" | "###") {
  const re = new RegExp(`^${level} (.+)$`, "gm");
  const parts: { heading: string; content: string }[] = [];
  const matches = [...body.matchAll(re)];
  matches.forEach((match, i) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : body.length;
    parts.push({ heading: clean(match[1]), content: body.slice(start, end).trim() });
  });
  return parts;
}

const bullets = (text: string) =>
  text
    .split("\n")
    .filter((line) => /^\s*[-*] /.test(line))
    .map((line) => clean(line.replace(/^\s*[-*] /, "")));

const paragraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block && !block.startsWith("#") && !/^[-*] /.test(block))
    .map(clean);

export function parseProgram(body: string): Program | null {
  const sections = split(body, "##");
  if (sections.length < 4) return null;
  const [intro, program, audience, faq] = sections;

  const introParas = paragraphs(intro.content);
  const sessions = split(program.content, "###").map(({ heading, content }) => {
    const colon = heading.indexOf(":");
    return {
      label: colon > 0 ? heading.slice(0, colon).trim() : heading,
      name: colon > 0 ? heading.slice(colon + 1).trim() : "",
      points: bullets(content),
    };
  });
  const audienceList = bullets(audience.content);
  const faqItems = split(faq.content, "###").map(({ heading, content }) => ({ question: heading, answer: paragraphs(content) }));

  if (introParas.length === 0 || sessions.length === 0 || audienceList.length === 0) return null;

  return {
    title: intro.heading,
    tagline: introParas[0],
    intro: introParas.slice(1),
    programTitle: program.heading,
    programIntro: paragraphs(program.content.split(/^### /m)[0])[0] ?? "",
    sessions,
    audienceTitle: audience.heading,
    audienceLead: paragraphs(audience.content)[0] ?? "",
    audience: audienceList,
    faqTitle: faq.heading,
    faq: faqItems,
  };
}
