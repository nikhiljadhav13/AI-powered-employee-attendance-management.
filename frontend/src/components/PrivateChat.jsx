import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';
import { ChatNotificationsContext } from '../context/ChatNotificationsContext';
import './PrivateChat.css';

const getId = (user) => {
    const id = user?._id || user?.id;
    return id ? String(id) : '';
};

const getMessageKey = (message) =>
    message?._id ||
    `${getId(message?.sender)}-${message?.createdAt || ''}-${message?.message || ''}`;

const mergeMessages = (current, incoming) => {
    const messagesById = new Map(current.map((message) => [getMessageKey(message), message]));

    incoming.forEach((message) => {
        if (
            message?.chatType === 'private' &&
            typeof message.message === 'string'
        ) {
            messagesById.set(getMessageKey(message), message);
        }
    });

    return [...messagesById.values()].sort(
        (first, second) => new Date(first.createdAt) - new Date(second.createdAt)
    );
};

const getErrorMessage = (error, fallback) =>
    error.response?.data?.message || error.message || fallback;

const getOtherParticipant = (message, currentUserId) => {
    const senderId = getId(message.sender);
    return senderId === currentUserId ? message.receiver : message.sender;
};

function PrivateChat({
    mode,
    employees = [],
    employeesLoading = false,
    employeesError = ''
}) {
    const { employee: currentUser, token } = useContext(AuthContext);
    const { socket } = useContext(ChatNotificationsContext);
    const currentUserId = getId(currentUser);
    const [selectedEmployee, setSelectedEmployee] = useState(null);
    const [adminId, setAdminId] = useState('');
    const [messages, setMessages] = useState([]);
    const [draft, setDraft] = useState('');
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState('');
    const [sendError, setSendError] = useState('');
    const [sending, setSending] = useState(false);
    const [connectionStatus, setConnectionStatus] = useState('connecting');
    const messageAreaRef = useRef(null);
    const shouldStickToLatestRef = useRef(true);
    const employeeId = mode === 'employee'
        ? currentUserId
        : getId(selectedEmployee);

    useEffect(() => {
        if (mode === 'employee') {
            setAdminId('');
            return undefined;
        }

        setAdminId('');
        return undefined;
    }, [employeeId, mode]);

    useEffect(() => {
        if (!employeeId) {
            setMessages([]);
            setHistoryLoading(false);
            setHistoryError('');
            return undefined;
        }

        let cancelled = false;
        const controller = new AbortController();

        const loadHistory = async () => {
            setMessages([]);
            setHistoryLoading(true);
            setHistoryError('');
            setSendError('');
            setDraft('');

            try {
                const response = await API.get(`/chat/private/${employeeId}`, {
                    signal: controller.signal
                });
                if (
                    response.data.success !== true ||
                    !Array.isArray(response.data.messages)
                ) {
                    throw new Error('The private chat history response was invalid.');
                }

                if (!cancelled) {
                    setMessages((current) => mergeMessages(current, response.data.messages));
                    if (mode === 'employee') {
                        const resolvedAdminId = response.data.adminId;
                        if (!resolvedAdminId) {
                            throw new Error('The server did not identify your administrator.');
                        }
                        setAdminId(String(resolvedAdminId));
                    }
                }
            } catch (error) {
                if (!cancelled && error.name !== 'CanceledError' && error.name !== 'AbortError') {
                    setHistoryError(getErrorMessage(error, 'Unable to load private messages.'));
                }
            } finally {
                if (!cancelled) setHistoryLoading(false);
            }
        };

        loadHistory();
        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [employeeId, mode]);

    useEffect(() => {
        if (!socket) {
            setConnectionStatus(token ? 'connecting' : 'disconnected');
            return undefined;
        }

        const handleConnect = () => {
            setConnectionStatus('connected');
            setSendError('');
        };
        const handleDisconnect = (reason) => {
            setConnectionStatus(reason === 'io client disconnect' ? 'disconnected' : 'reconnecting');
        };
        const handleConnectError = () => {
            setConnectionStatus(socket.active ? 'reconnecting' : 'error');
        };

        socket.on('connect', handleConnect);
        socket.on('disconnect', handleDisconnect);
        socket.on('connect_error', handleConnectError);
        if (socket.connected) handleConnect();

        return () => {
            socket.off('connect', handleConnect);
            socket.off('disconnect', handleDisconnect);
            socket.off('connect_error', handleConnectError);
        };
    }, [socket, token]);

    useEffect(() => {
        if (!socket) return undefined;

        const handlePrivateMessage = (message) => {
            if (
                message?.chatType !== 'private' ||
                typeof message.message !== 'string' ||
                !employeeId
            ) {
                return;
            }

            const senderId = getId(message.sender);
            const receiverId = getId(message.receiver);
            const isInConversation = mode === 'admin'
                ? [senderId, receiverId].includes(currentUserId) &&
                    [senderId, receiverId].includes(employeeId)
                : [senderId, receiverId].includes(currentUserId) &&
                    getOtherParticipant(message, currentUserId)?.role === 'admin';

            if (isInConversation) {
                setMessages((current) => mergeMessages(current, [message]));
            }
        };

        socket.on('receivePrivateMessage', handlePrivateMessage);
        return () => socket.off('receivePrivateMessage', handlePrivateMessage);
    }, [currentUserId, employeeId, mode, socket]);

    useLayoutEffect(() => {
        const messageArea = messageAreaRef.current;
        if (messageArea && shouldStickToLatestRef.current) {
            messageArea.scrollTo({ top: messageArea.scrollHeight, behavior: 'smooth' });
        }
    }, [messages, historyLoading]);

    const handleMessageAreaScroll = useCallback(() => {
        const messageArea = messageAreaRef.current;
        if (!messageArea) return;

        shouldStickToLatestRef.current =
            messageArea.scrollHeight - messageArea.scrollTop - messageArea.clientHeight < 100;
    }, []);

    const handleSend = (event) => {
        event.preventDefault();
        const message = draft.trim();
        if (!message || sending) return;

        if (message.length > 1000) {
            setSendError('Messages must be 1000 characters or fewer.');
            return;
        }

        const receiverId = mode === 'admin' ? employeeId : adminId;
        if (!receiverId) {
            setSendError('The administrator could not be identified. Reload the conversation and try again.');
            return;
        }
        if (!token || connectionStatus !== 'connected' || !socket?.connected) {
            setSendError('You are offline. Reconnect before sending your message.');
            return;
        }

        setSending(true);
        setSendError('');
        socket.timeout(10000).emit(
            'sendPrivateMessage',
            { receiverId, message },
            (timeoutError, response) => {
                setSending(false);

                if (timeoutError) {
                    setSendError('Your message could not be confirmed. Please try again.');
                    return;
                }
                if (response?.success !== true) {
                    setSendError(
                        (typeof response?.message === 'string' && response.message) ||
                        'The server could not send your message.'
                    );
                    return;
                }

                setDraft('');
                setSendError('');
            }
        );
    };

    const activeContact = mode === 'admin' ? selectedEmployee : null;
    const contactName = mode === 'admin'
        ? activeContact?.name || 'Select an employee'
        : 'Administrator';
    const displayedConnectionStatus = token ? connectionStatus : 'disconnected';

    return (
        <section className={`private-chat private-chat-${mode}`} aria-label={mode === 'admin' ? 'Personal messages' : 'Personal chat'}>
            {mode === 'admin' && (
                <aside className="private-chat-contacts" aria-label="Employees">
                    <div className="private-contacts-heading">
                        <div>
                            <span className="private-kicker">YOUR TEAM</span>
                            <h2>Employees</h2>
                        </div>
                        <span className="private-contact-count">{employees.length}</span>
                    </div>
                    {employeesError ? (
                        <p className="private-chat-error" role="alert">{employeesError}</p>
                    ) : employeesLoading ? (
                        <div className="private-chat-list-state" role="status">Loading employees…</div>
                    ) : employees.length === 0 ? (
                        <div className="private-chat-list-state">No employees available.</div>
                    ) : (
                        <div className="private-contact-list">
                            {employees.map((record) => {
                                const id = getId(record);
                                const initials = record.name
                                    ?.trim()
                                    .split(/\s+/)
                                    .slice(0, 2)
                                    .map((part) => part[0])
                                    .join('')
                                    .toUpperCase() || 'E';
                                const profileImage = record.profilePicture || record.avatar || record.photo;

                                return (
                                    <button
                                        className={`private-contact ${id === employeeId ? 'is-selected' : ''}`}
                                        key={id}
                                        type="button"
                                        onClick={() => setSelectedEmployee(record)}
                                        aria-current={id === employeeId ? 'true' : undefined}
                                    >
                                        {profileImage ? (
                                            <img className="private-contact-avatar" src={profileImage} alt="" />
                                        ) : (
                                            <span className="private-contact-avatar private-contact-initials" aria-hidden="true">
                                                {initials}
                                            </span>
                                        )}
                                        <span className="private-contact-copy">
                                            <strong>{record.name || 'Employee'}</strong>
                                            <span>{record.email || 'Email unavailable'}</span>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </aside>
            )}

            <div className="private-chat-conversation">
                <header className="private-chat-header">
                    <div className="private-contact-avatar private-header-avatar" aria-hidden="true">
                        {contactName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
                    </div>
                    <div className="private-chat-heading">
                        <span className="private-kicker">{mode === 'admin' ? 'PRIVATE CONVERSATION' : 'YOUR PRIVATE CONVERSATION'}</span>
                        <h2>{contactName}</h2>
                        {mode === 'admin' && activeContact?.email && <p>{activeContact.email}</p>}
                    </div>
                    <div className={`chat-connection-status is-${displayedConnectionStatus}`} role="status">
                        <span />
                        {displayedConnectionStatus === 'connected'
                            ? 'Connected'
                            : displayedConnectionStatus === 'connecting'
                                ? 'Connecting'
                                : displayedConnectionStatus === 'reconnecting'
                                    ? 'Reconnecting'
                                    : displayedConnectionStatus === 'error'
                                        ? 'Connection unavailable'
                                        : 'Disconnected'}
                    </div>
                </header>

                <div
                    className="private-chat-messages"
                    ref={messageAreaRef}
                    onScroll={handleMessageAreaScroll}
                    aria-live="polite"
                    aria-relevant="additions"
                >
                    {mode === 'admin' && !activeContact ? (
                        <div className="private-chat-state">
                            <strong>Choose an employee</strong>
                            <p>Select someone from your team to open a private conversation.</p>
                        </div>
                    ) : historyLoading && messages.length === 0 ? (
                        <div className="private-chat-state" role="status">
                            <span className="chat-loading-spinner" />
                            Loading private messages…
                        </div>
                    ) : historyError && messages.length === 0 ? (
                        <div className="private-chat-state">
                            <strong>Messages could not be loaded</strong>
                            <p>{historyError}</p>
                        </div>
                    ) : messages.length === 0 ? (
                        <div className="private-chat-state">
                            <strong>Your conversation starts here</strong>
                            <p>Send a private message to get the conversation going.</p>
                        </div>
                    ) : (
                        messages.map((message) => {
                            const senderId = getId(message.sender);
                            const isMine = senderId === currentUserId;
                            const createdAt = new Date(message.createdAt);
                            const timestamp = Number.isNaN(createdAt.getTime())
                                ? 'Time unavailable'
                                : createdAt.toLocaleString(undefined, {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: 'numeric',
                                    minute: '2-digit'
                                });

                            return (
                                <article
                                    className={`private-message ${isMine ? 'is-mine' : 'is-theirs'}`}
                                    key={getMessageKey(message)}
                                >
                                    <div className="private-message-bubble">
                                        <div className="private-message-meta">
                                            <strong>{message.sender?.name || (isMine ? currentUser?.name : contactName)}</strong>
                                            <span>{message.sender?.role === 'admin' ? 'Admin' : 'Employee'}</span>
                                        </div>
                                        <p>{message.message}</p>
                                        <time dateTime={message.createdAt}>{timestamp}</time>
                                    </div>
                                </article>
                            );
                        })
                    )}
                </div>

                {historyError && messages.length > 0 && (
                    <p className="private-chat-error" role="alert">{historyError}</p>
                )}
                {displayedConnectionStatus === 'error' && (
                    <p className="private-chat-notice" role="status">
                        Unable to connect to private chat. Check your connection or sign in again.
                    </p>
                )}
                {sendError && <p className="private-chat-error" role="alert">{sendError}</p>}

                <form className="private-chat-composer" onSubmit={handleSend}>
                    <label className="visually-hidden" htmlFor={`private-chat-message-${mode}`}>Write a private message</label>
                    <textarea
                        id={`private-chat-message-${mode}`}
                        value={draft}
                        onChange={(event) => {
                            setDraft(event.target.value);
                            if (sendError) setSendError('');
                        }}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                                event.preventDefault();
                                event.currentTarget.form.requestSubmit();
                            }
                        }}
                        placeholder="Write a private message…"
                        maxLength={1000}
                        rows={2}
                        disabled={!employeeId || (mode === 'admin' && !activeContact) || sending}
                    />
                    <div className="private-chat-composer-footer">
                        <span>{draft.length}/1000</span>
                        <button
                            type="submit"
                            disabled={
                                !draft.trim() ||
                                sending ||
                                !employeeId ||
                                (mode === 'admin' && !activeContact) ||
                                displayedConnectionStatus !== 'connected'
                            }
                        >
                            {sending ? 'Sending…' : 'Send'}
                        </button>
                    </div>
                </form>
            </div>
        </section>
    );
}

export default PrivateChat;
