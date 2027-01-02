import { ALLOWED_ASSET_HOSTS, type AssetUrl } from "../../config/assets";

export type FetchAnyHost = (url: string, timeoutMs: number) => Promise<Response>;
export type FetchAsset = (url: AssetUrl, timeoutMs: number) => Promise<Response>;

const HTTPS = "https://";

/**
 * AssetUrl keeps another host out at compile time; this keeps it out at run time too, where a
 * type can be claimed by a predicate that lies. The fetch handed on reaches the asset hosts only: a wrapper that is a reference monitor on the
 * one it wraps (Mettler, Wagner & Close, Joe-E, NDSS 2010, 5.5). It holds only while nothing below
 * the entrypoint can name the global fetch (Devriese, Birkedal & Piessens, EuroS&P 2016, section 2,
 * after Example 2), which effect/purity keeps.
 */
export function restrictToAssetHosts(fetchAnyHost: FetchAnyHost): FetchAnyHost {
  return (url, timeoutMs) => {
    const hostEnd = url.indexOf("/", HTTPS.length);
    const host = url.startsWith(HTTPS) && hostEnd > 0 ? url.slice(HTTPS.length, hostEnd) : "";
    if (!ALLOWED_ASSET_HOSTS.has(host)) {
      throw new Error(`許可されていないアセット取得元です: ${url}`);
    }
    return fetchAnyHost(url, timeoutMs);
  };
}
