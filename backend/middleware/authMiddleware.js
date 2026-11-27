import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const authMiddleware = async (req, res, next) => {
    try {
        // Get token from request headers
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                message: 'Access denied. No token provided.'
            });
        }

        const token = authHeader.split(' ')[1];

        // Verify token
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        if (!decoded.id) {
            return res.status(401).json({
                message: 'Invalid or expired token'
            });
        }

        req.userId = decoded.id;

        if (['admin', 'employee'].includes(decoded.role)) {
            req.userRole = decoded.role;
        } else {
            const user = await User.findById(decoded.id).select('role').lean();
            if (!user || !['admin', 'employee'].includes(user.role)) {
                return res.status(401).json({
                    message: 'Invalid or expired token'
                });
            }
            req.userRole = user.role;
        }

        next();

    } catch (error) {
        return res.status(401).json({
            message: 'Invalid or expired token'
        });
    }
};

export default authMiddleware;
