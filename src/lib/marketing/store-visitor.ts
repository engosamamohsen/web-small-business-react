// Google keeps its visitor number in the cookie `_ga` of the whole platform domain, so every store on *.cashierthru.com
// would report the same visitor. Here the store's saved Google Analytics IDs get a number of this store only, in `ct_ga`
// on the store's own host (docs/marketing-events.md, "One visitor number per store"). A merchant's own domain needs none
// of this. The server decides: Astro.locals.platformHost, set by the middleware.
import { pasted, usesTagManager, type GoogleChannel } from "./one-sender";
import type { TrackingItem } from "@/lib/tracking/providers";

/**
 * Argument of Google's `set` command. It must be printed BEFORE the `js` command: Google's tag starts there and ignores
 * these settings in `config`. The number is stated, not only its cookie: the merchant's own Google tag may start first,
 * and ours would then take that tag's shared number over.
 * A cookie in a form we do not know is left to Google's tag: a new number on every page would be worse than none.
 * One object per page: two saved IDs of one store share the store's number.
 */
export const STORE_VISITOR =
    "window.ctVisitor=window.ctVisitor||(function(c,o){" +
    "var m=/(?:^|; )ct_ga=([^;]*)/.exec(c),n=m&&/^GA1\\.\\d+\\.(\\d+\\.\\d+)$/.exec(m[1]);" +
    "if(n||!m)o.client_id=n?n[1]:Math.floor(Math.random()*2147483647)+1+'.'+Math.floor(Date.now()/1000);" +
    "return o})(document.cookie,{cookie_domain:'none',cookie_prefix:'ct'})";

/**
 * On the shared data layer the command would also change the merchant's own Google tags, which is not ours to do. So there
 * it is only given when our tag is the only Google tag.
 */
export function hasStoreVisitor(items: TrackingItem[], channel: GoogleChannel, platformHost: boolean): boolean {
    return platformHost && (channel === "ctLayer" || (!usesTagManager(items) && !/googletagmanager\.com|google-analytics\.com/.test(pasted(items))));
}
