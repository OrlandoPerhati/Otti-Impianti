export type DesktopPhotoCanvasProps = {
  uri: string;
  label: string;
  zoom: number;
  onZoom: (zoom: number) => void;
  onLoad: () => void;
  onError: () => void;
};

// Metro selects DesktopPhotoCanvas.web.tsx for browsers.
export default function DesktopPhotoCanvas(_props: DesktopPhotoCanvasProps) {
  return null;
}
