import { getRecipes } from '../lib/recipes';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function GET() {
  const recipes = getRecipes();
  const items = recipes.map((r) => `    <item>
      <title>${esc(r.title)}</title>
      <link>https://recipes.jdegraff.com${r.url}</link>
      <guid>https://recipes.jdegraff.com${r.url}</guid>
      <description>${esc(r.description)}</description>
      <category>${esc(r.course)}</category>
    </item>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>recipes.jdegraff.com</title>
    <link>https://recipes.jdegraff.com/</link>
    <description>Joe DeGraff’s recipe collection</description>
${items}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
