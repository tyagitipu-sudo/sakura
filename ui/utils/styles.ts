export const textBase: string = `text-base font-medium`;

export function classNames(...classes: any[]) {
    return classes.filter(Boolean).join(" ");
}

export const playerColors: { [key: string]: string } = {
    red: "bg-red-200",
    orange: "bg-orange-200",
    white: "bg-neutral-100",
    green: "bg-green-200",
    yellow: "bg-yellow-200",
    blue: "bg-blue-200",
    plum: "bg-fuchsia-200",
    cyan: "bg-cyan-200",
};

/**
 * Colours a player can pick in the lobby. `hex` must match
 * entities.PlayerColors on the server; `swatch` is how it is shown.
 */
export const PLAYER_COLOR_CHOICES: { name: string; hex: string; swatch: string }[] = [
    { name: "Red", hex: "#ff0000", swatch: "#e53935" },
    { name: "Blue", hex: "#0000ff", swatch: "#1e63d6" },
    { name: "Orange", hex: "#ff7a00", swatch: "#f57c00" },
    { name: "Green", hex: "#00ff00", swatch: "#2fa84f" },
    { name: "Purple", hex: "#fc41ec", swatch: "#c13fd1" },
    { name: "Cyan", hex: "#26eded", swatch: "#1fc7c7" },
];

export const seaBackgroundColor = "bg-blue-400";

export const gridCols: { [key: number]: string } = {
    1: "md:grid-cols-1",
    2: "md:grid-cols-2",
    3: "md:grid-cols-3",
    4: "md:grid-cols-4",
    5: "md:grid-cols-5",
    6: "md:grid-cols-6",
};
