/** What this visitor spent time on. It stays in the page, is gone when the page closes, and is only ever sent if they tick the box on the contact form. */
interface Look { name: string; seconds: number; opens: number; rooms: string[]; toured: boolean }
const length = (s: number) => (s < 60 ? 'under a minute' : `${Math.round(s / 60)} min`);

export class Interest {
  private homes = new Map<string, Look>(); private now?: Look; private searches: string[] = [];
  open(name: string) {
    let l = this.homes.get(name); if (!l) this.homes.set(name, (l = { name, seconds: 0, opens: 0, rooms: [], toured: false }));
    if (l !== this.now) l.opens++; this.now = l;
  }
  leave() { this.now = undefined; }
  /** Counts only while the visitor is there: the caller stops when the page is hidden or untouched for a minute. */
  tick(seconds: number) { if (this.now) this.now.seconds += seconds; }
  room(name: string) { if (this.now && !this.now.rooms.includes(name)) this.now.rooms.push(name); }
  toured() { if (this.now) this.now.toured = true; }
  search(text: string) { if (text && this.searches.at(-1) !== text) this.searches.push(text); }
  /** Plain lines, the home with the most time first. The visitor sees these exact lines before sharing them. */
  lines(): string[] {
    const homes = [...this.homes.values()].filter((l) => l.seconds >= 4 || l.toured || l.rooms.length).sort((a, b) => b.seconds - a.seconds).slice(0, 6);
    const line = (l: Look) => [length(l.seconds), l.opens > 1 ? `opened ${l.opens} times` : '', l.toured ? 'finished the tour' : '', l.rooms.length ? `looked at the ${l.rooms.map((r) => r.toLowerCase()).join(', ')}` : ''].filter(Boolean).join(', ');
    return [...homes.map((l) => `${l.name}: ${line(l)}`), ...this.searches.slice(-3).map((s) => `Searched for ${s}`)];
  }
}
