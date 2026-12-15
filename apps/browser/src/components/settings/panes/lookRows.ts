import type { ComponentType } from "react";

let platformLookRows: ComponentType | null = null;

export const addPlatformLookRows = (rows: ComponentType) => void (platformLookRows = rows);

export const PlatformLookRows = () => platformLookRows;
