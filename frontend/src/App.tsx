import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { BoothPage } from './pages/BoothPage';
import { GalleryPage } from './pages/GalleryPage';

// Loaded on demand: only this page needs the video-call library
const LdrPage = lazy(() => import('./pages/LdrPage'));

export default function App() {
  return (
    <BrowserRouter>
      <Navbar />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/booth" element={<BoothPage />} />
        <Route path="/ldr/:code?" element={<Suspense fallback={null}><LdrPage /></Suspense>} />
        <Route path="/gallery" element={<GalleryPage />} />
      </Routes>
    </BrowserRouter>
  );
}
