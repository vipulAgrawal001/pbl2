import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CompareProvider } from './context/CompareContext';
import { ToastProvider } from './context/ToastContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CompareTray } from './components/CompareTray';
import { LandingPage } from './pages/LandingPage';
import { AssessmentPage } from './pages/AssessmentPage';
import { HospitalsPage } from './pages/HospitalsPage';
import { ComparePage } from './pages/ComparePage';
import { HospitalDetailPage } from './pages/HospitalDetailPage';
import { DoctorProfilePage } from './pages/DoctorProfilePage';
import { BookingPage } from './pages/BookingPage';
import { EmergencyPage } from './pages/EmergencyPage';
import { AmbulanceTrackPage } from './pages/AmbulanceTrackPage';
import { AuthPage } from './pages/AuthPage';
import { PatientDashboardPage } from './pages/PatientDashboardPage';
import { DoctorPortalPage } from './pages/DoctorPortalPage';
import { HospitalAdminPage } from './pages/HospitalAdminPage';
import SuperAdminPage from './pages/SuperAdminPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <CompareProvider>
            <ScrollToTop />
            <div className="min-h-screen flex flex-col bg-[#F7FAFC] text-[#172B4D]">
              <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#1769AA] focus:text-white focus:rounded-lg"
              >
                Skip to main content
              </a>
              <Navbar />
              <main id="main-content" className="flex-1">
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/assessment" element={<AssessmentPage />} />
                  <Route path="/hospitals" element={<HospitalsPage />} />
                  <Route path="/compare" element={<ComparePage />} />
                  <Route path="/hospitals/:slug" element={<HospitalDetailPage />} />
                  <Route path="/doctors/:id" element={<DoctorProfilePage />} />
                  <Route path="/book/:doctorId" element={<BookingPage />} />
                  <Route path="/emergency" element={<EmergencyPage />} />
                  <Route path="/ambulance/:code" element={<AmbulanceTrackPage />} />
                  <Route path="/auth" element={<AuthPage />} />
                  <Route path="/dashboard" element={<PatientDashboardPage />} />
                  <Route path="/doctor-portal" element={<DoctorPortalPage />} />
                  <Route path="/admin" element={<HospitalAdminPage />} />
                  <Route path="/super-admin" element={<SuperAdminPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </main>
              <CompareTray />
              <Footer />
            </div>
          </CompareProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
