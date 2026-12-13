/**
 * APS build-time internal link validation.
 *
 * Scans Markdown content for internal links and verifies
 * that their destinations correspond to recognised routes.
 *
 * Supports:
 * - Content collection landing pages and individual records
 * - Static cluster, policy, and research routes
 * - APS Atlas landing and directory pages
 * - Individual Atlas concept records
 * - Nested internal routes
 *
 * URL fragments are excluded from destination validation.
 *
 * Exit code 1 if any broken links are found.
 */

import fs from 'node:fs';
import path from 'node:path';

const CONTENT_DIR = path.resolve('src/content');
const PAGES_DIR = path.resolve('src/pages');
const ATLAS_DATA_PATH = path.resolve(
  'src/data/atlas/atlas-public.json',
);

const CONTENT_SECTIONS = [
  'articles',
  'glossary',
  'streams',
  'orientation',
  'diagrams',
  'boxes',
];

const VALID_SECTIONS = new Set([
  ...CONTENT_SECTIONS,
  'clusters',
  'policies',
  'research',
  'atlas',
]);

interface BrokenLink {
  file: string;
  link: string;
  reason: string;
}

interface AtlasData {
  concepts: {
    slug: string;
  }[];
}

/**
 * Collect valid content slugs from Markdown frontmatter.
 */
function getContentSlugs(): Map<string, Set<string>> {
  const slugsBySection = new Map<string, Set<string>>();

  for (const section of CONTENT_SECTIONS) {
    const dir = path.join(CONTENT_DIR, section);
    const slugs = new Set<string>();

    if (fs.existsSync(dir)) {
      const files = fs
        .readdirSync(dir)
        .filter((file) => file.endsWith('.md'));

      for (const file of files) {
        const content = fs.readFileSync(
          path.join(dir, file),
          'utf-8',
        );

        const slugMatch = content.match(
          /^slug:\s*["']?([^"'\r\n]+)["']?/m,
        );

        if (slugMatch) {
          slugs.add(slugMatch[1].trim());
        }
      }
    }

    slugsBySection.set(section, slugs);
  }

  // Established cluster routes.
  slugsBySection.set(
    'clusters',
    new Set([
      'foundations',
      'definition-borderlines',
      'cognition-mind',
      'empirical-interface',
      'scaling-complexity',
      'historical-context',
      'conceptual-foundations',
    ]),
  );

  // Established policy routes.
  slugsBySection.set(
    'policies',
    new Set([
      'about',
      'purpose',
      'contact',
      'citation-policy',
      'versioning',
    ]),
  );

  // Static APS Research routes.
  slugsBySection.set(
    'research',
    new Set([
      'auditing-dependency-claims-biological-explanation',
    ]),
  );

  return slugsBySection;
}

/**
 * Load Atlas concept slugs from the authoritative public register.
 */
function getAtlasConceptSlugs(): Set<string> {
  const atlas = JSON.parse(
    fs.readFileSync(ATLAS_DATA_PATH, 'utf-8'),
  ) as AtlasData;

  if (!Array.isArray(atlas.concepts)) {
    throw new Error(
      'Atlas public register does not contain a valid concept collection.',
    );
  }

  const slugs = new Set<string>();

  for (const concept of atlas.concepts) {
    if (
      typeof concept.slug !== 'string' ||
      concept.slug.trim() === ''
    ) {
      throw new Error(
        'Atlas public register contains an invalid concept slug.',
      );
    }

    if (slugs.has(concept.slug)) {
      throw new Error(
        `Duplicate Atlas concept slug: "${concept.slug}"`,
      );
    }

    slugs.add(concept.slug);
  }

  return slugs;
}

/**
 * Extract internal Markdown link destinations.
 *
 * Supports nested paths and optional URL fragments.
 * Fragments are not included in the returned destinations.
 */
function findInternalLinks(content: string): string[] {
  const links: string[] = [];

  const mdLinkRegex =
    /\[([^\]]*)\]\((\/[\w-]+(?:\/[\w-]+)*\/?)(?:#[^)]+)?\)/g;

  let match;

  while ((match = mdLinkRegex.exec(content)) !== null) {
    links.push(match[2]);
  }

  return links;
}

/**
 * Determine whether a static Astro page exists.
 */
function staticPageExists(parts: string[]): boolean {
  const routePath = path.join(PAGES_DIR, ...parts);

  return (
    fs.existsSync(`${routePath}.astro`) ||
    fs.existsSync(path.join(routePath, 'index.astro'))
  );
}

/**
 * Validate Atlas destinations.
 *
 * Static routes are checked against the Astro page structure.
 * Dynamic concept routes are checked against the public register.
 */
function isValidAtlasRoute(
  parts: string[],
  atlasConceptSlugs: Set<string>,
): boolean {
  // Atlas landing page.
  if (parts.length === 1) {
    return staticPageExists(parts);
  }

  // Atlas directory pages.
  if (parts.length === 2) {
    return staticPageExists(parts);
  }

  // Individual Atlas concept records.
  if (parts.length === 3 && parts[1] === 'concepts') {
    const conceptPage = path.join(
      PAGES_DIR,
      'atlas',
      'concepts',
      '[slug].astro',
    );

    return (
      fs.existsSync(conceptPage) &&
      atlasConceptSlugs.has(parts[2])
    );
  }

  return false;
}

/**
 * Check internal links across all Markdown content collections.
 */
function checkLinks(): BrokenLink[] {
  const slugsBySection = getContentSlugs();
  const atlasConceptSlugs = getAtlasConceptSlugs();
  const broken: BrokenLink[] = [];

  for (const section of CONTENT_SECTIONS) {
    const dir = path.join(CONTENT_DIR, section);

    if (!fs.existsSync(dir)) {
      continue;
    }

    const files = fs
      .readdirSync(dir)
      .filter((file) => file.endsWith('.md'));

    for (const file of files) {
      const filePath = path.join(dir, file);
      const relativeFile = path.relative(
        process.cwd(),
        filePath,
      );

      const content = fs.readFileSync(filePath, 'utf-8');
      const links = findInternalLinks(content);

      for (const link of links) {
        const parts = link
          .replace(/^\//, '')
          .replace(/\/$/, '')
          .split('/');

        const targetSection = parts[0];
        const targetSlug = parts[1];

        // Reject unrecognised website sections.
        if (!VALID_SECTIONS.has(targetSection)) {
          broken.push({
            file: relativeFile,
            link,
            reason: `Unknown section "${targetSection}"`,
          });

          continue;
        }

        // Validate Atlas destinations.
        if (targetSection === 'atlas') {
          if (!isValidAtlasRoute(parts, atlasConceptSlugs)) {
            broken.push({
              file: relativeFile,
              link,
              reason: 'Atlas destination not found',
            });
          }

          continue;
        }

        // Validate nested static routes where present.
        if (parts.length > 2) {
          if (!staticPageExists(parts)) {
            broken.push({
              file: relativeFile,
              link,
              reason: 'Nested internal destination not found',
            });
          }

          continue;
        }

        // Validate individual content and established static routes.
        if (targetSlug) {
          const slugs = slugsBySection.get(targetSection);

          if (slugs && !slugs.has(targetSlug)) {
            broken.push({
              file: relativeFile,
              link,
              reason:
                `Slug "${targetSlug}" not found in ${targetSection}`,
            });
          }
        }
      }
    }
  }

  return broken;
}

/**
 * Run validation and report the result.
 */
const broken = checkLinks();

if (broken.length > 0) {
  console.error('\n❌ Broken internal links found:\n');

  for (const item of broken) {
    console.error(`  ${item.file}`);
    console.error(`    → ${item.link} (${item.reason})`);
  }

  console.error(
    `\n${broken.length} broken link(s) found.\n`,
  );

  process.exit(1);
}

console.log('✓ Internal link validation passed.');