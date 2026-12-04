import Image from "next/image";

interface CrestProps {
  className?: string;
  strokeWidth?: number;
}

/** Minimalist club crest outline — a shield with a rising "V" (Nacional) and a star. */
export function Crest({ className }: CrestProps) {
  return (
    <Image
      src="/logo.png"
      alt="Logo"
      width={96}
      height={128}
      className={
        className
          ? `${className} object-contain`
          : "h-12 w-auto object-contain"
      }
    />
  );
}
