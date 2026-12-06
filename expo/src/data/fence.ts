/** A response from a previous identity or an older request must never win. */
export class RequestFence {
  private generation = 0
  private sequences = new Map<string, number>()

  reset(): number {
    this.generation += 1
    this.sequences.clear()
    return this.generation
  }

  current(): number {
    return this.generation
  }

  isCurrent(generation: number): boolean {
    return generation === this.generation
  }

  ticket(key: string): { current: () => boolean } {
    const generation = this.generation
    const sequence = (this.sequences.get(key) ?? 0) + 1
    this.sequences.set(key, sequence)
    return { current: () => this.generation === generation && this.sequences.get(key) === sequence }
  }
}
