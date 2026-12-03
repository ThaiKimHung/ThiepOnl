import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Home from './pages/Home';
import Gallery from './pages/Gallery';
import TemplatePreview from './pages/TemplatePreview';
import GuestView from './pages/GuestView';

const RenderSurface = lazy(() => import('./export/RenderSurface'));
const Editor = lazy(() => import('./pages/Editor'));
const Manage = lazy(() => import('./pages/Manage'));
const PhotoUpload = lazy(() => import('./pages/photos/PhotoUpload'));
const PhotoWall = lazy(() => import('./pages/photos/PhotoWall'));
const PrintQr = lazy(() => import('./pages/photos/PrintQr'));
const SlideshowEditor = lazy(() => import('./slideshow/SlideshowEditor'));
const LedEditor = lazy(() => import('./led/LedEditor'));
const LedPlayer = lazy(() => import('./led/LedPlayer'));

export default function App() {
  return (
    <Suspense fallback={<div className="page-loading">Đang tải…</div>}>
      <Routes>
        <Route path="/__render/:id" element={<RenderSurface />} />
        <Route path="/" element={<Home />} />
        <Route path="/mau" element={<Gallery />} />
        <Route path="/mau/:id" element={<TemplatePreview />} />
        <Route path="/mau/invio/:id" element={<TemplatePreview />} />
        <Route path="/soan/:slug" element={<Editor />} />
        <Route path="/quan-ly/:slug" element={<Manage />} />
        <Route path="/t/:slug" element={<GuestView />} />
        <Route path="/anh/:slug" element={<PhotoUpload />} />
        <Route path="/tuong-anh/:slug" element={<PhotoWall />} />
        <Route path="/in-qr/:slug" element={<PrintQr />} />
        <Route path="/trinh-chieu/:slug" element={<SlideshowEditor />} />
        <Route path="/led/:slug" element={<LedEditor />} />
        <Route path="/led/:slug/chieu" element={<LedPlayer />} />
        <Route path="*" element={<div className="page-loading">Không tìm thấy trang</div>} />
      </Routes>
    </Suspense>
  );
}
