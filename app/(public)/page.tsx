import Catalog from "@/components/catalog/Catalog";
import PreloaderGate from "@/components/preloader/PreloaderGate";

export default function Home() {
  return (
    <PreloaderGate>
      <Catalog />
    </PreloaderGate>
  );
}
