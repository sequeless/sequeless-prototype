import type { APIRequestContext } from './test';

export class CreatedObjects {
  private readonly items: { type: string; id: string }[] = [];

  track(type: string, id: string): void {
    this.items.push({ type, id });
  }

  /**
   * Deletes in reverse order of creation. A 404 counts as done; any other failure throws with the status.
   * Sends no If-Match, so the server deletes whichever version exists.
   */
  async deleteAll(request: APIRequestContext): Promise<void> {
    for (const { type, id } of [...this.items].reverse()) {
      const response = await request.delete(
        `/api/objects/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
      );
      if (!response.ok() && response.status() !== 404) {
        throw new Error(`Cannot delete ${type} ${id}: HTTP ${response.status()}`);
      }
    }
    this.items.length = 0;
  }
}
