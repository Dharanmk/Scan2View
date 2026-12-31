import { isIP } from "node:net";

/** Expands an IPv6 address and keeps its first four groups. */
function ipv6Network(address: string): string {
  // The URL parser normalizes case, zeros, and embedded IPv4 notation.
  const normalized = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const [head = "", tail] = normalized.split("::");
  const left = head.split(":").filter(Boolean);
  const right = tail?.split(":").filter(Boolean) ?? [];
  const zeros = Array<string>(tail === undefined ? 0 : 8 - left.length - right.length).fill("0");
  const groups = [...left, ...zeros, ...right];

  const isMappedIpv4 = groups.slice(0, 5).every((group) => group === "0") && groups[5] === "ffff";
  if (isMappedIpv4) {
    return groups
      .slice(6)
      .map((group) => Number.parseInt(group, 16))
      .flatMap((value) => [value >> 8, value & 255])
      .join(".");
  }
  return `${groups.slice(0, 4).join(":")}::/64`;
}

/**
 * Reads the visitor's address from the one header the host is known to set.
 * Returns null when there is none or it is not a single valid address.
 * IPv6 is reduced to its /64 network, since one visitor controls all of it.
 */
export function clientIpFromHeaders(
  headers: Headers,
  trustedHeader: string | undefined,
): string | null {
  const value = trustedHeader ? headers.get(trustedHeader)?.trim() : undefined;
  if (!value) return null;
  switch (isIP(value)) {
    case 4:
      return value;
    case 6:
      return value.includes("%") ? null : ipv6Network(value);
    default:
      return null;
  }
}
