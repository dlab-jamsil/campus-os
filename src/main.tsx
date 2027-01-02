import React, { useEffect, useLayoutEffect, useState } from "react";
import { lazyWithRetry } from "./shared/lib/lazy-with-retry";
import { createApiClient } from "./shared/api/api-client";
import { createParentSessionService } from "./entities/parent/api/parent-session-service";
import { readParentEntry } from "./app/parent-entry";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, Navigate, Route, RouterProvider, Routes, useLocation } from "react-router-dom";
import { CommandFeedbackContext, createCommandFeedback } from "./shared/lib/command-feedback";
import { isKioskModeActive } from "./app/kiosk-mode";
import { applyBrandTheme } from "./shared/config/brand";
import { LegacyCurriculumEntryPage } from "./pages/curriculum/LegacyCurriculumEntryPage";
import "./styles/index.css";
import { LoadingSkeleton } from "./shared/ui/LoadingSkeleton";
import { ConfirmationProvider } from "./shared/ui/useConfirmation";
import { UnsavedChangesProvider } from "./shared/ui/useUnsavedChanges";
import { PageErrorBoundary, PageLoadRecovery, PageLoadSuccess } from "./app/PageErrorBoundary";

const initialParentService = createParentSessionService(createApiClient({ baseUrl: "/api" }), readParentEntry(window.location, window.history));
const ParentApp = lazyWithRetry(() => import("./app/ParentApp").then(module => ({ default: module.ParentApp })));

const App = lazyWithRetry(() => import("./app/App").then(module => ({ default: module.App })));
const KioskApp = lazyWithRetry(() => import("./app/KioskApp").then(module => ({ default: module.KioskApp })));
const PythonPracticeConnectApp = lazyWithRetry(() => import("./app/PythonPracticeConnectApp").then(module => ({ default: module.PythonPracticeConnectApp })));
const PublicCurriculumApp = lazyWithRetry(() => import("./app/PublicCurriculumApp").then(module => ({ default: module.PublicCurriculumApp })));

function RootRoutes() {
  const location = useLocation();
  const [parentService, setParentService] = useState(initialParentService);
  useEffect(() => {
    const reopen = () => {
      if (!/^\/parent(?:\/|$)/.test(window.location.pathname) || !new URLSearchParams(window.location.hash.slice(1)).has("key")) return;
      parentService.clear();
      const key = readParentEntry(window.location, window.history);
      setParentService(createParentSessionService(createApiClient({ baseUrl: "/api" }), key));
    };
    window.addEventListener("hashchange", reopen);
    return () => window.removeEventListener("hashchange", reopen);
  }, [parentService]);
  const [feedback] = useState(createCommandFeedback);
  useLayoutEffect(() => feedback.reset(), [feedback, location.key]);
  const legacyCurriculum = /^\/curriculum-guide(?:\/|\/index\.html)?$/.test(location.pathname);
  const publicCurriculum = legacyCurriculum || /^\/public\/campuses\/[^/]+\/curriculum\/?$/.test(location.pathname);
  if (legacyCurriculum) return <LegacyCurriculumEntryPage />;
  if (isKioskModeActive() && location.pathname !== "/kiosk" && !publicCurriculum && !/^\/parent(?:\/|$)/.test(location.pathname)) return <Navigate replace to="/kiosk" />;
  return <CommandFeedbackContext.Provider value={feedback}><React.Suspense fallback={<LoadingSkeleton variant="page" label="화면을 불러오는 중" />}><Routes><Route element={<><ParentApp service={parentService} /><PageLoadSuccess /></>} path="/parent/*" /><Route element={<><PublicCurriculumApp /><PageLoadSuccess /></>} path="/public/campuses/:campusId/curriculum" /><Route element={<><KioskApp /><PageLoadSuccess /></>} path="/kiosk" /><Route element={<><PythonPracticeConnectApp studio /><PageLoadSuccess /></>} path="/connect/ai-studio" /><Route element={<><PythonPracticeConnectApp /><PageLoadSuccess /></>} path="/connect/python-practice" /><Route element={<App />} path="*" /></Routes></React.Suspense></CommandFeedbackContext.Provider>;
}

applyBrandTheme();
const rootElement = document.getElementById("root")!;
const rootStore = globalThis as typeof globalThis & { __campusOsRoot?: ReturnType<typeof ReactDOM.createRoot> };
const appRoot = rootStore.__campusOsRoot ?? ReactDOM.createRoot(rootElement);
rootStore.__campusOsRoot = appRoot;
const router = createBrowserRouter([{ path: "*", element: <ConfirmationProvider><UnsavedChangesProvider><PageLoadRecovery><PageErrorBoundary><RootRoutes /></PageErrorBoundary></PageLoadRecovery></UnsavedChangesProvider></ConfirmationProvider> }]);

appRoot.render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
