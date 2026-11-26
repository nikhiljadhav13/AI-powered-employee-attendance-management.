import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import API from '../services/api';

function Register() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        employeeId: '',
        password: ''
    });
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
            const response = await API.post('/auth/register', formData);
            setMessage(response.data.message);
            setTimeout(() => navigate('/login'), 1500);
        } catch (error) {
            setMessage(
                error.response?.data?.message ||
                'Registration failed. Please try again.'
            );
        } finally {
            setLoading(false);
        }
    };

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
                    <span className="story-kicker"><span /> A BETTER WAY TO WORK</span>
                    <h2>Your next<br />chapter starts <em>here.</em></h2>
                    <p>Join your team in one calm, clear space for attendance and everything around it.</p>

                    <div className="story-card story-card-welcome">
                        <div className="welcome-orbit">
                            <span className="orbit-inner">✳</span>
                        </div>
                        <span className="story-card-label">A FRESH START</span>
                        <strong>Good work begins<br />with a good day.</strong>
                        <span className="welcome-caption">Your time, made a little simpler.</span>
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
                        <span className="eyebrow">LET'S GET YOU SET UP</span>
                        <h1>Create your account</h1>
                        <p>Just a few details and you're ready to go.</p>
                    </div>

                    <form className="auth-form" onSubmit={handleSubmit}>
                        <div className="field-group">
                            <label htmlFor="register-name">Full name</label>
                            <input
                                id="register-name"
                                type="text"
                                name="name"
                                placeholder="Your name"
                                value={formData.name}
                                onChange={handleChange}
                                autoComplete="name"
                                required
                            />
                        </div>
                        <div className="field-group">
                            <label htmlFor="register-email">Work email</label>
                            <input
                                id="register-email"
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
                            <label htmlFor="register-employee-id">Employee ID</label>
                            <input
                                id="register-employee-id"
                                type="text"
                                name="employeeId"
                                placeholder="e.g. EMP-1042"
                                value={formData.employeeId}
                                onChange={handleChange}
                                autoComplete="off"
                                required
                            />
                        </div>
                        <div className="field-group">
                            <label htmlFor="register-password">Create password</label>
                            <input
                                id="register-password"
                                type="password"
                                name="password"
                                placeholder="At least 6 characters"
                                value={formData.password}
                                onChange={handleChange}
                                autoComplete="new-password"
                                minLength={6}
                                required
                            />
                        </div>
                        <button className="primary-button" type="submit" disabled={loading}>
                            {loading ? 'Creating account…' : 'Create account'}
                            {!loading && <span aria-hidden="true">→</span>}
                        </button>
                    </form>

                    {message && <p className="form-message" role="status">{message}</p>}

                    <p className="auth-switch">
                        Already have an account? <Link to="/login">Sign in <span aria-hidden="true">→</span></Link>
                    </p>
                    <p className="auth-legal">By continuing, you agree to your organization's workplace policies.</p>
                </div>
            </section>
        </main>
    );
}

export default Register;
