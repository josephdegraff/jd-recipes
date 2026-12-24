import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
// @ts-ignore - @cooklang/cooklang ships its own types; keep build resilient
import { CooklangParser, getFlatIngredients, getFlatCookware, getFlatTimers } from '@cooklang/cooklang';

export const COURSES = [
  'mains', 'soups', 'sides', 'breakfast', 'baking',
  'desserts', 'salads', 'snacks', 'drinks',
] as const;

/* Per-course colors: blog tag palette, rose-warmed (see tokens.css) */
export const COURSE_COLORS: Record<string, string> = {
  mains: 'var(--tag-06)',     // rose pink
  soups: 'var(--tag-03)',     // orange-pink
  sides: 'var(--tag-04)',     // aqua-green, warmed
  breakfast: 'var(--tag-02)', // yellow, warmed
  baking: 'var(--tag-30)',    // plum-pink
  desserts: 'var(--tag-25)',  // rose
  salads: 'var(--tag-01)',    // green, warmed
  snacks: 'var(--tag-27)',    // amber
  drinks: 'var(--tag-05)',    // blue, warmed
};

export interface Ingredient { name: string; display: string; note: string | null }
export interface StepItem { type: string; text: string }
export interface RecipeSection {
  name: string | null;
  blocks: Array<
    | { kind: 'note'; text: string }
    | { kind: 'step'; number: number; items: StepItem[]; plain: string }
  >;
}
export interface Recipe {
  slug: string;
  course: string;          // folder course (URL + color)
  url: string;
  title: string;
  description: string;
  servings: string | null;
  prepTime: string | null;
  cookTime: string | null;
  totalTime: string | null;
  totalMinutes: number | null;
  cuisine: string | null;
  protein: string | null;
  method: string | null;
  difficulty: string | null;
  diet: string | null;
  tags: string[];
  source: string | null;
  sourceAuthor: string | null;
  imageUrl: string | null;
  imagePath: string | null; // absolute path on disk, for the image endpoint
  ingredients: Ingredient[];
  cookware: string[];
  timers: string[];
  sections: RecipeSection[];
  rawPath: string;          // repo-relative path, for the GitHub raw link
  searchText: string;
}

function recipesRoot(): string {
  if (process.env.RECIPES_DIR) return path.resolve(process.env.RECIPES_DIR);
  // site/ lives in the jd-recipes repo root; course folders are siblings.
  return path.resolve(process.cwd(), '..');
}

export function parseMinutes(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  const s = String(v).trim().toLowerCase();
  if (!s) return null;
  let total = 0; let matched = false;
  const h = s.match(/(\d+(?:\.\d+)?)\s*h/);
  const m = s.match(/(\d+(?:\.\d+)?)\s*m/);
  if (h) { total += parseFloat(h[1]) * 60; matched = true; }
  if (m) { total += parseFloat(m[1]); matched = true; }
  if (!matched && /^\d+$/.test(s)) return parseInt(s, 10);
  return matched ? Math.round(total) : null;
}

export function isoDuration(minutes: number | null): string | undefined {
  if (minutes == null) return undefined;
  const h = Math.floor(minutes / 60); const m = minutes % 60;
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : h ? '' : '0M'}`;
}

export function formatMinutes(minutes: number | null): string | null {
  if (minutes == null) return null;
  const h = Math.floor(minutes / 60); const m = minutes % 60;
  return h ? (m ? `${h}h${m}m` : `${h}h`) : `${m}m`;
}

/* The parser lifts plain number+unit pairs out of step prose ("475°F",
   "16 inch", "2 hours") into inlineQuantities, referenced from step items
   as {type:'inlineQuantity', index}. They must be rendered back or the
   numbers silently vanish from the method. */
function formatInlineQuantity(q: any): string {
  if (!q) return '';
  const v = q.value;
  let num: string;
  if (v?.type === 'text') num = String(v.value ?? '');
  else if (v?.value?.type === 'fraction') {
    const f = v.value.value;
    num = [f.whole || null, f.num ? `${f.num}/${f.den}` : null].filter(Boolean).join(' ') || '0';
  } else num = String(v?.value?.value ?? '');
  if (!num) return '';
  const unit = q.unit ?? '';
  if (!unit) return num;
  // Degrees attach directly ("475°F"); other units take a space ("16 inch").
  return unit.startsWith('°') ? `${num}${unit}` : `${num} ${unit}`;
}

/* getFlatTimers displayText is naive ("1 hours"); singularize for 1. */
function formatTimer(t: any): string {
  if (!t) return '';
  const qty = t.quantity;
  let unit = t.unit ?? '';
  if (qty === 1 && unit.endsWith('s')) unit = unit.slice(0, -1);
  return [qty, unit].filter((x) => x !== '' && x != null).join(' ') || (t.displayText ?? '');
}

function str(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s : null;
}

let cache: Recipe[] | null = null;

export function getRecipes(): Recipe[] {
  if (cache) return cache;
  const root = recipesRoot();
  const recipes: Recipe[] = [];
  const seenUrls = new Set<string>();

  for (const course of COURSES) {
    const dir = path.join(root, course);
    if (!fs.existsSync(dir)) continue; // empty collection (pre-sync) must not crash
    const files = fs.readdirSync(dir, { recursive: true }) as string[];
    for (const rel of files.sort()) {
      if (!rel.endsWith('.cook.md')) continue;
      const abs = path.join(dir, rel);
      const slug = path.basename(rel, '.cook.md');
      const src = fs.readFileSync(abs, 'utf8');

      const fmMatch = src.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
      let fm: Record<string, any> = {};
      if (fmMatch) {
        try {
          fm = parseYaml(fmMatch[1]) ?? {};
        } catch (e) {
          // One malformed recipe (e.g. a merge conflict in the vault) must
          // not fail the whole site build; skip it and surface the warning.
          console.warn(`[recipes] bad frontmatter, skipping ${course}/${rel}: ${(e as Error).message}`);
          continue;
        }
      }
      const body = fmMatch ? src.slice(fmMatch[0].length) : src;

      let parsed: any;
      try {
        [parsed] = new CooklangParser().parse(body);
      } catch (e) {
        console.warn(`[recipes] parse failed, skipping ${course}/${rel}: ${(e as Error).message}`);
        continue;
      }

      const flatIng = getFlatIngredients(parsed);
      const flatCook = getFlatCookware(parsed);
      const flatTimers = getFlatTimers(parsed);

      const ingredients: Ingredient[] = flatIng.map((i: any) => ({
        name: i.name,
        display: [i.displayText, i.name].filter(Boolean).join(' '),
        note: i.note ?? null,
      }));

      const sections: RecipeSection[] = (parsed.sections ?? []).map((sec: any) => ({
        name: sec.name ?? null,
        blocks: (sec.content ?? []).map((c: any) => {
          if (c.type === 'text') return { kind: 'note' as const, text: c.value };
          const items: StepItem[] = (c.value.items ?? []).map((it: any) => {
            if (it.type === 'ingredient') return { type: 'ingredient', text: flatIng[it.index]?.name ?? '' };
            if (it.type === 'cookware') return { type: 'cookware', text: flatCook[it.index]?.name ?? '' };
            if (it.type === 'timer') return { type: 'timer', text: formatTimer(flatTimers[it.index]) };
            if (it.type === 'inlineQuantity') return { type: 'text', text: formatInlineQuantity(parsed.inlineQuantities?.[it.index]) };
            return { type: 'text', text: it.value ?? '' };
          });
          const plainItems = (c.value.items ?? []).map((it: any) => {
            if (it.type === 'ingredient') {
              const ing = flatIng[it.index];
              return ing ? [ing.displayText, ing.name].filter(Boolean).join(' ') : '';
            }
            if (it.type === 'cookware') return flatCook[it.index]?.name ?? '';
            if (it.type === 'timer') return formatTimer(flatTimers[it.index]);
            if (it.type === 'inlineQuantity') return formatInlineQuantity(parsed.inlineQuantities?.[it.index]);
            return it.value ?? '';
          });
          return {
            kind: 'step' as const,
            number: c.value.number ?? 0,
            items,
            plain: plainItems.join('').replace(/\s+/g, ' ').trim(),
          };
        }),
      }));

      const imageName = str(fm.image);
      let imagePath: string | null = null;
      let imageUrl: string | null = null;
      if (imageName) {
        const candidate = path.join(path.dirname(abs), path.basename(imageName));
        if (fs.existsSync(candidate)) {
          imagePath = candidate;
          imageUrl = `/recipe-images/${course}-${slug}${path.extname(imageName)}`;
        }
      }

      const url = `/${course}/${slug}/`;
      if (seenUrls.has(url)) {
        console.warn(`[recipes] duplicate slug, skipping ${course}/${rel} (already have ${url})`);
        continue;
      }
      seenUrls.add(url);
      const tags: string[] = Array.isArray(fm.tags) ? fm.tags.map(String) : [];
      const title = str(fm.title) ?? slug.replace(/-/g, ' ');
      const totalMinutes = parseMinutes(fm.time) ??
        ((parseMinutes(fm['prep time']) ?? 0) + (parseMinutes(fm['cook time']) ?? 0) || null);

      recipes.push({
        slug, course,
        url,
        title,
        description: str(fm.description) ?? '',
        servings: str(fm.servings),
        prepTime: str(fm['prep time']),
        cookTime: str(fm['cook time']),
        totalTime: str(fm.time) ?? formatMinutes(totalMinutes),
        totalMinutes,
        cuisine: str(fm.cuisine),
        protein: str(fm.protein),
        method: str(fm.method),
        difficulty: str(fm.difficulty),
        diet: str(fm.diet),
        tags,
        source: (() => { const s = str(fm.source); return s && /^https?:\/\//i.test(s) ? s : null; })(),
        sourceAuthor: str(fm.source_author),
        imageUrl, imagePath,
        ingredients,
        cookware: flatCook.map((c: any) => c.name),
        timers: flatTimers.map((t: any) => formatTimer(t)).filter(Boolean),
        sections,
        rawPath: `${course}/${rel.split(path.sep).join('/')}`,
        searchText: [
          title, fm.description, course, fm.cuisine, fm.protein, fm.method, fm.diet, fm.difficulty,
          ...tags, ...ingredients.map((i) => i.name),
        ].filter(Boolean).join(' ').toLowerCase(),
      });
    }
  }

  recipes.sort((a, b) =>
    COURSES.indexOf(a.course as any) - COURSES.indexOf(b.course as any) ||
    a.title.localeCompare(b.title));
  cache = recipes;
  return recipes;
}

export function facetValues(recipes: Recipe[], key: 'cuisine' | 'protein' | 'method'): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const r of recipes) {
    const v = r[key];
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function tagValues(recipes: Recipe[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const r of recipes) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function courseCounts(recipes: Recipe[]): Array<[string, number]> {
  return COURSES
    .map((c) => [c, recipes.filter((r) => r.course === c).length] as [string, number])
    .filter(([, n]) => n > 0);
}
