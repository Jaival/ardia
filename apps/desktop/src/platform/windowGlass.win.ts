import type { BackdropThemeSource } from "../backdropTheme";

export const behindWindowGlassAvailable = (): boolean => true;

export const nativeWindowBackdrop = (): boolean => true;

export const refreshBehindWindowGlass = (): void => {};

export const watchBehindWindowGlass = (_element: HTMLElement, _theme: BackdropThemeSource | null = null): (() => void) => () => {};
