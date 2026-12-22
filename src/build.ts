declare const __BUILD_ID__: string;

/** The commit this build was made from ("dev" outside git). The deploy records the same value. */
export const BUILD_ID: string = __BUILD_ID__;

/** Where the bridge listens. Empty: no bridge, the game shows a pretend queue (local development). */
export const BRIDGE_URL: string = (import.meta.env.VITE_BRIDGE_URL ?? "").replace(/\/+$/, "");
