/** Only recovery routes can supply a PKCE code; arbitrary links are ignored. */
export function recoveryCodeFromUrl(value: string, expectedWebOrigin?: string): string | null {
  try {
    const url=new URL(value);
    if (expectedWebOrigin && url.origin!==expectedWebOrigin) return null;
    if (!["https:","http:","ottoimpianti:","exp:","exps:"].includes(url.protocol)) return null;
    const route=(url.protocol==="ottoimpianti:"?url.hostname+url.pathname:url.pathname).replace(/\/+$/,"");
    if (!/(^|\/)recover-password$/.test(route)) return null;
    const code=url.searchParams.get("code");
    return code&&code.length<=2048?code:null;
  } catch {return null;}
}
