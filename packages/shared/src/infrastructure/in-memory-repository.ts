/**
 * Repositorio genérico en memoria. Implementa los puertos de persistencia
 * del prototipo; en la nube se sustituye por Aurora PostgreSQL / DynamoDB.
 */
export class InMemoryRepository<T extends { id: string }> {
  protected readonly items = new Map<string, T>();

  async save(item: T): Promise<void> {
    this.items.set(item.id, item);
  }

  async findById(id: string): Promise<T | null> {
    return this.items.get(id) ?? null;
  }

  async findAll(predicate?: (item: T) => boolean): Promise<T[]> {
    const all = [...this.items.values()];
    return predicate ? all.filter(predicate) : all;
  }

  async count(): Promise<number> {
    return this.items.size;
  }
}
