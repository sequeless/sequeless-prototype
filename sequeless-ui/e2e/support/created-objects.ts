import type { APIRequestContext } from './test';

export class CreatedObjects {
  private readonly items: { type: string; id: string }[] = [];

  track(type: string, id: string): void {
    this.items.push({ type, id });
  }

  /**
   * Deletes in reverse order of creation. A 404 counts as done; any other failure throws with the status.
   * Reads each object first and sends the version it read, since the server requires one to delete.
   */
  async deleteAll(request: APIRequestContext): Promise<void> {
    for (const { type, id } of [...this.items].reverse()) {
      const path = `/api/objects/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
      const read = await request.get(path);
      if (read.status() === 404) {
        continue;
      }
      if (!read.ok()) {
        throw new Error(`Cannot read ${type} ${id}: HTTP ${read.status()}`);
      }
      const { version } = (await read.json()) as { version: number };
      const response = await request.delete(`${path}?version=${version}`);
      if (!response.ok() && response.status() !== 404) {
        throw new Error(`Cannot delete ${type} ${id}: HTTP ${response.status()}`);
      }
    }
    this.items.length = 0;
  }
}
