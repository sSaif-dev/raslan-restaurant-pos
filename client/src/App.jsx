import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/auth-context';
import { OrdersProvider } from './contexts/orders-context';
import { CallerIdProvider } from './contexts/caller-id-context';
import { Sidebar } from './components/sidebar';
import { ToasterProvider } from './components/ToasterProvider';
import Calculator from './components/Calculator';
import CallerIdPopups from './components/caller-id-popups';

// Pages
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import OrdersPage from './pages/dashboard/OrdersPage';
import ProductsPage from './pages/dashboard/ProductsPage';
import CategoriesPage from './pages/dashboard/CategoriesPage';
import CustomersPage from './pages/dashboard/CustomersPage';
import DriversPage from './pages/dashboard/DriversPage';
import ReportsPage from './pages/dashboard/ReportsPage';
import UsersPage from './pages/dashboard/UsersPage';
import NewOrderPage from './pages/dashboard/NewOrderPage';
import DeliveryZonesPage from './pages/dashboard/DeliveryZonesPage';
import ShiftManagementPage from './pages/dashboard/ShiftManagementPage';
import AddonsPage from './pages/dashboard/AddonsPage';
import ActivityLogPage from './pages/dashboard/ActivityLogPage';
import ShiftLogPage from './pages/dashboard/ShiftLogPage';
import PrintersPage from './pages/dashboard/PrintersPage';
import StaffSettlementsPage from './pages/dashboard/StaffSettlementsPage';

const getDefaultRouteForRole = (role) => {
    const normalizedRole = (role || '').toLowerCase();

    if (normalizedRole === 'cashier' || normalizedRole === 'takeaway' || normalizedRole === 'callcenter') {
        return '/dashboard/new-order';
    }

    if (normalizedRole === 'admin' || normalizedRole === 'superadmin') {
        return '/dashboard/shift-management';
    }

    return '/dashboard';
};

const DashboardLayout = ({ children }) => {
    const { user, loading } = useAuth();
    const navigate = useNavigate();
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

    useEffect(() => {
        if (!loading && !user) {
            navigate('/');
        }
    }, [user, loading, navigate]);

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (!user) return null;

    return (
        <OrdersProvider>
            <CallerIdProvider>
                <div className="min-h-screen bg-background relative">
                    <Sidebar isCollapsed={isSidebarCollapsed} setIsCollapsed={setIsSidebarCollapsed} />
                    <CallerIdPopups />
                    <main className={`min-h-screen transition-all duration-300 ${isSidebarCollapsed ? 'mr-16' : 'mr-64'}`}>
                        {children}
                    </main>
                </div>
            </CallerIdProvider>
        </OrdersProvider>
    );
};

const ProtectedDashboardPage = ({ route, children }) => {
    const { user, hasAccess } = useAuth();

    if (!user) {
        return <Navigate to="/" replace />;
    }

    if (!hasAccess(route)) {
        return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
    }

    return (
        <DashboardLayout>
            {children}
        </DashboardLayout>
    );
};

const AppContent = () => {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <Routes>
            <Route
                path="/"
                element={
                    user 
                        ? <Navigate to={getDefaultRouteForRole(user.role)} replace />
                        : <LoginPage />
                }
            />
            <Route
                path="/dashboard"
                element={
                    user && ['cashier', 'takeaway', 'callcenter'].includes((user.role || '').toLowerCase()) ? (
                        <Navigate to="/dashboard/new-order" replace />
                    ) : (
                        <ProtectedDashboardPage route="/dashboard">
                            <DashboardPage />
                        </ProtectedDashboardPage>
                    )
                }
            />
            <Route
                path="/dashboard/orders"
                element={
                    <ProtectedDashboardPage route="/dashboard/orders">
                        <OrdersPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/products"
                element={
                    <ProtectedDashboardPage route="/dashboard/products">
                        <ProductsPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/categories"
                element={
                    <ProtectedDashboardPage route="/dashboard/categories">
                        <CategoriesPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/addons"
                element={
                    <ProtectedDashboardPage route="/dashboard/addons">
                        <AddonsPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/customers"
                element={
                    <ProtectedDashboardPage route="/dashboard/customers">
                        <CustomersPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/drivers"
                element={
                    <ProtectedDashboardPage route="/dashboard/drivers">
                        <DriversPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/staff-settlements"
                element={
                    <ProtectedDashboardPage route="/dashboard/staff-settlements">
                        <StaffSettlementsPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/shift-management"
                element={
                    <ProtectedDashboardPage route="/dashboard/shift-management">
                        <ShiftManagementPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/reports"
                element={
                    <ProtectedDashboardPage route="/dashboard/reports">
                        <ReportsPage key="reports-normal" />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/reports/print"
                element={
                    <ProtectedDashboardPage route="/dashboard/reports/print">
                        <ReportsPage key="reports-print" printMode={true} />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/delivery-zones"
                element={
                    <ProtectedDashboardPage route="/dashboard/delivery-zones">
                        <DeliveryZonesPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/users"
                element={
                    <ProtectedDashboardPage route="/dashboard/users">
                        <UsersPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/new-order"
                element={
                    <ProtectedDashboardPage route="/dashboard/new-order">
                        <NewOrderPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/activity-log"
                element={
                    <ProtectedDashboardPage route="/dashboard/activity-log">
                        <ActivityLogPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/shift-log"
                element={
                    <ProtectedDashboardPage route="/dashboard/shift-log">
                        <ShiftLogPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route
                path="/dashboard/printers"
                element={
                    <ProtectedDashboardPage route="/dashboard/printers">
                        <PrintersPage />
                    </ProtectedDashboardPage>
                }
            />
            <Route path="*" element={<div className="p-10">404 - Page Not Found</div>} />
        </Routes>
    );
};

const App = () => {
    return (
        <Router>
            <AuthProvider>
                <AppContent />
                <Calculator />
                <ToasterProvider />
            </AuthProvider>
        </Router>
    );
};

export default App;
