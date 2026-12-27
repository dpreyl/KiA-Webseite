import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { parseDocument, parse as parseYaml } from 'yaml';
import { sanitizeContent } from './sanitize-content.mjs';

test('preserves the original form fields and hidden honeypot styling', () => {
  const html = sanitizeContent(`
    <form action="https://www.kirche-im-aufbruch.de/subscribe?type=newsletter&amp;id=1" method="post">
      <label for="email">E-Mail</label>
      <input id="email" name="email" type="email" required="required">
      <div style="margin-left: -99999px; position: absolute;">
        <input type="text" name="website" autocomplete="new-powermail-hp">
      </div>
    </form>
  `);

  assert.match(
    html,
    /<form action="https:\/\/www\.kirche-im-aufbruch\.de\/subscribe\?type=newsletter&amp;id=1"/,
  );
  assert.match(html, /<input[^>]*name="email"[^>]*required/);
  assert.match(html, /margin-left:\s*-99999px/);
  assert.match(html, /position:\s*absolute/);
});

test('removes scripts, event handlers, unsafe links, and off-site form actions', () => {
  const html = sanitizeContent(`
    <script>window.compromised = true</script>
    <p onclick="window.compromised = true">Safe text</p>
    <a href="javascript:alert(1)">Unsafe link</a>
    <form action="https://attacker.example/collect">
      <input name="email" onfocus="window.compromised = true">
    </form>
  `);

  assert.match(html, /Safe text/);
  assert.match(html, /<form>/);
  assert.doesNotMatch(
    html,
    /<script|window\.compromised|onclick|onfocus|javascript:|attacker\.example/i,
  );
});

test('keeps the CMS event categories compatible with existing content', () => {
  const config = parseDocument(readFileSync('public/admin/config.yml', 'utf8'));
  assert.deepEqual(config.errors, []);

  const settings = config.toJS();
  const eventCollection = settings.collections.find((collection) => collection.name === 'events');
  const categoryField = eventCollection.fields.find((field) => field.name === 'category');
  const options = new Set(categoryField.options);
  const categories = readdirSync('content/events')
    .filter((filename) => filename.endsWith('.md'))
    .map((filename) => {
      const source = readFileSync(`content/events/${filename}`, 'utf8');
      const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      return parseYaml(frontmatter[1]).category;
    })
    .filter(Boolean);

  for (const category of categories) {
    assert.ok(options.has(category), `The CMS is missing the existing category "${category}".`);
  }
  assert.equal(categoryField.required, false);
  assert.equal(settings.backend.auth_endpoint, 'api/auth');
});

test('routes Cloudflare Functions only for CMS authentication', () => {
  const routes = JSON.parse(readFileSync('public/_routes.json', 'utf8'));

  assert.equal(routes.version, 1);
  assert.deepEqual(routes.include, ['/api/auth', '/api/auth/*']);
  assert.deepEqual(routes.exclude, []);
});
