
import { createContext, useState, useEffect } from 'react';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [employee, setEmployee] = useState(null);
    const [token, setToken] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);

    const clearSession = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('employee');
        setToken(null);
        setEmployee(null);
    };

    useEffect(() => {
        const handleUnauthorized = () => clearSession();
        window.addEventListener('auth:unauthorized', handleUnauthorized);

        try {
            const savedToken = localStorage.getItem('token');
            const savedEmployee = localStorage.getItem('employee');

            if (savedToken && savedEmployee) {
                const parsedEmployee = JSON.parse(savedEmployee);
                if (
                    parsedEmployee &&
                    typeof parsedEmployee === 'object' &&
                    ['admin', 'employee'].includes(parsedEmployee.role)
                ) {
                    setToken(savedToken);
                    setEmployee(parsedEmployee);
                } else {
                    clearSession();
                }
            } else {
                clearSession();
            }
        } catch {
            clearSession();
        } finally {
            setAuthLoading(false);
        }

        return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
    }, []);

    const login = (employeeData, jwtToken) => {
        localStorage.setItem('token', jwtToken);
        localStorage.setItem('employee', JSON.stringify(employeeData));

        setToken(jwtToken);
        setEmployee(employeeData);
    };

    const logout = () => {
        clearSession();
    };

    return (
        <AuthContext.Provider
            value={{
                employee,
                token,
                login,
                logout,
                authLoading,
                isAuthenticated: !!token
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};
