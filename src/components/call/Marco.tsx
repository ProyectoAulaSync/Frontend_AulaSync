import type { ReactNode } from "react";

type Props = {
  /** Proporción ancho/alto del contenido. */
  proporcion?: number;
  className?: string;
  children: ReactNode;
};

/** Centra el contenido y lo hace tan grande como quepa sin deformarlo ni recortarlo (16:9 por defecto). */
export default function Marco({ proporcion = 16 / 9, className = "h-full w-full", children }: Props) {
  return (
    <div className={`flex min-h-0 min-w-0 items-center justify-center [container-type:size] ${className}`}>
      <div style={{ width: `min(100cqw, 100cqh * ${proporcion})`, aspectRatio: proporcion }}>{children}</div>
    </div>
  );
}
