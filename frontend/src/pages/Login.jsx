import { useState, useContext } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';

function Login() {
    const navigate = useNavigate();
    const { employee, isAuthenticated, authLoading, login } = useContext(AuthContext);
    const [formData, setFormData] = useState({ email: '', password: '' });
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    const handleChange = (event) => {
        setFormData({
            ...formData,
            [event.target.name]: event.target.value
        });
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setLoading(true);
        setMessage('');

        try {
            const response = await API.post('/auth/login', formData);
            const { employee: account, token } = response.data;

            if (!token || !account || !['admin', 'employee'].includes(account.role)) {
                throw new Error('The server returned an invalid account role.');
            }

            login(account, token);
            navigate(account.role === 'admin' ? '/admin/dashboard' : '/dashboard', { replace: true });
        } catch (error) {
            setMessage(
                error.response?.data?.message ||
                error.message ||
                'Login failed. Please try again.'
            );
        } finally {
            setLoading(false);
        }
    };

    if (authLoading) {
        return (
            <main className="dashboard-loading">
                <span className="loading-mark" aria-hidden="true">…</span>
                <p>Restoring your session…</p>
            </main>
        );
    }

    if (isAuthenticated) {
        return <Navigate to={employee?.role === 'admin' ? '/admin/dashboard' : '/dashboard'} replace />;
    }

    return (
        <main className="auth-page">
            <section className="auth-story" aria-label="About daymark">
                <Link className="brand brand-light" to="/login" aria-label="daymark home">
                    <span className="brand-mark">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M12 3v9l6.4 3.7M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                        </svg>
                    </span>
                    <span>daymark<span className="brand-period">.</span></span>
                </Link>

                <div className="story-content">
                    <span className="story-kicker"><span /> YOUR WORKDAY, IN SYNC</span>
                    <h2>Make every<br />workday <em>count.</em></h2>
                    <p>A simpler way to stay on top of your time, attendance, and the work that matters.</p>

                    <div className="story-card">
                        <div className="story-card-top">
                            <span className="story-card-label">YOUR DAY AT A GLANCE</span>
                            <span className="story-live"><span /> LIVE</span>
                        </div>
                        <div className="story-clock">09<span>:</span>41</div>
                        <div className="story-timeline">
                            <span className="timeline-dot" />
                            <span className="timeline-line" />
                            <span className="timeline-dot timeline-dot-muted" />
                        </div>
                        <div className="story-card-bottom">
                            <span><strong>Clock in</strong><small>Start your day</small></span>
                            <span className="story-next"><strong>Clock out</strong><small>When you're done</small></span>
                        </div>
                    </div>
                </div>

                <p className="story-footer">A little more focus. A lot less busywork.</p>
            </section>

            <section className="auth-panel">
                <div className="auth-panel-inner">
                    <div className="mobile-brand">
                        <span className="brand-mark">
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M12 3v9l6.4 3.7M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                            </svg>
                        </span>
                        daymark<span className="brand-period">.</span>
                    </div>

                    <div className="auth-heading">
                        <span className="eyebrow">WELCOME BACK</span>
                        <h1>Sign in to your account</h1>
                        <p>Good to have you back. Let's get to it.</p>
                    </div>

                    <form className="auth-form" onSubmit={handleSubmit}>
                        <div className="field-group">
                            <label htmlFor="login-email">Work email</label>
                            <input
                                id="login-email"
                                type="email"
                                name="email"
                                placeholder="you@company.com"
                                value={formData.email}
                                onChange={handleChange}
                                autoComplete="email"
                                required
                            />
                        </div>
                        <div className="field-group">
                            <div className="field-label-row">
                                <label htmlFor="login-password">Password</label>
                            </div>
                            <input
                                id="login-password"
                                type="password"
                                name="password"
                                placeholder="Enter your password"
                                value={formData.password}
                                onChange={handleChange}
                                autoComplete="current-password"
                                required
                            />
                        </div>
                        <button className="primary-button" type="submit" disabled={loading}>
                            {loading ? 'Signing in…' : 'Sign in'}
                            {!loading && <span aria-hidden="true">→</span>}
                        </button>
                    </form>

                    {message && <p className="form-message" role="status">{message}</p>}

                    <p className="auth-switch">Need an account? Contact your administrator.</p>
                    <p className="auth-legal">By continuing, you agree to your organization's workplace policies.</p>
                </div>
            </section>
        </main>
    );
}

export default Login;
