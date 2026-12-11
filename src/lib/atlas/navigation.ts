import { getCollection } from 'astro:content';
import { load } from 'js-yaml';
import raw from '@/data/aps-principal-treatments.yaml?raw';
type Destination = {collection: 'articles'|'orientation'; slug: string};
type Assignment = {concept: string; principal: Destination; relatedReading?: Destination[]};
export async function resolveAtlasNavigation(key: string) {
  const index = load(raw) as {principalTreatments: Assignment[]};
  const assignment = index.principalTreatments.find(x=>x.concept===key);
  const [articles, orientation, glossary] = await Promise.all([getCollection('articles'),getCollection('orientation'),getCollection('glossary')]);
  function resolve(d: Destination) {
    const entries = d.collection==='articles'?articles:d.collection==='orientation'?orientation:null;
    const entry = entries?.find(x=>x.data.slug===d.slug && x.data.status!=='draft');
    if (!entry) throw new Error(`Atlas: invalid managed destination ${d.collection}/${d.slug} for ${key}`);
    return {title:entry.data.title,href:`/${d.collection}/${entry.data.slug}/`};
  }
  const g=glossary.find(x=>x.data.slug===key && x.data.status!=='draft');
  return {principal:assignment?resolve(assignment.principal):null, related:assignment?(assignment.relatedReading??[]).map(resolve):[], glossary:g?{title:g.data.title,href:`/glossary/${g.data.slug}/`}:null};
}
