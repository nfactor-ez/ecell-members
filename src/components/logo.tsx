import Image from "next/image";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <span className="brand-mark"><Image src="/ecell-logo.webp" alt="E-Cell MIT" width={22} height={22} priority /></span>
      {!compact && <span><b>E-CELL MIT</b><small>MEMBER OPERATIONS</small></span>}
    </div>
  );
}
