import Image from "next/image";

export function BrandLogo({ size }: { size: number }) {
  return (
    <Image src="/het-logo.png" width={size} height={size}
      alt="HET Design & Construction Limited" className="shrink-0 rounded-full" />
  );
}
