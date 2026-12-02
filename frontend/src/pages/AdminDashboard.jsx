import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';
import CompanyChat from '../components/CompanyChat';
import PrivateChat from '../components/PrivateChat';
import AIAssistant from '../components/AIAssistant';
import { ChatNotificationsContext } from '../context/ChatNotificationsContext';

const getCurrentMonth = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const getErrorMessage = (error, fallback) =>
    error.response?.data?.message || error.message || fallback;

const getValidLocation = (location) => {
    if (
        !Number.isFinite(location?.latitude) ||
        !Number.isFinite(location?.longitude) ||
        location.latitude < -90 ||
        location.latitude > 90 ||
        location.longitude < -180 ||
        location.longitude > 180
    ) {
        return null;
    }

    return location;
};

const formatDateTime = (value) => {
    if (!value) return '—';

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
    });
};

const formatAttendanceDate = (value) => {
    if (!value) return '—';

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
};

const formatAttendanceTime = (value) => {
    if (!value) return '—';

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit'
    });
};

function LocationCell({ location }) {
    const validLocation = getValidLocation(location);
    if (!validLocation) {
        return <span className="admin-muted">Not recorded</span>;
    }

    const coordinates = `${validLocation.latitude.toFixed(5)}, ${validLocation.longitude.toFixed(5)}`;
    return (
        <a
            className="admin-location-link"
            href={`https://www.google.com/maps?q=${validLocation.latitude},${validLocation.longitude}`}
            target="_blank"
            rel="noreferrer"
        >
            {coordinates}
        </a>
    );
}

function MapBounds({ markers }) {
    const map = useMap();

    useEffect(() => {
        if (markers.length === 1) {
            map.setView(markers[0].position, 15);
            return;
        }

        if (markers.length > 1) {
            const first = markers[0].position;
            const second = markers[1].position;
            if (first[0] === second[0] && first[1] === second[1]) {
                map.setView(first, 15);
            } else {
                map.fitBounds(markers.map((marker) => marker.position), { padding: [36, 36], maxZoom: 15 });
            }
        }
    }, [map, markers]);

    return null;
}

function LocationModal({ record, onClose }) {
    const punchInLocation = getValidLocation(record.punchIn?.location);
    const punchOutLocation = getValidLocation(record.punchOut?.location);
    const markers = useMemo(() => [
        punchInLocation && {
            label: 'Punch In',
            color: '#26945b',
            position: [punchInLocation.latitude, punchInLocation.longitude],
            location: punchInLocation
        },
        punchOutLocation && {
            label: 'Punch Out',
            color: '#d44747',
            position: [punchOutLocation.latitude, punchOutLocation.longitude],
            location: punchOutLocation
        }
    ].filter(Boolean), [punchInLocation, punchOutLocation]);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') onClose();
        };
        const previousOverflow = document.body.style.overflow;

        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [onClose]);

    const openGoogleMaps = (location) => {
        window.open(
            `https://www.google.com/maps?q=${location.latitude},${location.longitude}`,
            '_blank',
            'noopener,noreferrer'
        );
    };

    const renderLocationDetails = (label, location, color) => (
        <div className="location-detail" key={label}>
            <span className="location-marker-key">
                <span style={{ backgroundColor: color }} />
                {label}
            </span>
            {location ? (
                <>
                    <span className="location-detail-coordinates">
                        {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
                    </span>
                    <span className="location-detail-accuracy">
                        GPS accuracy: {Number.isFinite(location.accuracy) && location.accuracy >= 0
                            ? `±${Math.round(location.accuracy)} m`
                            : 'Unavailable'}
                    </span>
                    <button className="admin-secondary-button" type="button" onClick={() => openGoogleMaps(location)}>
                        Open in Google Maps
                    </button>
                </>
            ) : (
                <span className="location-detail-accuracy">Location not recorded</span>
            )}
        </div>
    );

    return (
        <div className="location-modal-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
        }}>
            <section
                className="location-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="location-modal-title"
            >
                <header className="location-modal-header">
                    <div>
                        <span className="admin-eyebrow">RECORDED GPS LOCATIONS</span>
                        <h2 id="location-modal-title">{record.employee?.name || 'Attendance'} location</h2>
                        <p>{formatDateTime(record.punchIn?.time)}</p>
                    </div>
                    <button className="location-modal-close" type="button" onClick={onClose} aria-label="Close location map">
                        ×
                    </button>
                </header>

                {markers.length ? (
                    <MapContainer
                        className="location-map"
                        center={markers[0].position}
                        zoom={15}
                        scrollWheelZoom
                    >
                        <TileLayer
                            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                        />
                        <MapBounds markers={markers} />
                        {markers.map((marker) => (
                            <CircleMarker
                                key={marker.label}
                                center={marker.position}
                                radius={10}
                                pathOptions={{
                                    color: '#ffffff',
                                    weight: 3,
                                    fillColor: marker.color,
                                    fillOpacity: 1
                                }}
                            >
                                <Popup>
                                    <strong>{marker.label}</strong><br />
                                    {marker.location.latitude.toFixed(6)}, {marker.location.longitude.toFixed(6)}
                                </Popup>
                            </CircleMarker>
                        ))}
                    </MapContainer>
                ) : (
                    <div className="location-map-empty">
                        No valid GPS coordinates were recorded for this attendance.
                    </div>
                )}

                <div className="location-details">
                    {renderLocationDetails('Punch In', punchInLocation, '#26945b')}
                    {renderLocationDetails('Punch Out', punchOutLocation, '#d44747')}
                </div>
            </section>
        </div>
    );
}

function AttendanceTable({ records, compact = false, onViewLocation }) {
    if (compact) {
        return (
            <div className="admin-table-wrap">
                <table className="admin-table admin-recent-table">
                    <thead>
                        <tr>
                            <th>Employee</th>
                            <th>Employee ID</th>
                            <th>Punch in</th>
                            <th>Status</th>
                            <th>Location</th>
                        </tr>
                    </thead>
                    <tbody>
                        {records.map((record) => (
                            <tr key={record._id}>
                                <td>{record.employee?.name || 'Employee unavailable'}</td>
                                <td>{record.employee?.employeeId || '—'}</td>
                                <td>{formatDateTime(record.punchIn?.time)}</td>
                                <td><span className="admin-status">{record.status || 'Recorded'}</span></td>
                                <td><button className="admin-location-action" type="button" onClick={() => onViewLocation(record)}>View Location</button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    }

    return (
        <div className="admin-table-wrap">
            <table className="admin-table admin-attendance-table">
                <thead>
                    <tr>
                        <th>Employee name</th>
                        <th>Employee ID</th>
                        <th>Email</th>
                        <th>Punch in time</th>
                        <th>Punch out time</th>
                        <th>Working hours</th>
                        <th>Status</th>
                        <th>Punch in GPS location</th>
                        <th>Punch out GPS location</th>
                        <th>Location map</th>
                    </tr>
                </thead>
                <tbody>
                    {records.map((record) => (
                        <tr key={record._id}>
                            <td>{record.employee?.name || 'Employee unavailable'}</td>
                            <td>{record.employee?.employeeId || '—'}</td>
                            <td>{record.employee?.email || '—'}</td>
                            <td>{formatDateTime(record.punchIn?.time)}</td>
                            <td>{record.punchOut?.time ? formatDateTime(record.punchOut.time) : 'Not punched out'}</td>
                            <td>{Number.isFinite(record.totalWorkingHours) ? record.totalWorkingHours.toFixed(2) : '—'}</td>
                            <td><span className="admin-status">{record.status || 'Recorded'}</span></td>
                            <td><LocationCell location={record.punchIn?.location} /></td>
                            <td><LocationCell location={record.punchOut?.location} /></td>
                            <td><button className="admin-location-action" type="button" onClick={() => onViewLocation(record)}>View Location</button></td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function AdminDashboard() {
    const { employee, logout } = useContext(AuthContext);
    const { unreadCount, unreadError } = useContext(ChatNotificationsContext);
    const location = useLocation();
    const navigate = useNavigate();
    const [month, setMonth] = useState(getCurrentMonth);
    const [records, setRecords] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [employeeCount, setEmployeeCount] = useState(null);
    const [attendanceLoading, setAttendanceLoading] = useState(true);
    const [attendanceError, setAttendanceError] = useState('');
    const [refreshVersion, setRefreshVersion] = useState(0);
    const [employeeListLoading, setEmployeeListLoading] = useState(true);
    const [employeeListError, setEmployeeListError] = useState('');
    const [employeeRefreshVersion, setEmployeeRefreshVersion] = useState(0);
    const [selectedAttendance, setSelectedAttendance] = useState(null);
    const [exporting, setExporting] = useState(false);
    const [exportFeedback, setExportFeedback] = useState({ type: '', message: '' });
    const [todayLabel] = useState(() =>
        new Date().toLocaleDateString(undefined, {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            year: 'numeric'
        }).toUpperCase()
    );
    const [employeeForm, setEmployeeForm] = useState({
        name: '',
        email: '',
        employeeId: '',
        password: ''
    });
    const [creatingEmployee, setCreatingEmployee] = useState(false);
    const [createError, setCreateError] = useState('');
    const [createSuccess, setCreateSuccess] = useState('');
    const [createdEmployee, setCreatedEmployee] = useState(null);
    const closeLocationModal = useCallback(() => setSelectedAttendance(null), []);

    const activeSection = location.pathname.endsWith('/employees')
        ? 'employees'
        : location.pathname.endsWith('/attendance')
            ? 'attendance'
            : location.pathname.endsWith('/ai-assistant')
                ? 'ai-assistant'
            : location.pathname.endsWith('/private-messages')
                ? 'private-messages'
            : location.pathname.endsWith('/chat')
                ? 'chat'
                : 'overview';

    useEffect(() => {
        const controller = new AbortController();

        const loadAttendance = async () => {
            if (activeSection === 'chat' || activeSection === 'private-messages' || activeSection === 'ai-assistant') return;

            setAttendanceLoading(true);
            setAttendanceError('');

            try {
                const response = await API.get('/admin/monthly-attendance', {
                    params: { month },
                    signal: controller.signal
                });

                if (!Array.isArray(response.data.records)) {
                    throw new Error('The attendance API returned an invalid response.');
                }

                setRecords(response.data.records);
            } catch (error) {
                if (error.name !== 'CanceledError' && error.name !== 'AbortError') {
                    setRecords([]);
                    setAttendanceError(getErrorMessage(error, 'Unable to load monthly attendance.'));
                }
            } finally {
                if (!controller.signal.aborted) {
                    setAttendanceLoading(false);
                }
            }
        };

        loadAttendance();
        return () => controller.abort();
    }, [activeSection, month, refreshVersion]);

    useEffect(() => {
        const controller = new AbortController();

        const loadEmployees = async () => {
            if (activeSection === 'chat' || activeSection === 'ai-assistant') return;

            setEmployeeListLoading(true);
            setEmployeeListError('');

            try {
                const response = await API.get('/admin/employees', {
                    signal: controller.signal
                });

                if (
                    !Array.isArray(response.data.employees) ||
                    !Number.isInteger(response.data.totalEmployees)
                ) {
                    throw new Error('The employee API returned an invalid response.');
                }

                setEmployees(response.data.employees);
                setEmployeeCount(response.data.totalEmployees);
            } catch (error) {
                if (error.name !== 'CanceledError' && error.name !== 'AbortError') {
                    setEmployees([]);
                    setEmployeeCount(null);
                    setEmployeeListError(getErrorMessage(error, 'Unable to load employees.'));
                }
            } finally {
                if (!controller.signal.aborted) {
                    setEmployeeListLoading(false);
                }
            }
        };

        loadEmployees();
        return () => controller.abort();
    }, [activeSection, employeeRefreshVersion]);

    if (location.pathname === '/admin' || location.pathname === '/admin/') {
        return <Navigate to="/admin/dashboard" replace />;
    }

    const handleLogout = () => {
        logout();
        navigate('/login', { replace: true });
    };

    const handleEmployeeChange = (event) => {
        setEmployeeForm({
            ...employeeForm,
            [event.target.name]: event.target.value
        });
    };

    const handleCreateEmployee = async (event) => {
        event.preventDefault();
        setCreatingEmployee(true);
        setCreateError('');
        setCreateSuccess('');
        setCreatedEmployee(null);

        try {
            const response = await API.post('/admin/create-employee', employeeForm);
            if (!response.data.employee) {
                throw new Error('The employee was created, but the server did not return employee details.');
            }

            setCreatedEmployee(response.data.employee);
            setCreateSuccess(response.data.message || 'Employee created successfully.');
            setEmployeeForm({ name: '', email: '', employeeId: '', password: '' });
            setEmployeeRefreshVersion((value) => value + 1);
        } catch (error) {
            setCreateError(getErrorMessage(error, 'Unable to create employee.'));
        } finally {
            setCreatingEmployee(false);
        }
    };

    const handleExportAttendance = async () => {
        setExportFeedback({ type: '', message: '' });

        if (attendanceError) {
            setExportFeedback({
                type: 'error',
                message: 'Attendance data could not be loaded, so it cannot be exported.'
            });
            return;
        }

        if (records.length === 0) {
            setExportFeedback({
                type: 'info',
                message: `No attendance records are available to export for ${month}.`
            });
            return;
        }

        setExporting(true);

        try {
            const XLSX = await import('xlsx');
            const columns = [
                'Employee Name',
                'Employee ID',
                'Email',
                'Attendance Date',
                'Punch In Time',
                'Punch Out Time',
                'Total Working Hours',
                'Attendance Status'
            ];
            const rows = records.map((record) => ({
                'Employee Name': record.employee?.name || '—',
                'Employee ID': record.employee?.employeeId || '—',
                Email: record.employee?.email || '—',
                'Attendance Date': formatAttendanceDate(record.punchIn?.time),
                'Punch In Time': formatAttendanceTime(record.punchIn?.time),
                'Punch Out Time': record.punchOut?.time
                    ? formatAttendanceTime(record.punchOut.time)
                    : 'Not punched out',
                'Total Working Hours': Number.isFinite(record.totalWorkingHours)
                    ? record.totalWorkingHours
                    : '—',
                'Attendance Status': record.status || 'Recorded'
            }));
            const worksheet = XLSX.utils.json_to_sheet(rows, { header: columns });
            worksheet['!cols'] = [
                { wch: 24 },
                { wch: 16 },
                { wch: 30 },
                { wch: 19 },
                { wch: 16 },
                { wch: 18 },
                { wch: 23 },
                { wch: 20 }
            ];
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance');

            const [year, selectedMonth] = month.split('-');
            const filename = `Attendance_${year}_${selectedMonth}.xlsx`;
            XLSX.writeFile(workbook, filename);
            setExportFeedback({
                type: 'success',
                message: `Exported ${rows.length} attendance ${rows.length === 1 ? 'record' : 'records'} to ${filename}.`
            });
        } catch (error) {
            setExportFeedback({
                type: 'error',
                message: getErrorMessage(error, 'Failed to export attendance records.')
            });
        } finally {
            setExporting(false);
        }
    };

    const initials = employee?.name
        ?.split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase() || 'A';

    const presentCount = records.filter((record) => record.status === 'Present').length;
    const completedCount = records.filter((record) => record.status === 'Completed').length;

    return (
        <div className="admin-shell">
            <aside className="admin-sidebar">
                <Link className="brand brand-light admin-brand" to="/admin/dashboard">
                    <span className="brand-mark" aria-hidden="true">D</span>
                    <span>daymark<span className="brand-period">.</span></span>
                </Link>
                <span className="admin-sidebar-label">ADMINISTRATION</span>
                <nav className="admin-nav" aria-label="Admin navigation">
                    <Link className={activeSection === 'overview' ? 'active' : ''} to="/admin/dashboard">
                        <span aria-hidden="true">▦</span> Overview
                    </Link>
                    <Link className={activeSection === 'employees' ? 'active' : ''} to="/admin/employees">
                        <span aria-hidden="true">♙</span> Employees
                    </Link>
                    <Link className={activeSection === 'attendance' ? 'active' : ''} to="/admin/attendance">
                        <span aria-hidden="true">◷</span> Attendance
                    </Link>
                    <Link className={activeSection === 'ai-assistant' ? 'active' : ''} to="/admin/ai-assistant">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M12 3.5v3m0 11v3M3.5 12h3m11 0h3M5.99 5.99l2.12 2.12m7.78 7.78 2.12 2.12m0-12.02-2.12 2.12m-7.78 7.78-2.12 2.12" />
                            <circle cx="12" cy="12" r="4.25" />
                        </svg>
                        AI Assistant
                    </Link>
                    <Link className={activeSection === 'chat' ? 'active' : ''} to="/admin/chat">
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
                    <Link className={activeSection === 'private-messages' ? 'active' : ''} to="/admin/private-messages">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.8-3.1A7.5 7.5 0 1 1 20 11.5Z" />
                            <path d="M9 11h.01m3 0h.01m3 0h.01" />
                        </svg>
                        Personal Messages
                    </Link>
                </nav>
                <div className="admin-sidebar-bottom">
                    <span className="admin-avatar">{initials}</span>
                    <span className="admin-sidebar-user">
                        <strong>{employee?.name || 'Administrator'}</strong>
                        <small>Administrator</small>
                    </span>
                    <button className="admin-logout-icon" onClick={handleLogout} type="button" aria-label="Log out">↗</button>
                </div>
            </aside>

            <main className="admin-main">
                <header className="admin-topbar">
                    <div>
                        <span className="admin-eyebrow">EMPLOYEE PUNCH SYSTEM</span>
                        <h1>{activeSection === 'employees' ? 'Employee management' : activeSection === 'attendance' ? 'Monthly attendance' : activeSection === 'ai-assistant' ? 'AI Assistant' : activeSection === 'chat' ? 'Company Group' : activeSection === 'private-messages' ? 'Personal Messages' : 'Admin overview'}</h1>
                    </div>
                    <div className="admin-topbar-user">
                        <span className="admin-avatar">{initials}</span>
                        <span><strong>{employee?.name || 'Administrator'}</strong><small>Administrator</small></span>
                        <button className="admin-logout-button" onClick={handleLogout} type="button">Log out</button>
                    </div>
                </header>

                <div className={`admin-content ${activeSection === 'chat' || activeSection === 'private-messages' || activeSection === 'ai-assistant' ? 'admin-content-chat' : ''}`}>
                    {activeSection === 'chat' ? (
                        <CompanyChat />
                    ) : activeSection === 'ai-assistant' ? (
                        <AIAssistant role="admin" employeeName={employee?.name} />
                    ) : activeSection === 'private-messages' ? (
                        <PrivateChat
                            mode="admin"
                            employees={employees}
                            employeesLoading={employeeListLoading}
                            employeesError={employeeListError}
                        />
                    ) : activeSection === 'employees' && (
                        <section className="admin-page-section">
                            <div className="admin-page-heading">
                                <div>
                                    <span className="admin-eyebrow">TEAM</span>
                                    <h2>Add an employee</h2>
                                    <p>Create employee credentials for your organization.</p>
                                </div>
                            </div>

                            <div className="admin-panel admin-create-panel">
                                <form className="admin-form" onSubmit={handleCreateEmployee}>
                                    <label>
                                        Employee name
                                        <input name="name" value={employeeForm.name} onChange={handleEmployeeChange} autoComplete="name" required />
                                    </label>
                                    <label>
                                        Work email
                                        <input name="email" type="email" value={employeeForm.email} onChange={handleEmployeeChange} autoComplete="email" required />
                                    </label>
                                    <label>
                                        Employee ID
                                        <input name="employeeId" value={employeeForm.employeeId} onChange={handleEmployeeChange} required />
                                    </label>
                                    <label>
                                        Initial password
                                        <input name="password" type="password" value={employeeForm.password} onChange={handleEmployeeChange} autoComplete="new-password" required />
                                    </label>
                                    <button className="admin-primary-button" type="submit" disabled={creatingEmployee}>
                                        {creatingEmployee ? 'Creating employee…' : 'Create employee'}
                                    </button>
                                </form>

                                {createError && <p className="admin-alert admin-alert-error" role="alert">{createError}</p>}
                                {createSuccess && <p className="admin-alert admin-alert-success" role="status">{createSuccess}</p>}
                                {createdEmployee && (
                                    <div className="created-employee" aria-live="polite">
                                        <h3>Employee created</h3>
                                        <dl>
                                            <div><dt>Name</dt><dd>{createdEmployee.name}</dd></div>
                                            <div><dt>Email</dt><dd>{createdEmployee.email}</dd></div>
                                            <div><dt>Employee ID</dt><dd>{createdEmployee.employeeId}</dd></div>
                                        </dl>
                                    </div>
                                )}
                            </div>

                            <section className="admin-panel admin-directory-panel" aria-labelledby="employee-directory-heading">
                                <div className="admin-panel-heading">
                                    <div>
                                        <span className="admin-eyebrow">YOUR TEAM</span>
                                        <h2 id="employee-directory-heading">Employee directory</h2>
                                    </div>
                                    <div className="admin-table-actions">
                                        <span className="record-count">
                                            {employeeListLoading
                                                ? 'Loading…'
                                                : employeeListError
                                                    ? 'Count unavailable'
                                                    : `${employeeCount} ${employeeCount === 1 ? 'employee' : 'employees'}`}
                                        </span>
                                        <button
                                            className="admin-secondary-button"
                                            type="button"
                                            onClick={() => setEmployeeRefreshVersion((value) => value + 1)}
                                            disabled={employeeListLoading}
                                        >
                                            {employeeListLoading ? 'Refreshing…' : 'Refresh'}
                                        </button>
                                    </div>
                                </div>

                                {employeeListError ? (
                                    <p className="admin-alert admin-alert-error" role="alert">{employeeListError}</p>
                                ) : employeeListLoading ? (
                                    <div className="admin-empty-state" role="status">Loading employees…</div>
                                ) : employees.length === 0 ? (
                                    <div className="admin-empty-state">No employees have been added yet.</div>
                                ) : (
                                    <div className="admin-table-wrap">
                                        <table className="admin-table admin-employee-table">
                                            <thead>
                                                <tr>
                                                    <th>Employee name</th>
                                                    <th>Employee ID</th>
                                                    <th>Email</th>
                                                    <th>Date added</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {employees.map((employeeRecord) => (
                                                    <tr key={employeeRecord._id}>
                                                        <td>{employeeRecord.name || '—'}</td>
                                                        <td>{employeeRecord.employeeId || '—'}</td>
                                                        <td>{employeeRecord.email || '—'}</td>
                                                        <td>{formatDateTime(employeeRecord.createdAt)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </section>
                        </section>
                    )}

                    {activeSection !== 'employees' && activeSection !== 'chat' && activeSection !== 'private-messages' && activeSection !== 'ai-assistant' && (
                        <>
                            <section className="admin-welcome">
                                <div>
                                    <span className="admin-eyebrow">{todayLabel}</span>
                                    <h2>Welcome back, {employee?.name?.trim().split(/\s+/)[0] || 'Admin'}.</h2>
                                    <p>Review your team’s attendance and employee activity.</p>
                                </div>
                                {activeSection === 'attendance' && (
                                    <div className="admin-attendance-actions">
                                        <button
                                            className="admin-secondary-button"
                                            type="button"
                                            onClick={() => {
                                                setExportFeedback({ type: '', message: '' });
                                                setRefreshVersion((value) => value + 1);
                                            }}
                                            disabled={attendanceLoading}
                                        >
                                            {attendanceLoading ? 'Refreshing…' : 'Refresh attendance'}
                                        </button>
                                        <button
                                            className="admin-export-button"
                                            type="button"
                                            onClick={handleExportAttendance}
                                            disabled={attendanceLoading || Boolean(attendanceError) || exporting}
                                        >
                                            {exporting ? 'Exporting…' : 'Export to Excel'}
                                        </button>
                                    </div>
                                )}
                            </section>

                            {activeSection === 'overview' && (
                                <section className="admin-stats-grid" aria-label="Monthly attendance summary">
                                    <article className="admin-stat-card">
                                        <span className="admin-stat-label">TOTAL EMPLOYEES</span>
                                        <strong>
                                            {employeeListLoading
                                                ? '…'
                                                : employeeListError
                                                    ? '—'
                                                    : employeeCount}
                                        </strong>
                                        <small>
                                            {employeeListError
                                                ? 'Unable to retrieve employee count'
                                                : 'Active employee accounts'}
                                        </small>
                                    </article>
                                    <article className="admin-stat-card">
                                        <span className="admin-stat-label">ATTENDANCE RECORDS</span>
                                        <strong>{attendanceLoading ? '…' : attendanceError ? '—' : records.length}</strong>
                                        <small>Selected month: {month}</small>
                                    </article>
                                    <article className="admin-stat-card">
                                        <span className="admin-stat-label">PRESENT RECORDS</span>
                                        <strong>{attendanceLoading || attendanceError ? '—' : presentCount}</strong>
                                        <small>Currently punched in / not completed</small>
                                    </article>
                                    <article className="admin-stat-card">
                                        <span className="admin-stat-label">COMPLETED PUNCHES</span>
                                        <strong>{attendanceLoading || attendanceError ? '—' : completedCount}</strong>
                                        <small>Clock-in and clock-out recorded</small>
                                    </article>
                                </section>
                            )}

                            <section className="admin-panel admin-records-panel">
                                <div className="admin-panel-heading">
                                    <div>
                                        <span className="admin-eyebrow">{activeSection === 'overview' ? 'LATEST ACTIVITY' : 'ATTENDANCE RECORDS'}</span>
                                        <h2>{activeSection === 'overview' ? 'Recent attendance' : `Attendance for ${month}`}</h2>
                                    </div>
                                    <div className="admin-table-actions">
                                        <label className="admin-month-label">
                                            Month
                                            <input
                                                type="month"
                                                value={month}
                                                onChange={(event) => {
                                                    setExportFeedback({ type: '', message: '' });
                                                    setMonth(event.target.value);
                                                }}
                                            />
                                        </label>
                                        {activeSection === 'overview' && <Link className="admin-view-all" to="/admin/attendance">View all <span aria-hidden="true">→</span></Link>}
                                    </div>
                                </div>

                                {activeSection === 'attendance' && exportFeedback.message && (
                                    <p
                                        className={`admin-alert ${exportFeedback.type === 'error'
                                            ? 'admin-alert-error'
                                            : exportFeedback.type === 'info'
                                                ? 'admin-alert-info'
                                                : 'admin-alert-success'}`}
                                        role={exportFeedback.type === 'error' ? 'alert' : 'status'}
                                    >
                                        {exportFeedback.message}
                                    </p>
                                )}
                                {attendanceError && <p className="admin-alert admin-alert-error" role="alert">{attendanceError}</p>}
                                {attendanceLoading ? (
                                    <div className="admin-empty-state" role="status">Loading attendance…</div>
                                ) : attendanceError ? null : records.length === 0 ? (
                                    <div className="admin-empty-state">No attendance records for {month}.</div>
                                ) : (
                                    <AttendanceTable
                                        records={activeSection === 'overview' ? records.slice(0, 5) : records}
                                        compact={activeSection === 'overview'}
                                        onViewLocation={setSelectedAttendance}
                                    />
                                )}
                            </section>
                        </>
                    )}
                </div>
            </main>
            {selectedAttendance && (
                <LocationModal record={selectedAttendance} onClose={closeLocationModal} />
            )}
        </div>
    );
}

export default AdminDashboard;
