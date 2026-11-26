import User from '../models/User.js';

const adminMiddleware = async (req, res, next) => {
    try {
        const user = await User.findById(req.userId);

        if (!user) {
            return res.status(404).json({
                message: 'User not found'
            });
        }

        if (user.role !== 'admin') {
            return res.status(403).json({
                message: 'Access denied. Admin only.'
            });
        }

        next();

    } catch (error) {
        res.status(500).json({
            message: 'Admin authorization failed',
            error: error.message
        });
    }
};

export default adminMiddleware;