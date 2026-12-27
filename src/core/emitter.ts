type Fn = (...a: any[]) => void;
export class Emitter {
  private m = new Map<string, Fn[]>();
  on(name: string, fn: Fn) {
    const l = this.m.get(name) ?? [];
    l.push(fn);
    this.m.set(name, l);
  }
  emit(name: string, ...a: any[]) { for (const f of this.m.get(name) ?? []) f(...a); }
}
