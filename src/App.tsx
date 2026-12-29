import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { NotFound } from "./pages/NotFound";
import { Unauthorized } from "./pages/Unauthorized";
import { LandingPage } from "./pages/LandingPage";
import { SupportChatWidget } from "./components/SupportChatWidget";
import { SmoothScroll } from "./components/SmoothScroll";
import { shouldShowSupportChatWidget } from "./utils/chatbotVisibility";

// Route-Level Code Splitting for Dashboards & Complex Portal Views
const AdminDashboard = lazy(() => import("./pages/AdminDashboard").then((m) => ({ default: m.AdminDashboard })));
const UserManagement = lazy(() => import("./pages/admin/UserManagement").then((m) => ({ default: m.UserManagement })));
const TechnicianVerification = lazy(() => import("./pages/admin/TechnicianVerification").then((m) => ({ default: m.TechnicianVerification })));
const DispatcherManagement = lazy(() => import("./pages/admin/DispatcherManagement").then((m) => ({ default: m.DispatcherManagement })));
const AuditLog = lazy(() => import("./pages/admin/AuditLog").then((m) => ({ default: m.AuditLog })));
const AdminReports = lazy(() => import("./pages/admin/AdminReports").then((m) => ({ default: m.AdminReports })));
const LeaveApprovals = lazy(() => import("./pages/dispatcher/LeaveApprovals").then((m) => ({ default: m.LeaveApprovals })));

const DispatcherDashboard = lazy(() => import("./pages/dispatcher/DispatcherDashboard").then((m) => ({ default: m.DispatcherDashboard })));
const ServiceRequests = lazy(() => import("./pages/dispatcher/ServiceRequests").then((m) => ({ default: m.ServiceRequests })));
const WorkOrders = lazy(() => import("./pages/dispatcher/WorkOrders").then((m) => ({ default: m.WorkOrders })));
const TechnicianRoster = lazy(() => import("./pages/dispatcher/TechnicianRoster").then((m) => ({ default: m.TechnicianRoster })));
const ZoneAvailability = lazy(() => import("./pages/dispatcher/ZoneAvailability").then((m) => ({ default: m.ZoneAvailability })));
const DispatcherSchedule = lazy(() => import("./pages/dispatcher/DispatcherSchedule").then((m) => ({ default: m.DispatcherSchedule })));
const DispatchAuditLog = lazy(() => import("./pages/dispatcher/DispatchAuditLog").then((m) => ({ default: m.DispatchAuditLog })));

const TechnicianDashboard = lazy(() => import("./pages/TechnicianDashboard").then((m) => ({ default: m.TechnicianDashboard })));
const MyJobs = lazy(() => import("./pages/technician/MyJobs").then((m) => ({ default: m.MyJobs })));
const SkillPassport = lazy(() => import("./pages/technician/SkillPassport").then((m) => ({ default: m.SkillPassport })));
const LeaveRequests = lazy(() => import("./pages/technician/LeaveRequests").then((m) => ({ default: m.LeaveRequests })));

const CustomerDashboard = lazy(() => import("./pages/CustomerDashboard").then((m) => ({ default: m.CustomerDashboard })));
const NewServiceRequest = lazy(() => import("./pages/customer/NewServiceRequest").then((m) => ({ default: m.NewServiceRequest })));
const RequestHistory = lazy(() => import("./pages/customer/RequestHistory").then((m) => ({ default: m.RequestHistory })));
const FacilityAssets = lazy(() => import("./pages/customer/FacilityAssets").then((m) => ({ default: m.FacilityAssets })));
const CustomerInvoices = lazy(() => import("./pages/customer/CustomerInvoices").then((m) => ({ default: m.CustomerInvoices })));
const Checkout = lazy(() => import("./pages/customer/Checkout").then((m) => ({ default: m.Checkout })));
const SslcommerzGateway = lazy(() =>
  import("./pages/customer/SslcommerzGateway").then((m) => ({ default: m.SslcommerzGateway }))
);
const MessagesPage = lazy(() =>
  import("./pages/shared/MessagesPage").then((m) => ({ default: m.MessagesPage }))
);

import { VoltOpsLoadingMark } from "./components/VoltOpsLoadingMark";

const RouteLoadingFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-[var(--bg-base)]">
    <VoltOpsLoadingMark size="md" message="Loading VoltOps Module..." />
  </div>
);

// This one component is the ONLY place that decides "which dashboard does
// this role see at '/'". If we ever add a 5th role, we add one line here —
// not one change in every page that redirects after login.
// For logged-out visitors, it renders the public LandingPage directly.
function HomeRedirect() {
  const { user, isLoading } = useAuth();

  if (isLoading) return null;
  if (!user) return <LandingPage />;

  switch (user.role) {
    case "ADMIN":
      return <AdminDashboard />;
    case "DISPATCHER":
      return <DispatcherDashboard />;
    case "TECHNICIAN":
      return <TechnicianDashboard />;
    case "CUSTOMER":
      return <CustomerDashboard />;
    default:
      return <Navigate to="/unauthorized" replace />;
  }
}

function ScopedSupportChatWidget() {
  const location = useLocation();
  const { user, isLoading } = useAuth();
  if (!shouldShowSupportChatWidget(location.pathname, user?.role, isLoading)) {
    return null;
  }
  return <SupportChatWidget />;
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <SmoothScroll />
        <AuthProvider>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/unauthorized" element={<Unauthorized />} />
              <Route path="/payment/sslcommerz-gateway" element={<SslcommerzGateway />} />

              <Route path="/" element={<HomeRedirect />} />

              {/* Direct paths are also guarded by role, in case we link to them
                  directly later (e.g. from a notification). */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <UserManagement />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/technicians"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <TechnicianVerification />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/dispatchers"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <DispatcherManagement />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/audit"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AuditLog />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/reports"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AdminReports />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/messages"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <MessagesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dispatcher"
                element={
                  <ProtectedRoute allowedRoles={["DISPATCHER"]}>
                    <DispatcherDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dispatcher/requests"
                element={
                  <ProtectedRoute allowedRoles={["DISPATCHER"]}>
                    <ServiceRequests />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dispatcher/work-orders"
                element={
                  <ProtectedRoute allowedRoles={["DISPATCHER"]}>
                    <WorkOrders />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dispatcher/technicians"
                element={
                  <ProtectedRoute allowedRoles={["DISPATCHER"]}>
                    <TechnicianRoster />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dispatcher/availability"
                element={
                  <ProtectedRoute allowedRoles={["DISPATCHER"]}>
                    <ZoneAvailability />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dispatcher/schedule"
                element={
                  <ProtectedRoute allowedRoles={["DISPATCHER"]}>
                    <DispatcherSchedule />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dispatcher/audit"
                element={
                  <ProtectedRoute allowedRoles={["DISPATCHER"]}>
                    <DispatchAuditLog />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dispatcher/leave"
                element={
                  <ProtectedRoute allowedRoles={["DISPATCHER"]}>
                    <LeaveApprovals />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dispatcher/messages"
                element={
                  <ProtectedRoute allowedRoles={["DISPATCHER"]}>
                    <MessagesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/technician"
                element={
                  <ProtectedRoute allowedRoles={["TECHNICIAN"]}>
                    <TechnicianDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/technician/jobs"
                element={
                  <ProtectedRoute allowedRoles={["TECHNICIAN"]}>
                    <MyJobs />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/technician/skills"
                element={
                  <ProtectedRoute allowedRoles={["TECHNICIAN"]}>
                    <SkillPassport />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/technician/leave"
                element={
                  <ProtectedRoute allowedRoles={["TECHNICIAN"]}>
                    <LeaveRequests />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/technician/messages"
                element={
                  <ProtectedRoute allowedRoles={["TECHNICIAN"]}>
                    <MessagesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer"
                element={
                  <ProtectedRoute allowedRoles={["CUSTOMER"]}>
                    <CustomerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/new-request"
                element={
                  <ProtectedRoute allowedRoles={["CUSTOMER"]}>
                    <NewServiceRequest />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/history"
                element={
                  <ProtectedRoute allowedRoles={["CUSTOMER"]}>
                    <Navigate to="/customer?view=all" replace />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/assets"
                element={
                  <ProtectedRoute allowedRoles={["CUSTOMER"]}>
                    <FacilityAssets />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/invoices"
                element={
                  <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                    <CustomerInvoices />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/messages"
                element={
                  <ProtectedRoute allowedRoles={["CUSTOMER"]}>
                    <MessagesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/checkout"
                element={
                  <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                    <Checkout />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<NotFound />} />
            </Routes>
            <ScopedSupportChatWidget />
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
