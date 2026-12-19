// Pages that show a person's details, take them in a form, or carry a private key in their address. No tracking tag of
// any company is put on them (owner's decision V2, 2026-12-17). shield.client.js gets the same list for the "previous page".
const PRIVATE_SECTIONS = ["shop", "order", "user", "auth", "booking", "book", "track"] as const;

export const PRIVATE_PATH_SOURCE = `^/+(${PRIVATE_SECTIONS.join("|")})(/|$)`;
const PRIVATE_PATH = new RegExp(PRIVATE_PATH_SOURCE, "i");

export function isPrivatePath(path: string): boolean {
    let plain = path;
    try {
        plain = decodeURIComponent(path);
    } catch {
        // a broken %xx: test it as it came
    }
    return PRIVATE_PATH.test(plain);
}
