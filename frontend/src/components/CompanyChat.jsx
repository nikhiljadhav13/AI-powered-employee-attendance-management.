import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';
import { ChatNotificationsContext } from '../context/ChatNotificationsContext';
import {
    attachmentAccept,
    uploadAttachment,
    validateFiles
} from './attachmentUtils';
import { AttachmentButton, MessageAttachments, SelectedAttachments } from './ChatAttachments';
import './CompanyChat.css';

const getMessageKey = (message) =>
    message._id ||
    `${message.sender?._id || 'unknown'}-${message.createdAt || ''}-${message.message || ''}-${message.attachments?.map((file) => file.filename).join(',') || ''}`;

const hasMessageContent = (message) =>
    typeof message?.message === 'string' &&
    (message.message.trim().length > 0 || message.attachments?.length > 0);

const mergeMessages = (current, incoming) => {
    const messagesById = new Map(current.map((message) => [getMessageKey(message), message]));

    incoming.forEach((message) => {
        if (message && hasMessageContent(message)) {
            messagesById.set(getMessageKey(message), message);
        }
    });

    return [...messagesById.values()].sort(
        (first, second) => new Date(first.createdAt) - new Date(second.createdAt)
    );
};

const getDateLabel = (value) => {
    const date = new Date(value);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';

    return date.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric'
    });
};

const formatRole = (role) => {
    if (role === 'admin') return 'Admin';
    if (role === 'employee') return 'Employee';
    return 'Team member';
};

function CompanyChat() {
    const { employee, token } = useContext(AuthContext);
    const { socket, incomingMessages, unreadError } = useContext(ChatNotificationsContext);
    const [messages, setMessages] = useState([]);
    const [draft, setDraft] = useState('');
    const [connectionStatus, setConnectionStatus] = useState('connecting');
    const [historyLoading, setHistoryLoading] = useState(true);
    const [historyError, setHistoryError] = useState('');
    const [sendError, setSendError] = useState('');
    const [sending, setSending] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState([]);
    const [uploadProgress, setUploadProgress] = useState('');
    const fileInputRef = useRef(null);
    const socketRef = useRef(null);
    const messageAreaRef = useRef(null);
    const shouldStickToLatestRef = useRef(true);

    useEffect(() => {
        let cancelled = false;

        const loadHistory = async () => {
            setHistoryLoading(true);
            setHistoryError('');

            try {
                const response = await API.get('/chat/history');
                if (!Array.isArray(response.data.messages)) {
                    throw new Error('The chat history response was invalid.');
                }

                if (!cancelled) {
                    setMessages((current) => mergeMessages(current, response.data.messages));
                }
            } catch (error) {
                if (!cancelled) {
                    setHistoryError(
                        error.response?.data?.message ||
                        error.message ||
                        'Unable to load group chat history.'
                    );
                }
            } finally {
                if (!cancelled) setHistoryLoading(false);
            }
        };

        loadHistory();
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!socket) {
            setConnectionStatus(token ? 'connecting' : 'disconnected');
            return undefined;
        }

        socketRef.current = socket;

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
            if (socketRef.current === socket) socketRef.current = null;
        };
    }, [socket, token]);

    useEffect(() => {
        if (incomingMessages.length > 0) {
            setMessages((current) => mergeMessages(current, incomingMessages));
        }
    }, [incomingMessages]);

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

    const handleFileSelection = (event) => {
        const { accepted, errors } = validateFiles(event.target.files);
        if (accepted.length > 0) {
            setSelectedFiles((current) => [
                ...current,
                ...accepted.map((file) => ({
                    id: `${Date.now()}-${Math.random()}`,
                    file,
                    attachment: null
                }))
            ]);
        }
        setSendError(errors.join(' '));
        event.target.value = '';
    };

    const handleSend = async (event) => {
        event.preventDefault();
        const message = draft.trim();

        if ((!message && selectedFiles.length === 0) || sending) return;
        if (message.length > 1000) {
            setSendError('Messages must be 1000 characters or fewer.');
            return;
        }
        const socket = socketRef.current;
        if (!token || connectionStatus !== 'connected' || !socket?.connected) {
            setSendError('You are offline. Reconnect before sending your message.');
            return;
        }

        setSending(true);
        setSendError('');
        try {
            const attachments = [];
            const totalBytes = selectedFiles.reduce((total, item) => total + item.file.size, 0);
            let completedBytes = 0;

            for (let index = 0; index < selectedFiles.length; index += 1) {
                const item = selectedFiles[index];
                if (item.attachment) {
                    attachments.push(item.attachment);
                    completedBytes += item.file.size;
                    continue;
                }

                setUploadProgress(`Uploading ${index + 1}/${selectedFiles.length} · 0%`);
                const uploadedFile = await uploadAttachment(item.file, (percent) => {
                    const overall = totalBytes
                        ? Math.round(((completedBytes + item.file.size * percent / 100) / totalBytes) * 100)
                        : 100;
                    setUploadProgress(`Uploading ${index + 1}/${selectedFiles.length} · ${overall}%`);
                });
                attachments.push(uploadedFile);
                completedBytes += item.file.size;
                setSelectedFiles((current) =>
                    current.map((entry) =>
                        entry.id === item.id ? { ...entry, attachment: uploadedFile } : entry
                    )
                );
            }

            setUploadProgress('Sending message…');
            const { timeoutError, response } = await new Promise((resolve) => {
                socket.timeout(10000).emit(
                    'sendMessage',
                    { message, attachments },
                    (timeoutError, response) => resolve({ timeoutError, response })
                );
            });

            if (timeoutError) {
                throw new Error('Your message could not be confirmed. Please try again.');
            }
            if (response?.success === false || response?.error) {
                throw new Error(
                    (typeof response.error === 'string' && response.error) ||
                    (typeof response.message === 'string' && response.message) ||
                    'The server could not send your message.'
                );
            }

            const savedMessage =
                typeof response?.message === 'object'
                    ? response.message
                    : response?.data?.message;
            if (savedMessage && typeof savedMessage === 'object') {
                setMessages((current) => mergeMessages(current, [savedMessage]));
            }
            setDraft('');
            setSelectedFiles([]);
            setSendError('');
        } catch (error) {
            setSendError(
                error.response?.data?.message ||
                error.message ||
                'The message or attachment could not be sent.'
            );
        } finally {
            setSending(false);
            setUploadProgress('');
        }
    };

    const displayedConnectionStatus = token ? connectionStatus : 'disconnected';

    return (
        <section className="company-chat" aria-labelledby="company-chat-title">
            <header className="company-chat-header">
                <div className="company-chat-heading">
                    <span className="company-chat-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                            <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.8-3.1A7.5 7.5 0 1 1 20 11.5Z" />
                            <path d="M8.5 11.5h.01m3.49 0h.01m3.49 0h.01" />
                        </svg>
                    </span>
                    <div>
                        <h2 id="company-chat-title">Company Group</h2>
                        <p>Group chat for all employees and administrators.</p>
                    </div>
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
                className="company-chat-messages"
                ref={messageAreaRef}
                onScroll={handleMessageAreaScroll}
                aria-live="polite"
                aria-relevant="additions"
            >
                {historyLoading && messages.length === 0 ? (
                    <div className="chat-loading" role="status">
                        <span className="chat-loading-spinner" />
                        Loading group messages…
                    </div>
                ) : messages.length === 0 ? (
                    <div className="chat-empty-state">
                        <span className="chat-empty-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24">
                                <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.8-3.1A7.5 7.5 0 1 1 20 11.5Z" />
                            </svg>
                        </span>
                        <strong>Your company conversation starts here</strong>
                        <p>Send a message to get the conversation going.</p>
                    </div>
                ) : (
                    messages.map((message, index) => {
                        const messageDate = new Date(message.createdAt);
                        const previousDate = index > 0 ? new Date(messages[index - 1].createdAt) : null;
                        const showDateSeparator =
                            !previousDate || messageDate.toDateString() !== previousDate.toDateString();
                        const isCurrentUser =
                            Boolean(employee?._id || employee?.id) &&
                            (message.sender?._id === (employee?._id || employee?.id) ||
                                message.sender?.id === (employee?._id || employee?.id));

                        return (
                            <div key={getMessageKey(message)}>
                                {showDateSeparator && (
                                    <div className="chat-date-separator">
                                        <span>{getDateLabel(message.createdAt)}</span>
                                    </div>
                                )}
                                <article className={`chat-message ${isCurrentUser ? 'is-mine' : 'is-theirs'}`}>
                                    <div className="chat-message-bubble">
                                        <div className="chat-message-meta">
                                            <strong>{message.sender?.name || 'Unknown sender'}</strong>
                                            <span>{formatRole(message.sender?.role)}</span>
                                        </div>
                                        {message.message && <p>{message.message}</p>}
                                        <MessageAttachments attachments={message.attachments} />
                                        <time dateTime={message.createdAt}>
                                            {messageDate.toLocaleTimeString(undefined, {
                                                hour: 'numeric',
                                                minute: '2-digit'
                                            })}
                                        </time>
                                    </div>
                                </article>
                            </div>
                        );
                    })
                )}
            </div>

            {historyError && (
                <p className="chat-error chat-history-error" role="alert">{historyError}</p>
            )}
            {unreadError && <p className="chat-error" role="alert">{unreadError}</p>}
            {displayedConnectionStatus === 'error' && (
                <p className="chat-connection-error" role="status">
                    Unable to connect to the group chat. Check your connection or sign in again.
                </p>
            )}
            {sendError && <p className="chat-error chat-send-error" role="alert">{sendError}</p>}

            <form className="company-chat-composer" onSubmit={handleSend}>
                <label className="visually-hidden" htmlFor="company-chat-message">Write a message</label>
                <input
                    ref={fileInputRef}
                    className="visually-hidden"
                    type="file"
                    accept={attachmentAccept}
                    multiple
                    onChange={handleFileSelection}
                    disabled={sending}
                    tabIndex={-1}
                />
                <textarea
                    id="company-chat-message"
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
                    placeholder="Write a message…"
                    maxLength={1000}
                    rows={2}
                    disabled={sending}
                />
                <SelectedAttachments
                    items={selectedFiles}
                    disabled={sending}
                    onRemove={(id) => setSelectedFiles((current) => current.filter((item) => item.id !== id))}
                />
                <div className="chat-composer-footer">
                    <div className="chat-composer-tools">
                        <AttachmentButton
                            onClick={() => fileInputRef.current?.click()}
                            disabled={sending}
                        />
                        <span>{uploadProgress || `${draft.length}/1000`}</span>
                        <span className="chat-composer-file-limit">Up to 100 MB per file</span>
                    </div>
                    <button type="submit" disabled={(!draft.trim() && selectedFiles.length === 0) || sending || displayedConnectionStatus !== 'connected'}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="m21 3-7.2 18-3.9-7.9L2 9.2 21 3Z" />
                            <path d="M21 3 9.9 13.1" />
                        </svg>
                        {sending ? 'Sending…' : 'Send'}
                    </button>
                </div>
            </form>
        </section>
    );
}

export default CompanyChat;
