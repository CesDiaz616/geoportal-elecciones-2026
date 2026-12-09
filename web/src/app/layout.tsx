import type { Metadata } from "next";
import "./globals.css";
import "leaflet/dist/leaflet.css";

export const metadata: Metadata = {
  title: "Resultados electorales 2026 · Ecuador",
  description:
    "Tablero interactivo de resultados de las elecciones seccionales y CPCCS 2026: alcaldes por cantón, prefectos por provincia y organizaciones políticas.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full">
      <body className="h-full antialiased">{children}</body>
    </html>
  );
}
