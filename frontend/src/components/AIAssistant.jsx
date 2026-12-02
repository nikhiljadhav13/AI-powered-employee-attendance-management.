import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import API from '../services/api';
import getLocation from '../utils/getLocation';
import './AIAssistant.css';

const markdownComponents = {
    table: ({ children }) => (
        <div className="ai-markdown-table-wrap">
            <table>{children}</table>
        </div>
    )
};

const employeePrompts = [
    'Check my attendance status.',
    'Punch me in.',
    'Show my attendance history.',
    'How many hours have I worked today?'
];

const adminPrompts = [
    'Show all employees.',
    'Show all attendance records.',
    'Who is absent today?',
    'Add a new employee.'
];

const formatDateTime = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? '—'
        : date.toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
};

const formatHours = (value) =>
    value == null || value === '' || !Number.isFinite(Number(value))
        ? '—'
        : `${Number(value).toFixed(2)} hrs`;

const shouldRequestLocation = (message) =>
    /\b(?:punch|clock)\s+(?:me\s+)?(?:in|out)\b|\b(?:start|begin|end|finish)\s+(?:my\s+)?(?:workday|shift)\b/i.test(message);

const getLocationError = (error) => {
    const message = error?.message || '';
    if (/denied|permission/i.test(message)) {
        return 'Location permission was denied. Allow location access in your browser to punch in or out.';
    }
    if (/unavailable/i.test(message)) {
        return 'Your location is unavailable right now. Check your device location settings and try again.';
    }
    if (/timed? ?out|timeout/i.test(message)) {
        return 'The location request timed out. Try again when you have a clearer GPS signal.';
    }
    return message || 'Unable to get your location. Check your browser and device location settings.';
};

function ResultTable({ columns, rows, rowKey }) {
    if (!rows.length) {
        return <div className="ai-result-empty">No records were found.</div>;
    }

    return (
        <div className="ai-result-table-wrap">
            <table className="ai-result-table">
                <thead>
                    <tr>{columns.map((column) => <th key={column.label}>{column.label}</th>)}</tr>
                </thead>
                <tbody>
                    {rows.map((row, index) => (
                        <tr key={rowKey(row, index)}>
                            {columns.map((column) => (
                                <td key={column.label}>{column.render(row)}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function MetricCard({ label, value, detail }) {
    return (
        <div className="ai-result-metric">
            <span>{label}:</span>
            <strong>{value}</strong>
            {detail && <small>{detail}</small>}
        </div>
    );
}

function StructuredResult({ role, action, result }) {
    if (!result || typeof result !== 'object') return null;

    if (result.success === false) {
        return (
            <div className="ai-result-card ai-result-card-error" role="alert">
                <strong>That request couldn’t be completed</strong>
                <p>{result.message || 'Please try again.'}</p>
            </div>
        );
    }

    if (role === 'employee') {
        if (typeof result.isPunchedIn === 'boolean') {
            return (
                <div className={`ai-result-card ai-status-card ${result.isPunchedIn ? 'is-punched-in' : ''}`}>
                    <span className="ai-result-label">CURRENT ATTENDANCE</span>
                    <strong>{result.isPunchedIn ? 'Punched in' : 'Punched out'}</strong>
                    {result.isPunchedIn && result.punchInTime && (
                        <p>Clocked in at {formatDateTime(result.punchInTime)}</p>
                    )}
                </div>
            );
        }

        if (action === 'punch_in' || action === 'punch_out') {
            const time = action === 'punch_in' ? result.punchInTime : result.punchOutTime;
            return (
                <div className={`ai-result-card ${result.success === false ? 'ai-result-card-error' : 'ai-success-card'}`}>
                    <strong>{result.success === false ? 'Punch unsuccessful' : action === 'punch_in' ? 'Punch-in recorded' : 'Punch-out recorded'}</strong>
                    {time && <p>{action === 'punch_in' ? 'Clocked in' : 'Clocked out'} at {formatDateTime(time)}</p>}
                    {action === 'punch_out' && result.totalWorkingHours != null && (
                        <p>Total working time: {formatHours(result.totalWorkingHours)}</p>
                    )}
                </div>
            );
        }

        if (Array.isArray(result.history)) {
            return (
                <ResultTable
                    columns={[
                        { label: 'Punch in', render: (row) => formatDateTime(row.punchInTime) },
                        { label: 'Punch out', render: (row) => formatDateTime(row.punchOutTime) },
                        { label: 'Hours', render: (row) => formatHours(row.totalWorkingHours) },
                        { label: 'Status', render: (row) => row.status || '—' }
                    ]}
                    rows={result.history}
                    rowKey={(row, index) => row._id || row.punchInTime || index}
                />
            );
        }

        if (
            action === 'get_today_attendance_summary' ||
            result.date != null ||
            result.totalRecords != null ||
            result.totalWorkingHours != null
        ) {
            return (
                <div className="ai-result-metrics">
                    <MetricCard label="WORKING HOURS" value={formatHours(result.totalWorkingHours)} detail={result.date || 'Today'} />
                    <MetricCard label="RECORDS TODAY" value={result.totalRecords ?? '—'} />
                    <MetricCard
                        label="ATTENDANCE STATUS"
                        value={typeof result.isPunchedIn === 'boolean'
                            ? result.isPunchedIn ? 'Punched in' : 'Punched out'
                            : typeof result.currentAttendanceStatus === 'boolean'
                                ? result.currentAttendanceStatus ? 'Punched in' : 'Punched out'
                                : 'Unavailable'}
                        detail={result.currentAttendanceStatusError || (result.currentAttendanceStatusUnavailable ? 'Status could not be loaded' : undefined)}
                    />
                </div>
            );
        }
    }

    if (role === 'admin') {
        if (Array.isArray(result.employees)) {
            const employees = result.employees;
            return (
                <ResultTable
                    columns={[
                        { label: 'Employee', render: (row) => row.name || '—' },
                        { label: 'Email', render: (row) => row.email || '—' },
                        { label: 'Employee ID', render: (row) => row.employeeId || '—' },
                        ...(action !== 'get_absent_employees'
                            ? [{ label: 'Role', render: (row) => row.role || 'employee' }]
                            : [])
                    ]}
                    rows={employees}
                    rowKey={(row, index) => row._id || row.employeeId || index}
                />
            );
        }

        if (Array.isArray(result.attendance)) {
            const attendance = result.attendance;
            return (
                <ResultTable
                    columns={[
                        { label: 'Employee', render: (row) => row.employee?.name || '—' },
                        { label: 'Employee ID', render: (row) => row.employee?.employeeId || '—' },
                        { label: 'Punch in', render: (row) => formatDateTime(row.punchIn?.time) },
                        { label: 'Punch out', render: (row) => formatDateTime(row.punchOut?.time) },
                        { label: 'Working hours', render: (row) => formatHours(row.totalWorkingHours) },
                        { label: 'Status', render: (row) => row.status || '—' }
                    ]}
                    rows={attendance}
                    rowKey={(row, index) => row._id || index}
                />
            );
        }

        if (result.employee && typeof result.employee === 'object') {
            const employee = result.employee;
            return (
                <div className="ai-result-card ai-success-card">
                    <span className="ai-result-label">EMPLOYEE CREATED</span>
                    <strong>{employee.name || 'New employee'}</strong>
                    <dl className="ai-employee-details">
                        <div><dt>Email</dt><dd>{employee.email || '—'}</dd></div>
                        <div><dt>Employee ID</dt><dd>{employee.employeeId || '—'}</dd></div>
                        <div><dt>Role</dt><dd>{employee.role || 'employee'}</dd></div>
                    </dl>
                </div>
            );
        }
    }

    return null;
}

function AssistantIcon({ small = false }) {
    return (
        <span className={`ai-assistant-icon ${small ? 'ai-assistant-icon-small' : ''}`} aria-hidden="true">
            <svg viewBox="0 0 24 24">
                <path d="M12 3.5v3m0 11v3M3.5 12h3m11 0h3M5.99 5.99l2.12 2.12m7.78 7.78 2.12 2.12m0-12.02-2.12 2.12m-7.78 7.78-2.12 2.12" />
                <circle cx="12" cy="12" r="4.25" />
            </svg>
        </span>
    );
}

function AIAssistant({ role, employeeName }) {
    const [messages, setMessages] = useState([]);
    const [draft, setDraft] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const messageListRef = useRef(null);
    const textareaRef = useRef(null);
    const isAdmin = role === 'admin';
    const prompts = isAdmin ? adminPrompts : employeePrompts;

    useEffect(() => {
        messageListRef.current?.scrollTo({
            top: messageListRef.current.scrollHeight,
            behavior: 'smooth'
        });
    }, [messages, isLoading]);

    const sendMessage = async (value) => {
        const message = value.trim();
        if (!message || isLoading) return;

        setDraft('');
        setIsLoading(true);
        setMessages((current) => [...current, {
            id: `${Date.now()}-user`,
            role: 'user',
            content: message,
            createdAt: new Date()
        }]);

        try {
            let payload = { message };
            if (!isAdmin && shouldRequestLocation(message)) {
                try {
                    payload = { ...payload, ...await getLocation() };
                } catch (error) {
                    throw new Error(getLocationError(error));
                }
            }

            const endpoint = isAdmin ? '/admin-ai/chat' : '/ai/chat';
            const response = await API.post(endpoint, payload);
            const data = response.data || {};
            let toolResult = data.toolResult;
            if (
                !isAdmin &&
                data.action === 'get_today_attendance_summary' &&
                toolResult &&
                toolResult.success !== false &&
                typeof toolResult.isPunchedIn !== 'boolean'
            ) {
                try {
                    const statusResponse = await API.get('/attendance/status');
                    const currentAttendanceStatus = statusResponse.data?.isPunchedIn;
                    toolResult = {
                        ...toolResult,
                        currentAttendanceStatus,
                        currentAttendanceStatusUnavailable: typeof currentAttendanceStatus !== 'boolean',
                        currentAttendanceStatusError: typeof currentAttendanceStatus !== 'boolean'
                            ? 'Attendance service returned an invalid status.'
                            : undefined
                    };
                } catch (error) {
                    toolResult = {
                        ...toolResult,
                        currentAttendanceStatusUnavailable: true,
                        currentAttendanceStatusError: error.response?.data?.message || error.message || 'Attendance status could not be loaded.'
                    };
                }
            }
            const content = typeof data.message === 'string' && data.message.trim()
                ? data.message
                : data.success === false
                    ? 'The request could not be completed.'
                    : 'The assistant returned no additional message.';

            setMessages((current) => [...current, {
                id: `${Date.now()}-assistant`,
                role: 'assistant',
                content,
                action: data.action,
                toolResult,
                failed: data.success === false,
                createdAt: new Date()
            }]);
        } catch (error) {
            setMessages((current) => [...current, {
                id: `${Date.now()}-assistant-error`,
                role: 'assistant',
                content: error.response?.data?.message || error.message || 'Unable to reach the AI assistant. Please try again.',
                failed: true,
                createdAt: new Date()
            }]);
        } finally {
            setIsLoading(false);
            textareaRef.current?.focus();
        }
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        sendMessage(draft);
    };

    const handleKeyDown = (event) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            sendMessage(draft);
        }
    };

    const clearConversation = () => {
        if (!isLoading) setMessages([]);
    };

    return (
        <section className={`ai-assistant ${isAdmin ? 'ai-assistant-admin' : ''}`} aria-label={`${isAdmin ? 'Admin' : 'Employee'} AI Assistant`}>
            <header className="ai-assistant-header">
                <div className="ai-assistant-heading">
                    <AssistantIcon />
                    <div>
                        <span className="ai-assistant-kicker">DAYMARK AI</span>
                        <h2>{isAdmin ? 'Admin Assistant' : 'Employee Assistant'}</h2>
                    </div>
                </div>
                <button className="ai-clear-button" type="button" onClick={clearConversation} disabled={!messages.length || isLoading}>
                    Clear chat
                </button>
            </header>

            <div className="ai-message-list" ref={messageListRef} aria-live="polite">
                {messages.length === 0 ? (
                    <div className="ai-welcome">
                        <AssistantIcon />
                        <span className="ai-assistant-kicker">YOUR WORKSPACE, SIMPLIFIED</span>
                        <h3>{isAdmin ? `How can I help${employeeName ? `, ${employeeName.split(' ')[0]}` : ''}?` : `Hello${employeeName ? `, ${employeeName.split(' ')[0]}` : ''}.`}</h3>
                        <p>{isAdmin
                            ? 'Ask me to review attendance, find employees, or add a new team member.'
                            : 'Ask about your attendance, work hours, or manage your workday with a quick message.'}</p>
                        <div className="ai-suggested-prompts">
                            {prompts.map((prompt) => (
                                <button key={prompt} type="button" onClick={() => sendMessage(prompt)} disabled={isLoading}>
                                    {prompt}<span aria-hidden="true">→</span>
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="ai-messages">
                        {messages.map((item) => (
                            <article className={`ai-message ai-message-${item.role}`} key={item.id}>
                                {item.role === 'assistant' && <AssistantIcon small />}
                                <div className={`ai-message-content ${item.failed ? 'ai-message-content-error' : ''}`}>
                                    <div className="ai-message-bubble">
                                        {item.toolResult && !(
                                            role === 'employee' &&
                                            item.action === 'get_attendance_history' &&
                                            item.toolResult.success !== false
                                        ) && (
                                            <StructuredResult role={role} action={item.action} result={item.toolResult} />
                                        )}
                                        {item.role === 'assistant' ? (
                                            <div className="ai-markdown">
                                                <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                                                    {item.content}
                                                </ReactMarkdown>
                                            </div>
                                        ) : (
                                            <p>{item.content}</p>
                                        )}
                                    </div>
                                    <time dateTime={new Date(item.createdAt).toISOString()}>
                                        {new Date(item.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                                    </time>
                                </div>
                            </article>
                        ))}
                        {isLoading && (
                            <article className="ai-message ai-message-assistant" role="status" aria-label="Assistant is responding">
                                <AssistantIcon small />
                                <div className="ai-typing-indicator"><i /><i /><i /></div>
                            </article>
                        )}
                    </div>
                )}
            </div>

            <form className="ai-composer" onSubmit={handleSubmit}>
                <label className="visually-hidden" htmlFor={`ai-message-${role}`}>Message the AI assistant</label>
                <textarea
                    id={`ai-message-${role}`}
                    ref={textareaRef}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={isAdmin ? 'Ask about your team or attendance…' : 'Ask about your attendance…'}
                    rows={1}
                    disabled={isLoading}
                />
                <div className="ai-composer-footer">
                    <span>Enter to send · Shift + Enter for a new line</span>
                    <button className="ai-send-button" type="submit" disabled={!draft.trim() || isLoading} aria-label="Send message">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M21 3 10.5 13.5M21 3l-6.7 18-3.8-7.5L3 9.7 21 3Z" />
                        </svg>
                    </button>
                </div>
            </form>
        </section>
    );
}

export default AIAssistant;
