/** Full protocol names — never abbreviate (HY2 / SS are not acceptable). */
const PROTOCOL_LABELS: Record<string, string> = {
  vless: "VLESS",
  hysteria2: "HYSTERIA2",
  tuic: "TUIC",
  anytls: "ANYTLS",
  trojan: "TROJAN",
  vmess: "VMESS",
  ss: "SHADOWSOCKS",
  shadowsocks: "SHADOWSOCKS",
  ss2022: "SS2022",
  snell: "SNELL",
  wireguard: "WIREGUARD",
  socks: "SOCKS5",
  socks5: "SOCKS5",
  http: "HTTP",
};

export function protocolLabel(protocol: string): string {
  return PROTOCOL_LABELS[protocol.toLowerCase()] ?? protocol.toUpperCase();
}

interface ProtocolTagProps {
  protocol: string;
  className?: string;
}

/** Restrained gray pill showing the full protocol name. */
export function ProtocolTag({ protocol, className }: ProtocolTagProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-ink-secondary ${
        className ?? ""
      }`}
    >
      {protocolLabel(protocol)}
    </span>
  );
}