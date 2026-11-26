
import { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';

function ProtectedRoute({ children }) {
    const { employee, isAuthenticated, authLoading } = useContext(AuthContext);

    if (authLoading) {
        return (
            <main className="dashboard-loading">
                <span className="loading-mark" aria-hidden="true">…</span>
                <p>Restoring your session…</p>
            </main>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    if (employee?.role !== 'employee') {
        return <Navigate to={employee?.role === 'admin' ? '/admin/dashboard' : '/login'} replace />;
    }

    return children;
}

export default ProtectedRoute;
