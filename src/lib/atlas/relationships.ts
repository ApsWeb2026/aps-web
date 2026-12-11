import {atlas, concepts} from './data';
export const relationships = atlas.relationships;
export const relationshipTypes = [...new Set(relationships.map(r=>r.relationshipType))].sort();
export const label = (s: string) => s.replace(/_/g,' ');
export const participants = (ids: string[]) => concepts.filter(c=>ids.includes(c.id));
