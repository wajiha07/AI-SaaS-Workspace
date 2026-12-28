import mammoth from 'mammoth';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PLAIN_TEXT = new Set(['text/plain', 'text/markdown', 'text/csv']);

/** Same limit as text pasted by the user. */
const MAX_CHARS = 200_000;

type Unpdf = {
  extractText(data: Uint8Array, options: { mergePages: true }): Promise<{ text: string }>;
};

/**
 * unpdf ships only as an ES module, and TypeScript would compile a plain
 * `import()` to `require()` in this CommonJS build.
 */
const importEsm = new Function('name', 'return import(name)') as (name: string) => Promise<unknown>;

export function canExtractText(mimeType: string): boolean {
  return PLAIN_TEXT.has(mimeType) || mimeType === DOCX || mimeType === 'application/pdf';
}

export async function extractText(file: Buffer, mimeType: string): Promise<string> {
  let text = '';
  if (PLAIN_TEXT.has(mimeType)) {
    text = file.toString('utf8');
  } else if (mimeType === DOCX) {
    text = (await mammoth.extractRawText({ buffer: file })).value;
  } else if (mimeType === 'application/pdf') {
    const unpdf = (await importEsm('unpdf')) as Unpdf;
    text = (await unpdf.extractText(new Uint8Array(file), { mergePages: true })).text;
  }
  // Postgres text columns cannot store NUL.
  return text.replace(/\0/g, '').slice(0, MAX_CHARS);
}
