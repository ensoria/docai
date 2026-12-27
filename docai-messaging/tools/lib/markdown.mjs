import { diagnostic } from "./diagnostics.mjs";
import { hasPipeRowBoundaries } from "./tables.mjs";

function sourceDocument(input) {
  if (typeof input === "string") return { text: input, file: "<input>" };
  return { text: input.text, file: input.file ?? "<input>" };
}

function closingFence(text, delimiterLength) {
  const match = text.match(/^(`{3,}) *$/);
  return match !== null && match[1].length === delimiterLength;
}

const FENCE_OPEN = /^(`{3,})([^`]*)$/;
const WORKFLOW_BLOCK_START = /^(?:#{1,6}(?:[ \t]|$)|>|[-+*](?:[ \t]|$)|\d{1,9}[.)](?:[ \t]|$)|(?:Full|Compact) set: |\*\*[^*]+\*\*:)/u;
const THEMATIC_BREAK = /^(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/u;
const LINK_DEFINITION = /^\[(?:[^\[\]\\]|\\.)+\]:[ \t]*(?:<[^<>\r\n]*>|(?!<)[^ \t]+)(?:[ \t]+(?:"[^"]*"|'[^']*'|\([^()]*\)))?[ \t]*$/u;
const HTML_BLOCK_TAGS = new Set([
  "address", "article", "aside", "base", "basefont", "blockquote", "body", "caption", "center",
  "col", "colgroup", "dd", "details", "dialog", "dir", "div", "dl", "dt", "fieldset", "figcaption",
  "figure", "footer", "form", "frame", "frameset", "h1", "h2", "h3", "h4", "h5", "h6", "head",
  "header", "hr", "html", "iframe", "legend", "li", "link", "main", "menu", "menuitem", "nav",
  "noframes", "ol", "optgroup", "option", "p", "param", "pre", "script", "search", "section",
  "style", "summary", "table", "tbody", "td", "textarea", "tfoot", "th", "thead", "title", "tr", "track", "ul"
]);

function startsHtmlBlock(text) {
  const tag = /^<\/?([a-z][a-z0-9-]*)(?=[ \t]|\/?>|$)/iu.exec(text)?.[1].toLowerCase();
  return HTML_BLOCK_TAGS.has(tag) || /^<(?:!--|\?|![a-z]|!\[CDATA\[)/iu.test(text)
    || /^<\/?[a-z][a-z0-9-]*(?:[ \t]+[^<>]*)?\/?>[ \t]*$/iu.test(text);
}

export function isWorkflowProseLine(text) {
  if (/^(?: {4}| {0,3}\t)/u.test(text)) return false;
  const content = text.replace(/^ {0,3}/u, "");
  return !WORKFLOW_BLOCK_START.test(content) && !THEMATIC_BREAK.test(content)
    && !FENCE_OPEN.test(content) && !/^~{3,}/u.test(content)
    && !hasPipeRowBoundaries(content) && !LINK_DEFINITION.test(content) && !startsHtmlBlock(content);
}

export function scanMarkdown(input) {
  const source = sourceDocument(input);
  const texts = source.text.split(/\r\n|\n|\r/);
  const lines = [];
  const headings = [];
  const fences = [];
  let openFence = null;

  for (let index = 0; index < texts.length; index += 1) {
    const text = texts[index];
    const line = index + 1;
    if (openFence !== null) {
      lines.push({ text, line, inFence: true });
      if (closingFence(text, openFence.delimiterLength)) {
        fences.push({ ...openFence, endLine: line });
        openFence = null;
      }
      continue;
    }

    lines.push({ text, line, inFence: false });
    const fence = text.match(FENCE_OPEN);
    if (fence !== null) {
      openFence = {
        delimiterLength: fence[1].length,
        info: fence[2].replace(/^ +/, "").replace(/ +$/, ""),
        startLine: line
      };
      continue;
    }
    const heading = text.match(/^(#{1,6}) (.+)$/);
    if (heading !== null) headings.push({ level: heading[1].length, text: heading[2], line });
  }

  if (openFence !== null) {
    return {
      value: null,
      diagnostics: [diagnostic(
        "DM-PARSE-001",
        source.file,
        openFence.startLine,
        "Fenced block opened on this line is not closed."
      )]
    };
  }
  return { value: { lines, headings, fences }, diagnostics: [] };
}
