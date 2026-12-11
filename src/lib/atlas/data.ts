import data from '@/data/atlas/atlas-public.json';
export const atlas = data;
export type Concept = typeof data.concepts[number];
export const concepts = [...data.concepts].sort((a,b)=>a.title.localeCompare(b.title,'en-GB'));
export const categories = [...new Set(data.concepts.flatMap(c=>c.categories))];
export const conceptHref = (slug: string) => `/atlas/concepts/${slug}/`;
