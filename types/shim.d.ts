// Loose stand-ins so the code can be type-checked without installed type packages.
// Replace with @types/react and @types/react-dom once npm installs are available.
declare namespace React { type ReactNode = any; type FormEvent = any; }
declare module "react" {
  export default React;
  export type ReactNode = any;
  export function useState<T>(v: T | (() => T)): [T, (v: T | ((p: T) => T)) => void];
  export function useState<T = undefined>(): [T | undefined, (v: T | undefined) => void];
  export function useEffect(f: () => any, d?: unknown[]): void;
  export function useRef<T>(v: T): { current: T };
  export function useRef<T>(v: T | null): { current: T | null };
  export function useCallback<T extends Function>(f: T, d: unknown[]): T;
  export function useContext<T>(c: { _v: T }): T;
  export function createContext<T>(v: T): { _v: T; Provider: any };
}
declare module "react-dom/client" { export function createRoot(e: Element): { render(n: any): void }; }
declare namespace JSX { interface IntrinsicElements { [k: string]: any } interface IntrinsicAttributes { key?: any } interface ElementChildrenAttribute { children: {} } }
