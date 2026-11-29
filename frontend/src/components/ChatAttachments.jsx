import { useEffect, useState } from 'react';
import API from '../services/api';
import { formatFileSize, getAttachmentKind, getExtension } from './attachmentUtils';
import './ChatAttachments.css';

export function AttachmentButton({ onClick, disabled }) {
    return (
        <button
            className="chat-attach-button"
            type="button"
            aria-label="Attach files"
            title="Attach files"
            onClick={onClick}
            disabled={disabled}
        >
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m8.5 12.5 6.7-6.7a4 4 0 0 1 5.7 5.7l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2" />
                <path d="m7.1 13.9 8.5-8.5" />
            </svg>
        </button>
    );
}

export function SelectedAttachments({ items, onRemove, disabled }) {
    if (items.length === 0) return null;

    return (
        <ul className="chat-selected-attachments" aria-label="Files to attach">
            {items.map(({ id, file }) => (
                <li className="chat-selected-attachment" key={id}>
                    <span className="chat-file-icon" aria-hidden="true">
                        {getExtension(file.name).toUpperCase().slice(0, 4) || 'FILE'}
                    </span>
                    <span className="chat-selected-file-info">
                        <strong title={file.name}>{file.name}</strong>
                        <span>{formatFileSize(file.size)}</span>
                    </span>
                    <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        disabled={disabled}
                        onClick={() => onRemove(id)}
                    >
                        ×
                    </button>
                </li>
            ))}
        </ul>
    );
}

function SecureAttachment({ attachment }) {
    const filename =
        attachment.filename ||
        attachment.path?.split('/').filter(Boolean).pop() ||
        '';
    const [fileUrl, setFileUrl] = useState('');
    const [loading, setLoading] = useState(Boolean(filename));
    const [loadError, setLoadError] = useState(
        filename ? '' : 'File information is unavailable.'
    );
    const [showImagePreview, setShowImagePreview] = useState(false);
    const kind = getAttachmentKind(attachment);
    const displayName = attachment.originalName || filename || 'Attachment';
    const handleDownload = () => {
        if (!fileUrl) return;

        const downloadLink = document.createElement('a');
        downloadLink.href = fileUrl;
        downloadLink.download = displayName;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        downloadLink.remove();
    };

    useEffect(() => {
        if (!filename) return undefined;

        let cancelled = false;
        let objectUrl = '';
        API.get(`/uploads/${encodeURIComponent(filename)}`, { responseType: 'blob' })
            .then((response) => {
                if (cancelled) return;
                objectUrl = URL.createObjectURL(response.data);
                setFileUrl(objectUrl);
            })
            .catch((error) => {
                if (!cancelled) {
                    setLoadError(
                        error.response?.status === 404 || error.response?.status === 405
                            ? 'Secure file access is not configured on this server.'
                            : error.response?.data?.message || 'Could not load this attachment.'
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [filename]);

    return (
        <div className={`chat-attachment chat-attachment-${kind}`}>
            {kind === 'image' && fileUrl ? (
                <button
                    type="button"
                    className="chat-image-preview-button"
                    onClick={() => setShowImagePreview(true)}
                    aria-label={`Open image preview: ${displayName}`}
                >
                    <img src={fileUrl} alt={displayName} />
                </button>
            ) : kind === 'video' && fileUrl ? (
                <video src={fileUrl} controls preload="metadata">
                    Your browser does not support video playback.
                </video>
            ) : kind === 'audio' && fileUrl ? (
                <audio src={fileUrl} controls preload="metadata">
                    Your browser does not support audio playback.
                </audio>
            ) : (
                <div className="chat-file-card">
                    <span className="chat-file-icon" aria-hidden="true">
                        {getExtension(displayName).toUpperCase().slice(0, 4) || 'FILE'}
                    </span>
                    <span className="chat-file-info">
                        <strong title={displayName}>{displayName}</strong>
                        <span>{formatFileSize(attachment.size)}</span>
                    </span>
                </div>
            )}
            {loading && <span className="chat-attachment-status">Loading secure file…</span>}
            {loadError && <span className="chat-attachment-status" role="status">{loadError}</span>}
            <button
                type="button"
                className="chat-download-button"
                onClick={handleDownload}
                disabled={!fileUrl}
                aria-label={`Download ${displayName}`}
                title={`Download ${displayName}`}
            >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 3v12m0 0 5-5m-5 5-5-5M5 19h14" />
                </svg>
            </button>
            {showImagePreview && fileUrl && (
                <div
                    className="chat-image-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Image preview: ${displayName}`}
                    onClick={() => setShowImagePreview(false)}
                >
                    <button
                        type="button"
                        onClick={() => setShowImagePreview(false)}
                        aria-label="Close image preview"
                    >
                        ×
                    </button>
                    <img src={fileUrl} alt={displayName} onClick={(event) => event.stopPropagation()} />
                </div>
            )}
        </div>
    );
}

export function MessageAttachments({ attachments }) {
    if (!Array.isArray(attachments) || attachments.length === 0) return null;

    return (
        <div className="chat-message-attachments" aria-label="Message attachments">
            {attachments.map((attachment, index) => (
                <SecureAttachment
                    key={attachment.filename || `${attachment.originalName || 'attachment'}-${index}`}
                    attachment={attachment}
                />
            ))}
        </div>
    );
}
