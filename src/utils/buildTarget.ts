/** True only in the itch.io build (`npm run build:itch`). */
export const isItchBuild = import.meta.env.MODE === "itch";
