import { useState, useEffect, useContext } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import API from '../services/api';
import { AuthContext } from '../context/AuthContext';
import getLocation from '../utils/getLocation';
import Navbar from '../components/Navbar';
import CompanyChat from '../components/CompanyChat';
import PrivateChat from '../components/PrivateChat';
import AIAssistant from '../components/AIAssistant';
import { ChatNotificationsContext } from '../context/ChatNotificationsContext';

function LocationDetails({ location }) {
    const hasCoordinates =
        Number.isFinite(location?.latitude) &&
        Number.isFinite(location?.longitude) &&
        location.latitude >= -90 &&
        location.latitude <= 90 &&
        location.longitude >= -180 &&
        location.longitude <= 180;

    if (!hasCoordinates) {
        return <span className="muted-cell">Not recorded</span>;
    }

    const coordinates = `${location.latitude},${location.longitude}`;

    return (
        <a
            className="location-link"
            href={`https://www.google.com/maps?q=${coordinates}`}
            target="_blank"
            rel="noreferrer"
        >
            <span>{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</span>
            {Number.isFinite(location.accuracy) && (
                <small>±{Math.round(location.accuracy)} m accuracy</small>
            )}
        </a>
    );
}

function Dashboard() {
    const { employee: authenticatedEmployee, logout } = useContext(AuthContext);
    const { unreadCount, unreadError } = useContext(ChatNotificationsContext);
    const location = useLocation();
    const navigate = useNavigate();
    const isChatPage = location.pathname === '/chat';
    const isPersonalChatPage = location.pathname === '/personal-chat';
    const isAIAssistantPage = location.pathname === '/ai-assistant';
    const isOverviewPage = location.pathname === '/dashboard';
    const isMessagingPage = isChatPage || isPersonalChatPage || isAIAssistantPage;
    const [employee, setEmployee] = useState(null);
    const [isPunchedIn, setIsPunchedIn] = useState(false);
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);
    const [message, setMessage] = useState('');
    const [history, setHistory] = useState([]);

    const fetchDashboard = async () => {
        try {
            const employeeResponse = await API.get('/dashboard');
            setEmployee(employeeResponse.data.employee);

            const attendanceResponse = await API.get('/attendance/status');
            setIsPunchedIn(attendanceResponse.data.isPunchedIn);

            const historyResponse = await API.get('/attendance/history');
            setHistory(historyResponse.data.history);
        } catch (error) {
            setMessage(
                error.response?.data?.message ||
                'Unable to fetch dashboard data'
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!isMessagingPage) fetchDashboard();
    }, [isMessagingPage]);

    const handlePunch = async () => {
        try {
            setProcessing(true);
            setMessage('');
            const location = await getLocation();
            const endpoint = isPunchedIn
                ? '/attendance/punch-out'
                : '/attendance/punch-in';
            const response = await API.post(endpoint, location);
            setMessage(response.data.message);
            await fetchDashboard();
        } catch (error) {
            setMessage(
                error.response?.data?.message ||
                error.message ||
                `Punch ${isPunchedIn ? 'out' : 'in'} failed`
            );
        } finally {
            setProcessing(false);
        }
    };

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    if (loading && !isMessagingPage) {
        return (
            <main className="dashboard-loading">
                <span className="loading-mark">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12 3v9l6.4 3.7M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                    </svg>
                </span>
                <p>Getting your workspace ready…</p>
            </main>
        );
    }

    const displayName = employee?.name?.trim().split(/\s+/)[0] || 'there';
    const today = new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric'
    });
    const hoursRecorded = history.reduce(
        (total, record) => total + (Number(record.totalWorkingHours) || 0),
        0
    );

    return (
        <div className="workspace">
            <aside className="sidebar">
                <Link className="brand brand-light sidebar-brand" to="/dashboard">
                    <span className="brand-mark">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M12 3v9l6.4 3.7M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                        </svg>
                    </span>
                    <span>daymark<span className="brand-period">.</span></span>
                </Link>
                <span className="sidebar-label">WORKSPACE</span>
                <nav className="side-nav" aria-label="Main navigation">
                    <Link
                        className={`side-nav-link ${isOverviewPage ? 'active' : ''}`}
                        to="/dashboard"
                        aria-current={isOverviewPage ? 'page' : undefined}
                    >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <rect x="3" y="3" width="7" height="7" rx="1.5" />
                            <rect x="14" y="3" width="7" height="7" rx="1.5" />
                            <rect x="3" y="14" width="7" height="7" rx="1.5" />
                            <rect x="14" y="14" width="7" height="7" rx="1.5" />
                        </svg>
                        Overview
                    </Link>
                    <Link
                        className={`side-nav-link ${isChatPage ? 'active' : ''}`}
                        to="/chat"
                        aria-current={isChatPage ? 'page' : undefined}
                    >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.8-3.1A7.5 7.5 0 1 1 20 11.5Z" />
                        </svg>
                        Chat
                        {unreadCount > 0 && (
                            <span className="chat-unread-badge" aria-label={`${unreadCount} unread messages`}>
                                {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                        )}
                        {unreadError && (
                            <span className="chat-unread-error" role="status" aria-label="Unread count unavailable" title={unreadError}>!</span>
                        )}
                    </Link>
                    <Link
                        className={`side-nav-link ${isPersonalChatPage ? 'active' : ''}`}
                        to="/personal-chat"
                        aria-current={isPersonalChatPage ? 'page' : undefined}
                    >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.8-3.1A7.5 7.5 0 1 1 20 11.5Z" />
                            <path d="M9 11h.01m3 0h.01m3 0h.01" />
                        </svg>
                        Personal Chat
                    </Link>
                    <Link
                        className={`side-nav-link ${isAIAssistantPage ? 'active' : ''}`}
                        to="/ai-assistant"
                        aria-current={isAIAssistantPage ? 'page' : undefined}
                    >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M12 3.5v3m0 11v3M3.5 12h3m11 0h3M5.99 5.99l2.12 2.12m7.78 7.78 2.12 2.12m0-12.02-2.12 2.12m-7.78 7.78-2.12 2.12" />
                            <circle cx="12" cy="12" r="4.25" />
                        </svg>
                        AI Assistant
                    </Link>
                </nav>

                <div className="sidebar-bottom">
                    <div className="sidebar-help-icon">?</div>
                    <div>
                        <strong>Need a hand?</strong>
                        <span>Your team is here to help.</span>
                    </div>
                </div>
            </aside>

            <main className="dashboard-main" id="overview">
                <Navbar
                    employee={employee || authenticatedEmployee}
                    onLogout={handleLogout}
                    title={isAIAssistantPage ? 'AI Assistant' : isPersonalChatPage ? 'Personal Chat' : isChatPage ? 'Company Group' : 'My dashboard'}
                />

                <div className={`dashboard-content ${isMessagingPage ? 'dashboard-content-chat' : ''}`}>
                    {isAIAssistantPage
                        ? <AIAssistant role="employee" employeeName={employee?.name || authenticatedEmployee?.name} />
                        : isChatPage
                            ? <CompanyChat />
                            : isPersonalChatPage
                                ? <PrivateChat mode="employee" />
                                : <>
                    <section className="welcome-row">
                        <div>
                            <span className="eyebrow">{today.toUpperCase()}</span>
                            <h2>Good day, {displayName}<span className="greeting-dot">.</span></h2>
                            <p>Here's what's happening with your workday.</p>
                        </div>
                        <div className={`today-pill ${isPunchedIn ? 'is-working' : ''}`}>
                            <span />
                            {isPunchedIn ? 'You’re clocked in' : 'You’re not clocked in'}
                        </div>
                    </section>

                    {message && (
                        <div className="dashboard-message" role="status">
                            <span>{message}</span>
                            <button type="button" onClick={() => setMessage('')} aria-label="Dismiss message">×</button>
                        </div>
                    )}

                    <section className="stats-grid" aria-label="Attendance summary">
                        <article className="stat-card stat-card-status">
                            <div className="stat-card-top">
                                <span className="stat-icon status-icon">
                                    <svg viewBox="0 0 24 24" aria-hidden="true">
                                        <path d="M12 3v9l6.4 3.7M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                                    </svg>
                                </span>
                                <span className="stat-overline">TODAY’S STATUS</span>
                            </div>
                            <strong className="stat-value">{isPunchedIn ? 'In progress' : 'Not started'}</strong>
                            <span className="stat-caption">{isPunchedIn ? 'Your workday is underway' : 'Clock in when you’re ready'}</span>
                        </article>
                        <article className="stat-card">
                            <div className="stat-card-top">
                                <span className="stat-icon records-icon">
                                    <svg viewBox="0 0 24 24" aria-hidden="true">
                                        <path d="M8 3h8l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h3Zm7 1v4h4M8 13h8M8 17h8" />
                                    </svg>
                                </span>
                                <span className="stat-overline">ATTENDANCE RECORDS</span>
                            </div>
                            <strong className="stat-value">{history.length}</strong>
                            <span className="stat-caption">Records in your history</span>
                        </article>
                        <article className="stat-card">
                            <div className="stat-card-top">
                                <span className="stat-icon hours-icon">
                                    <svg viewBox="0 0 24 24" aria-hidden="true">
                                        <circle cx="12" cy="12" r="9" />
                                        <path d="M12 7v5l3 2" />
                                    </svg>
                                </span>
                                <span className="stat-overline">HOURS RECORDED</span>
                            </div>
                            <strong className="stat-value">{hoursRecorded.toFixed(1)}<small> hrs</small></strong>
                            <span className="stat-caption">Across all recorded days</span>
                        </article>
                    </section>

                    <section className="attendance-card" aria-labelledby="attendance-title">
                        <div className="attendance-copy">
                            <span className="section-kicker">TIME & ATTENDANCE</span>
                            <h3 id="attendance-title">{isPunchedIn ? 'You’re on the clock.' : 'Ready when you are.'}</h3>
                            <p>
                                {isPunchedIn
                                    ? 'Your time is being tracked. Remember to clock out when you finish.'
                                    : 'Clock in to start tracking your workday. Allow location access when prompted to record each punch.'}
                            </p>
                            <button
                                className={`punch-button ${isPunchedIn ? 'punch-out-button' : ''}`}
                                onClick={handlePunch}
                                disabled={processing}
                                type="button"
                            >
                                <svg viewBox="0 0 24 24" aria-hidden="true">
                                    {isPunchedIn
                                        ? <><rect x="5" y="5" width="14" height="14" rx="3" /><path d="M9 9h6v6H9z" /></>
                                        : <><circle cx="12" cy="12" r="9" /><path d="M12 8v8m-4-4h8" /></>}
                                </svg>
                                {processing
                                    ? 'Please wait…'
                                    : isPunchedIn
                                        ? 'Clock out'
                                        : 'Clock in'}
                                {!processing && <span aria-hidden="true">→</span>}
                            </button>
                        </div>
                        <div className={`attendance-visual ${isPunchedIn ? 'visual-active' : ''}`} aria-hidden="true">
                            <div className="visual-ring visual-ring-outer" />
                            <div className="visual-ring visual-ring-inner" />
                            <div className="visual-clock">
                                <svg viewBox="0 0 24 24">
                                    <path d="M12 3v9l6.4 3.7M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                                </svg>
                            </div>
                            <span className="visual-spark spark-one">✳</span>
                            <span className="visual-spark spark-two">✳</span>
                        </div>
                    </section>

                    <section className="history-section" id="attendance-history">
                        <div className="history-heading">
                            <div>
                                <span className="section-kicker">YOUR TIME, AT A GLANCE</span>
                                <h3>Attendance history</h3>
                            </div>
                            <span className="record-count">{history.length} {history.length === 1 ? 'record' : 'records'}</span>
                        </div>

                        {history.length === 0 ? (
                            <div className="empty-history">
                                <span className="empty-history-icon">
                                    <svg viewBox="0 0 24 24" aria-hidden="true">
                                        <circle cx="12" cy="12" r="9" />
                                        <path d="M12 7v5l3 2" />
                                    </svg>
                                </span>
                                <strong>Your history starts here</strong>
                                <p>Your attendance records will show up after your first workday.</p>
                            </div>
                        ) : (
                            <div className="history-table-wrap">
                                <table className="history-table">
                                    <thead>
                                        <tr>
                                            <th>Date</th>
                                            <th>Clock in</th>
                                            <th>Clock in location</th>
                                            <th>Clock out</th>
                                            <th>Clock out location</th>
                                            <th>Hours</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {history.map((record, index) => (
                                            <tr key={record._id || record.punchIn?.time || index}>
                                                <td className="date-cell">
                                                    {record.punchIn?.time
                                                        ? new Date(record.punchIn.time).toLocaleDateString(undefined, {
                                                            month: 'short',
                                                            day: 'numeric',
                                                            year: 'numeric'
                                                        })
                                                        : '—'}
                                                </td>
                                                <td>{record.punchIn?.time
                                                    ? new Date(record.punchIn.time).toLocaleTimeString(undefined, {
                                                        hour: 'numeric',
                                                        minute: '2-digit'
                                                    })
                                                    : '—'}</td>
                                                <td className="location-cell">
                                                    <LocationDetails location={record.punchIn?.location} />
                                                </td>
                                                <td>{record.punchOut?.time
                                                    ? new Date(record.punchOut.time).toLocaleTimeString(undefined, {
                                                        hour: 'numeric',
                                                        minute: '2-digit'
                                                    })
                                                    : <span className="muted-cell">In progress</span>}</td>
                                                <td className="location-cell">
                                                    <LocationDetails location={record.punchOut?.location} />
                                                </td>
                                                <td>{record.totalWorkingHours ?? '—'}</td>
                                                <td>
                                                    <span className={`record-status ${record.status === 'Present' ? 'status-present' : ''}`}>
                                                        <span />
                                                        {record.status || 'Recorded'}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>

                    <footer className="dashboard-footer">
                        <span>{employee?.employeeId ? `Employee ID · ${employee.employeeId}` : 'Your personal workspace'}</span>
                        <span>Made for a better workday <span className="footer-spark">✳</span></span>
                    </footer>
                    </>}
                </div>
            </main>
        </div>
    );
}

export default Dashboard;
