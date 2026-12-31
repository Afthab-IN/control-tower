import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Shell } from './app/Shell';
import { AppProvider } from './app/store';
import { Overview } from './pages/Overview';
import { Signal } from './pages/Signal';

const Controls = lazy(() => import('./pages/Controls'));
const ControlDetail = lazy(() => import('./pages/ControlDetail'));
const Frameworks = lazy(() => import('./pages/Frameworks'));
const Crosswalk = lazy(() => import('./pages/Crosswalk'));
const EvidencePage = lazy(() => import('./pages/Evidence'));
const Risks = lazy(() => import('./pages/Risks'));
const Audit = lazy(() => import('./pages/Audit'));
const CalendarPage = lazy(() => import('./pages/Calendar'));
const Log = lazy(() => import('./pages/Log'));
const Report = lazy(() => import('./pages/Report'));
const About = lazy(() => import('./pages/About'));
const NotFound = lazy(() => import('./pages/NotFound'));

function Loading() {
  return (
    <div className="skeleton" aria-busy="true" aria-label="Loading">
      <div />
      <div />
      <div />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Signal />} />
            <Route path="operational-overview" element={<Overview />} />
            <Route
              path="controls"
              element={
                <Suspense fallback={<Loading />}>
                  <Controls />
                </Suspense>
              }
            />
            <Route
              path="controls/:id"
              element={
                <Suspense fallback={<Loading />}>
                  <ControlDetail />
                </Suspense>
              }
            />
            <Route
              path="frameworks"
              element={
                <Suspense fallback={<Loading />}>
                  <Frameworks />
                </Suspense>
              }
            />
            <Route
              path="frameworks/:fw"
              element={
                <Suspense fallback={<Loading />}>
                  <Frameworks />
                </Suspense>
              }
            />
            <Route
              path="crosswalk"
              element={
                <Suspense fallback={<Loading />}>
                  <Crosswalk />
                </Suspense>
              }
            />
            <Route
              path="evidence"
              element={
                <Suspense fallback={<Loading />}>
                  <EvidencePage />
                </Suspense>
              }
            />
            <Route
              path="risks"
              element={
                <Suspense fallback={<Loading />}>
                  <Risks />
                </Suspense>
              }
            />
            <Route
              path="audit"
              element={
                <Suspense fallback={<Loading />}>
                  <Audit />
                </Suspense>
              }
            />
            <Route
              path="audit/:id"
              element={
                <Suspense fallback={<Loading />}>
                  <Audit />
                </Suspense>
              }
            />
            <Route
              path="calendar"
              element={
                <Suspense fallback={<Loading />}>
                  <CalendarPage />
                </Suspense>
              }
            />
            <Route
              path="log"
              element={
                <Suspense fallback={<Loading />}>
                  <Log />
                </Suspense>
              }
            />
            <Route
              path="report"
              element={
                <Suspense fallback={<Loading />}>
                  <Report />
                </Suspense>
              }
            />
            <Route
              path="about"
              element={
                <Suspense fallback={<Loading />}>
                  <About />
                </Suspense>
              }
            />
            <Route
              path="*"
              element={
                <Suspense fallback={<Loading />}>
                  <NotFound />
                </Suspense>
              }
            />
          </Route>
        </Routes>
      </AppProvider>
    </BrowserRouter>
  );
}
