import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { parse } from 'yaml';
import { sanitizeContent } from './sanitize-content.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contentRoot = join(projectRoot, 'content');
const outputRoot = join(projectRoot, 'public', 'content');

async function listMarkdown(directory) {
  try {
    return (await readdir(directory))
      .filter((filename) => filename.endsWith('.md'))
      .sort()
      .map((filename) => join(directory, filename));
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

async function parseEntry(filename) {
  const source = await readFile(filename, 'utf8');
  const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!frontmatter) {
    throw new Error(`Expected YAML front matter in ${filename}`);
  }

  const metadata = parse(frontmatter[1]) ?? {};
  const markdown = source.slice(frontmatter[0].length).trim();
  const html = sanitizeContent(await marked.parse(markdown, { gfm: true }));

  const slug = metadata.slug ?? basename(filename, '.md');
  return { ...metadata, slug, html };
}

async function writeJson(filename, value) {
  await mkdir(dirname(filename), { recursive: true });
  await writeFile(filename, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function validateContentPaths(entries) {
  const reservedPaths = new Set(['/', '/start', '/veranstaltungen/uebersicht']);
  const paths = new Map();

  for (const entry of entries) {
    const path = entry.path;
    if (
      typeof path !== 'string' ||
      !path.startsWith('/') ||
      path.startsWith('//') ||
      /[?#\\]/.test(path)
    ) {
      throw new Error(
        `Invalid page address for "${entry.title ?? entry.slug}". Use a unique path beginning with /, for example /kontakt.`,
      );
    }

    const normalizedPath = path.replace(/\/+$/, '') || '/';
    if (reservedPaths.has(normalizedPath)) {
      throw new Error(`The page address "${normalizedPath}" is reserved for a built-in page.`);
    }

    const previousTitle = paths.get(normalizedPath);
    if (previousTitle) {
      throw new Error(
        `The page address "${normalizedPath}" is used more than once (${previousTitle} and ${entry.title ?? entry.slug}).`,
      );
    }

    paths.set(normalizedPath, entry.title ?? entry.slug);
  }
}

const pageFiles = await listMarkdown(join(contentRoot, 'pages'));
const eventFiles = await listMarkdown(join(contentRoot, 'events'));
const pages = await Promise.all(pageFiles.map(parseEntry));
const events = await Promise.all(eventFiles.map(parseEntry));

validateContentPaths([...pages, ...events]);
pages.sort((left, right) => left.path.localeCompare(right.path, 'de'));
events.sort((left, right) => {
  const byDate = (left.startDate ?? '').localeCompare(right.startDate ?? '');
  return byDate || left.title.localeCompare(right.title, 'de');
});

const home = JSON.parse(await readFile(join(contentRoot, 'home.json'), 'utf8'));
const site = JSON.parse(await readFile(join(contentRoot, 'site.json'), 'utf8'));

await mkdir(outputRoot, { recursive: true });
await Promise.all([
  writeJson(join(outputRoot, 'pages.json'), pages),
  writeJson(join(outputRoot, 'events.json'), events),
  writeJson(join(outputRoot, 'home.json'), home),
  writeJson(join(outputRoot, 'site.json'), site),
]);

console.log(`Prepared ${pages.length} pages and ${events.length} events for the static site.`);
