import type { APIRequestContext } from './test';

/** The active ontology as Turtle. Throws on a non-2xx answer, so a test never starts without a snapshot. */
export async function exportOntology(request: APIRequestContext): Promise<string> {
  const response = await request.get('/api/ontology', { headers: { Accept: 'text/turtle' } });
  if (!response.ok()) throw new Error(`Cannot export the ontology: HTTP ${response.status()}`);
  return response.text();
}

/** Puts `turtle` back as the active ontology. Does nothing when the current export already equals it. */
export async function restoreOntology(request: APIRequestContext, turtle: string): Promise<void> {
  if ((await exportOntology(request)) === turtle) return;
  const response = await request.post('/api/ontology', { headers: { 'Content-Type': 'text/turtle' }, data: turtle });
  if (!response.ok()) throw new Error(`Cannot restore the ontology: HTTP ${response.status()} ${await response.text()}`);
}
