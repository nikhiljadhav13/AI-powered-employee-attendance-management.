import API from '../services/api';

const allowedExtensions = new Set([
    'jpg', 'jpeg', 'png', 'gif', 'webp',
    'mp4', 'webm',
    'mp3', 'wav', 'ogg',
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt', 'csv'
]);

const allowedMimeTypes = new Set([
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'video/mp4', 'video/webm',
    'audio/mpeg', 'audio/wav', 'audio/ogg',
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'text/csv'
]);

const maxFileSize = 100 * 1024 * 1024;

export const attachmentAccept =
    '.jpg,.jpeg,.png,.gif,.webp,.mp4,.webm,.mp3,.wav,.ogg,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv';

export const formatFileSize = (size = 0) => {
    if (!Number.isFinite(size) || size <= 0) return '0 B';
    if (size < 1024) return `${size} B`;

    const units = ['KB', 'MB', 'GB'];
    let value = size / 1024;
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
        value /= 1024;
        unitIndex += 1;
    }

    return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`;
};

export const getExtension = (filename = '') =>
    filename.split('.').pop()?.toLowerCase() || '';

export const getAttachmentKind = (attachment = {}) => {
    const mimetype = attachment.mimetype?.toLowerCase() || '';
    const extension = getExtension(attachment.originalName || attachment.filename);

    if (mimetype.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension)) {
        return 'image';
    }
    if (mimetype.startsWith('video/') || ['mp4', 'webm'].includes(extension)) {
        return 'video';
    }
    if (mimetype.startsWith('audio/') || ['mp3', 'wav', 'ogg'].includes(extension)) {
        return 'audio';
    }
    return 'document';
};

export const validateFiles = (files) => {
    const accepted = [];
    const errors = [];

    Array.from(files).forEach((file) => {
        const extension = getExtension(file.name);
        if (!allowedExtensions.has(extension)) {
            errors.push(`${file.name}: this file type is not supported.`);
        } else if (file.type && !allowedMimeTypes.has(file.type.toLowerCase())) {
            errors.push(`${file.name}: this file type is not supported by the upload service.`);
        } else if (file.size > maxFileSize) {
            errors.push(`${file.name}: files must be 100 MB or smaller.`);
        } else {
            accepted.push(file);
        }
    });

    return { accepted, errors };
};

export const uploadAttachment = async (file, onUploadProgress) => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await API.post('/uploads', formData, {
        onUploadProgress: (event) => {
            if (event.total) {
                onUploadProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
            }
        }
    });

    const uploadedFile = response.data?.file;
    if (
        response.data?.success !== true ||
        !uploadedFile?.filename ||
        !uploadedFile?.originalName ||
        !uploadedFile?.mimetype ||
        !Number.isFinite(uploadedFile?.size) ||
        !uploadedFile?.path
    ) {
        throw new Error(response.data?.message || 'The upload response was invalid.');
    }

    return uploadedFile;
};
