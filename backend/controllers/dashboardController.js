
import User from '../models/User.js';

// Get logged-in employee details
export const getEmployeeDashboard = async (req, res) => {
    try {
        // Find employee using authenticated ID
        const employee = await User.findById(req.userId)
            .select('-password');

        if (!employee) {
            return res.status(404).json({
                message: 'Employee not found'
            });
        }

        res.status(200).json({
            message: 'Dashboard data fetched successfully',
            employee: {
                id: employee._id,
                name: employee.name,
                email: employee.email,
                employeeId: employee.employeeId,
                role: employee.role,
                joinedAt: employee.createdAt
            }
        });

    } catch (error) {
        res.status(500).json({
            message: 'Failed to fetch dashboard data',
            error: error.message
        });
    }
};
