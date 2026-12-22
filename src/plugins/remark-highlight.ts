// `==highlighted==` → `<mark>highlighted</mark>`, read the way GFM reads `~~strikethrough~~`: exactly two equals
// signs, which open before a word and close after one. Faulkner's editor (Galley) writes new highlights this way.
// `\=` is a plain equals sign, and code is left alone.

type Code = number | null;
type Point = { line: number; column: number; offset: number };
type Token = { type: string; start: Point; end: Point; _open?: boolean; _close?: boolean };
type Event = ["enter" | "exit", Token, TokenizeContext];
type Resolver = (events: Event[], context: TokenizeContext) => Event[];
type Construct = { name?: string; tokenize: Tokenizer; resolveAll?: Resolver };
type State = (code: Code) => State | undefined;
type Effects = {
  enter: (type: string) => Token;
  exit: (type: string) => Token;
  consume: (code: Code) => void;
};
type Tokenizer = (this: TokenizeContext, effects: Effects, ok: State, nok: State) => State;
type TokenizeContext = {
  previous: Code;
  events: Event[];
  parser: { constructs: { insideSpan: { null?: Construct[] } } };
};
type CompileContext = {
  enter: (
    node: { type: string; children: unknown[]; data: { hName: string } },
    token: Token,
  ) => void;
  exit: (token: Token) => void;
};

const EQUALS = 61;
const WHITESPACE = 1;
const PUNCTUATION = 2;

// As micromark's own classifyCharacter: whitespace, punctuation (symbols too), or neither.
function classify(code: Code): typeof WHITESPACE | typeof PUNCTUATION | undefined {
  if (code === null || code < 0 || code === 32 || /\s/.test(String.fromCharCode(code)))
    return WHITESPACE;
  if (/\p{P}|\p{S}/u.test(String.fromCharCode(code))) return PUNCTUATION;
  return undefined;
}

// As micromark's resolveAll: what's inside a highlight still gets its emphasis and the rest.
function resolveAll(constructs: Construct[], events: Event[], context: TokenizeContext): Event[] {
  const called: Resolver[] = [];
  for (const construct of constructs) {
    const resolve = construct.resolveAll;
    if (resolve && !called.includes(resolve)) {
      events = resolve(events, context);
      called.push(resolve);
    }
  }
  return events;
}

function resolveAllHighlight(events: Event[], context: TokenizeContext): Event[] {
  let index = -1;
  while (++index < events.length) {
    const close = events[index]!;
    if (close[0] !== "enter" || close[1].type !== "highlightSequenceTemporary" || !close[1]._close)
      continue;
    let open = index;
    while (open--) {
      const opener = events[open]!;
      if (
        opener[0] !== "exit" ||
        opener[1].type !== "highlightSequenceTemporary" ||
        !opener[1]._open
      )
        continue;
      opener[1].type = "highlightSequence";
      close[1].type = "highlightSequence";
      const highlight: Token = {
        type: "highlight",
        start: { ...opener[1].start },
        end: { ...close[1].end },
      };
      const text: Token = {
        type: "highlightText",
        start: { ...opener[1].end },
        end: { ...close[1].start },
      };
      const insideSpan = context.parser.constructs.insideSpan.null;
      const inside = events.slice(open + 1, index);
      const next: Event[] = [
        ["enter", highlight, context],
        ["enter", opener[1], context],
        ["exit", opener[1], context],
        ["enter", text, context],
        ...(insideSpan ? resolveAll(insideSpan, inside, context) : inside),
        ["exit", text, context],
        ["enter", close[1], context],
        ["exit", close[1], context],
        ["exit", highlight, context],
      ];
      events.splice(open - 1, index - open + 3, ...next);
      index = open + next.length - 2;
      break;
    }
  }
  for (const event of events) {
    if (event[1].type === "highlightSequenceTemporary") event[1].type = "data";
  }
  return events;
}

const tokenizeHighlight: Tokenizer = function (effects, ok, nok) {
  const previous = this.previous;
  const events = this.events;
  let size = 0;

  const more: State = (code) => {
    if (code === EQUALS) {
      // Three or more are only text.
      if (size > 1) return nok(code);
      effects.consume(code);
      size++;
      return more;
    }
    if (size < 2) return nok(code);
    const token = effects.exit("highlightSequenceTemporary");
    const before = classify(previous);
    const after = classify(code);
    token._open = !after || (after === PUNCTUATION && Boolean(before));
    token._close = !before || (before === PUNCTUATION && Boolean(after));
    return ok(code);
  };

  return (code) => {
    // Not in the middle of a run of them, unless the one before was escaped.
    if (previous === EQUALS && events[events.length - 1]?.[1].type !== "characterEscape")
      return nok(code);
    effects.enter("highlightSequenceTemporary");
    return more(code);
  };
};

const construct: Construct = {
  name: "highlight",
  tokenize: tokenizeHighlight,
  resolveAll: resolveAllHighlight,
};

const syntax = {
  text: { [EQUALS]: construct },
  insideSpan: { null: [construct] },
  attentionMarkers: { null: [EQUALS] },
};

const fromMarkdown = {
  canContainEols: ["highlight"],
  enter: {
    highlight(this: CompileContext, token: Token) {
      this.enter({ type: "highlight", children: [], data: { hName: "mark" } }, token);
    },
  },
  exit: {
    highlight(this: CompileContext, token: Token) {
      this.exit(token);
    },
  },
};

export default function remarkHighlight(this: { data: () => unknown }) {
  const data = this.data() as {
    micromarkExtensions?: unknown[];
    fromMarkdownExtensions?: unknown[];
  };
  (data.micromarkExtensions ??= []).push(syntax);
  (data.fromMarkdownExtensions ??= []).push(fromMarkdown);
}
