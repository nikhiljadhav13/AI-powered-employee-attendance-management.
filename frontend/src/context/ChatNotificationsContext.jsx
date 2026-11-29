import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import API from '../services/api';
import { AuthContext } from './AuthContext';
import { connectSocket } from '../services/socket';

export const ChatNotificationsContext = createContext({
    socket: null,
    unreadCount: 0,
    incomingMessages: []
});

export function ChatNotificationsProvider({ children }) {
    const { employee, token } = useContext(AuthContext);
    const { pathname } = useLocation();
    const userId = employee?._id || employee?.id;
    const userKey = userId ? String(userId) : null;
    const isChatOpen = pathname === '/chat' || pathname === '/admin/chat';
    const isChatOpenRef = useRef(isChatOpen);
    const requestVersionRef = useRef(0);
    const [socketState, setSocketState] = useState({ userKey: null, socket: null });
    const [unreadState, setUnreadState] = useState({ userKey: null, count: 0 });
    const [incomingMessages, setIncomingMessages] = useState([]);
    const [unreadError, setUnreadError] = useState('');

    const refreshUnreadCount = useCallback(async () => {
        if (!token || !userKey) return;

        const requestVersion = ++requestVersionRef.current;
        try {
            const response = await API.get('/chat/unread-count');
            const unreadCount = response.data.unreadCount;
            if (
                response.data.success !== true ||
                !Number.isInteger(unreadCount) ||
                unreadCount < 0
            ) {
                throw new Error('The unread count response was invalid.');
            }

            if (requestVersion === requestVersionRef.current) {
                setUnreadState({ userKey, count: unreadCount });
                setUnreadError('');
            }
        } catch (error) {
            if (requestVersion === requestVersionRef.current) {
                setUnreadError(
                    error.response?.data?.message ||
                    error.message ||
                    'Unable to retrieve unread chat messages.'
                );
            }
        }
    }, [token, userKey]);

    const markChatRead = useCallback(async () => {
        if (!token || !userKey) return;

        const requestVersion = ++requestVersionRef.current;
        setUnreadState({ userKey, count: 0 });
        setUnreadError('');

        try {
            const response = await API.post('/chat/mark-read');
            const unreadCount = response.data.unreadCount;
            if (
                response.data.success !== true ||
                !Number.isInteger(unreadCount) ||
                unreadCount < 0
            ) {
                throw new Error('The server could not mark chat messages as read.');
            }

            if (requestVersion === requestVersionRef.current) {
                setUnreadState({ userKey, count: unreadCount });
            }
        } catch (error) {
            if (requestVersion === requestVersionRef.current) {
                setUnreadError(
                    error.response?.data?.message ||
                    error.message ||
                    'Unable to mark chat messages as read.'
                );
                await refreshUnreadCount();
            }
        }
    }, [refreshUnreadCount, token, userKey]);

    useEffect(() => {
        isChatOpenRef.current = isChatOpen;
        setIncomingMessages([]);

        if (isChatOpen) {
            void markChatRead();
        } else {
            void refreshUnreadCount();
        }
    }, [isChatOpen, markChatRead, refreshUnreadCount]);

    useEffect(() => {
        if (!token || !userKey) {
            setSocketState({ userKey: null, socket: null });
            setUnreadState({ userKey: null, count: 0 });
            setUnreadError('');
            setIncomingMessages([]);
            return undefined;
        }

        const socket = connectSocket(token);
        setSocketState({ userKey, socket });

        const handleReceiveMessage = (message) => {
            if (
                !message ||
                typeof message.message !== 'string' ||
                (!message.message.trim() && !message.attachments?.length)
            ) return;

            if (isChatOpenRef.current) {
                setIncomingMessages((current) => [...current.slice(-499), message]);
            }

            const senderId = message.sender?._id || message.sender?.id;
            if (!senderId || String(senderId) === userKey) return;

            if (isChatOpenRef.current) {
                void markChatRead();
            } else {
                void refreshUnreadCount();
            }
        };

        socket.on('receiveMessage', handleReceiveMessage);

        return () => {
            requestVersionRef.current += 1;
            socket.off('receiveMessage', handleReceiveMessage);
            socket.disconnect();
            setSocketState((current) =>
                current.socket === socket
                    ? { userKey: null, socket: null }
                    : current
            );
            setUnreadState((current) =>
                current.userKey === userKey
                    ? { userKey: null, count: 0 }
                    : current
            );
            setUnreadError('');
            setIncomingMessages([]);
        };
    }, [markChatRead, refreshUnreadCount, token, userKey]);

    const socket = socketState.userKey === userKey ? socketState.socket : null;
    const unreadCount = unreadState.userKey === userKey ? unreadState.count : 0;

    return (
        <ChatNotificationsContext.Provider
            value={{ socket, unreadCount, incomingMessages, unreadError }}
        >
            {children}
        </ChatNotificationsContext.Provider>
    );
}
