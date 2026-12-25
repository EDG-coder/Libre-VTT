// Types of the `vtt` object a LIBRE VTT plugin receives (API 1). Use them with JSDoc:
//   /** @param {import('./plugin-api').Vtt} vtt */ export function activate(vtt) { ... }
// In a sandbox plugin every call that reads or writes the game returns a Promise.

export interface SheetView { id: string; name: string; hp: number; hpMax: number; hpTemp: number; slots: Record<number, { total: number; used: number }>; }
export interface Spell { level: number; key: string; name: string; description: string; concentration: boolean; }
export interface TokenView { id: string; name: string; x: number; y: number; sheet: string | null; }
export interface TurnState { on: boolean; round: number; current: { id: string; name: string } | null; order: { id: string; name: string }[]; }
export interface Who { id: number; name: string; role: 'master' | 'player'; }
type P<T> = T | Promise<T>;
/** How a button feels on phones: silent, a preset, or strength and sharpness from 0 to 1. */
export type Haptic = false | 'light' | 'medium' | 'heavy' | { strength?: number; sharpness?: number };

export interface Events {
  'chat.message': { kind: string; text?: string; label?: string; total?: number; rolls?: number[]; sides?: number; mod?: number; by?: string; secret: boolean; provisional: boolean; id?: string };
  'scene.changed': { id: string };
  'spell.cast': { sheet: string; name: string; level: number | null };
  'attack.rolled': { by: string; label: string; total: number; rolls: number[]; mod: number; crit: boolean };
  'damage.rolled': { by: string; label: string; total: number; rolls: number[]; mod: number; types: { type: string; total: number }[] };
  'sheet.changed': { id: string; name: string; fields: string[] };
  'hp.changed': SheetView & { before: number };
  'slot.changed': { id: string; name: string; level: number; used: number; total: number };
  'turn.changed': TurnState;
  'token.moved': TokenView;
  'mapmaker.opened': { window: boolean };
  'mapmaker.closed': { window: boolean };
  'mapmaker.changed': { project: any };
  'mapmaker.applied': { scene: string };
}

/** The inside of one map maker (full access). Lists and tables are the live ones: change them freely. */
export interface MapMaker {
  readonly finestra: boolean;                 // true in the separate window
  readonly documento: Document;
  get(name: string): Function | undefined;
  set(name: string, fn: Function): boolean;   // prefer vtt.hook('mapmaker.<name>', …), which is undone by itself
  nomi(): string[];
  stato: Record<string, any>;                 // P (the project), strum, terr, oggId, vista, sel, radice, cv…
  OGG: Record<string, any>; TERRENI: any[]; EDIF: Record<string, any>; STRUMENTI: any[]; catalogo: any[];
  ricostruisci(): void;                       // rebuilds the panels
  [altro: string]: any;
}

export interface Vtt {
  readonly id: string;
  readonly api: 1;
  readonly access: 'sandbox' | 'full';
  readonly lang: string;
  t(key: string, vars?: Record<string, string | number>): string;
  on<K extends keyof Events>(name: K, fn: (data: Events[K]) => void): void;
  chat: { write(text: string): P<void> };
  commands: { add(name: string, fn: (args: string, text: string) => void): P<void> };
  ui: { button(o: { label: string; title?: string; haptic?: Haptic; onClick: () => void }): P<string>; notify(text: string): P<void> };
  storage: { get(key: string): any; set(key: string, value: any): P<void> };
  sheets: {
    list(): P<SheetView[]>;
    get(id: string): P<(SheetView & { spells: Spell[]; fields: Record<string, string> }) | null>;
    spells(id: string): P<Spell[]>;
    spendSlot(id: string, level: number): P<boolean>;
    recoverSlot(id: string, level: number): P<boolean>;
    setHp(id: string, hp: number): P<boolean>;
    data: { get(id: string, key?: string): P<any>; set(id: string, key: string, value: any): P<void> };
  };
  tokens: { list(): P<TokenView[]> };
  turns: { get(): P<TurnState> };
  /** The free channel between the GM's and the players' copies of a shared plugin (permission plugin.net). */
  net: {
    readonly active?: boolean;
    send(topic: string, data?: any, opts?: { to?: string }): P<boolean | void>;
    on(topic: string, fn: (data: any, by: Who) => void): void;
  };
  // full access only
  haptics?: { set(selector: string, how: Haptic | ((element: Element, event?: PointerEvent) => Haptic)): () => void; tap(how?: Haptic): void };
  events?: readonly string[];
  hook?(name: string, spec: { before?: (...a: any[]) => any; replace?: (orig: (...a: any[]) => any, ...a: any[]) => any; after?: (result: any, args: any[]) => any }): () => void;
  registry?: { list(): { aliases: Record<string, string>; descriptions: Record<string, string>; functions: string[] }; describe(name: string): string | null; log(): any[] };
  onCleanup?(fn: () => void): void;
  /** fn runs for every map maker, now and later (also the separate window). */
  mapmaker?: { ready(fn: (mm: MapMaker) => void): void };
}
